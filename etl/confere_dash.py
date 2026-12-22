#!/usr/bin/env python3
"""
CONFERÊNCIA do cache do Dashboard TV contra a origem (Protheus) — SOMENTE LEITURA.

Passo 3 da rotina `refresh-dash-faturamento`: detecta quebra silenciosa comparando
NF a NF o que está em `dash_nf_saida` com o que está na SF2010.

POR QUE O CORTE POR HORA (decisão Silvio 21/09/2026)
----------------------------------------------------
Rodando em horário comercial, sempre há nota emitida ENTRE o fim da extração e a
conferência. Sem corte, toda rodada acusava um delta que não era erro (em 21/09:
5 NF, R$ 155.992,20, todas emitidas às 14:36–14:52 contra extração que terminou
14:16). O corte usa `started_at` do último refresh ok e separa o que é ruído do
que é quebra de verdade, para o veredito virar sim-ou-não limpo.

COMO O VEREDITO É FORMADO
-------------------------
  SOBRA no cache ................ SEMPRE pendência (nota no cache que não existe
                                  na origem — ex.: cancelada/deletada depois).
  DIVERGÊNCIA DE VALOR .......... SEMPRE pendência (deve bater ao centavo).
  FALTA emitida ANTES do corte .. pendência (deveria estar no retrato).
  FALTA emitida APÓS o corte .... esperado, só informa (a próxima rodada pega).

⚠️ Uma nota lançada com hora retroativa (emissão antes do corte, gravada no banco
depois da extração) cai em "falta antes do corte" e dispara pendência. É falso
positivo, mas é o erro seguro: melhor conferir à mão do que deixar passar quebra.

ESPELHO FAT PLUS (Silvio 03/11/2026 — "os critérios contábeis estão impregnados na FAT PLUS")
-------------------------------------------------------------------------------------------
Premissa dura: o painel FECHA com o critério contábil. A FAT PLUS (VW_AZ_FATURAMENTO_ANALITICO_NOVO)
já aplica essa régua e existe em tempo real — é o espelho contábil sem esperar a contabilização do mês.
UMA VEZ POR DIA (Silvio 03/11/2026, "me preocupa ficar lento"): a view calcula o faturamento na hora e leva
~80 s só para 2 meses — roda na rodada FINAL (a partir de 16h25) ou com --espelho; nas rodadas de hora em
hora fica de fora. Confere, para o MÊS CORRENTE e o ANTERIOR, nota a nota:
  BRUTO ...... dash_nf_saida (vivas, emissão no mês)      × FAT PLUS ORIGEM='FAT' (FATURAMENTO)
  DEVOLUÇÕES . dash_devolucao (valor_contabil, digitação)  × FAT PLUS ORIGEM='DEV' (−DEVOLUCAO)
Divergência = pendência (nunca ajuste). Nota emitida/digitada depois do corte = só informa.

JANELA LEVE (Silvio 02/12/2026 — tráfego do Supabase FREE)
-----------------------------------------------------------
De hora em hora a conferência lê do cache (e da origem) só os ÚLTIMOS 90 DIAS de emissão
(~1/4 a menos de linhas por rodada; antes ~12 leituras da base inteira por dia). A base inteira
(janela do último refresh, ~120 dias, + o informativo do que envelheceu) roda 1× por dia, na rodada
final (a partir de 16h25, junto com o espelho FAT PLUS) ou com --completa. Paginação ordenada pela PK.

Uso:  python3 etl/confere_dash.py            # corte = started_at do último refresh ok
      python3 etl/confere_dash.py --corte "2026-09-21 14:14"   # corte manual (local)
      python3 etl/confere_dash.py --dias 120
      python3 etl/confere_dash.py --completa   # base inteira fora da rodada final
Saída: 0 = bateu · 1 = pendência · 2 = não deu para conferir (VPN/conexão/log ausente).
Queda de conexão no meio da conferência também sai 2 — não é pendência (Silvio 23/09/2026).
"""
import re
import argparse, datetime as dt, json, socket, sys, urllib.request
from pathlib import Path

# mesma régua de "falha de conexão" do ETL — uma só, para as duas não divergirem
from refresh_dash import falha_de_conexao, segura_mac_acordado, plano_a_em_pausa, PLANO_A_LOCK_S
# PLANO A / PLANO B (Silvio 17/12/2026 — o mesmo do refresh_dash.py): com o A da carga em pausa, a conferência já lê
# SEM ESPERAR bloqueio (READ UNCOMMITTED); senão lê com LOCK_TIMEOUT e, se bater em bloqueio (1222), refaz pelo B.
PLANO = {'B': False}

RAIZ    = Path(__file__).resolve().parent.parent
ENVFILE = RAIZ / ".env"
TOL     = 0.005          # tolerância de valor: meio centavo (ruído de float)
TOL_FP  = 0.015          # espelho FAT PLUS: a view arredonda por item — 1 centavo por nota é ruído
# vazamentos CONHECIDOS da view (o painel está certo): NF 000278810/1 cancelada que a view ainda conta (set/26)
FP_EXCECOES = {("010102", "000278810", "1")}
ESPELHO_A_PARTIR = "16:25"   # rodada final do dia (tarefa das 16h30)
JANELA_LEVE = 90          # dias conferidos nas rodadas de hora em hora (base inteira só na final)
SKEW_MAX = 120           # segundos de diferença tolerada entre Mac e servidor


def carrega_env():
    import os
    cfg = {}
    if ENVFILE.exists():
        for linha in ENVFILE.read_text(encoding="utf-8").splitlines():
            linha = linha.strip()
            if linha and not linha.startswith("#") and "=" in linha:
                k, v = linha.split("=", 1)
                cfg[k.strip()] = v.strip().strip('"').strip("'")
    cfg.update({k: v for k, v in os.environ.items()
                if k.startswith(("PROTHEUS_", "SUPABASE_")) and v})
    faltando = [k for k in ("PROTHEUS_SERVER", "PROTHEUS_USER", "PROTHEUS_PASSWORD",
                            "PROTHEUS_DATABASE", "SUPABASE_URL", "SUPABASE_SERVICE_KEY")
                if not cfg.get(k)]
    if faltando:
        raise RuntimeError(f"Faltam credenciais em {ENVFILE}: {', '.join(faltando)}")
    return cfg


ENV = carrega_env()


def log(msg):
    print(f"[{dt.datetime.now():%H:%M:%S}] {msg}", flush=True)


def vpn_ok(host="201.157.225.29", porta=1521, timeout=8):
    try:
        with socket.create_connection((host, porta), timeout=timeout):
            return True
    except OSError:
        return False


def sb(path, rng=None, prefer=None):
    """GET no PostgREST. NUNCA imprime a chave."""
    req = urllib.request.Request(f"{ENV['SUPABASE_URL'].rstrip('/')}/rest/v1/{path}")
    req.add_header("apikey", ENV["SUPABASE_SERVICE_KEY"])
    req.add_header("Authorization", f"Bearer {ENV['SUPABASE_SERVICE_KEY']}")
    if rng:
        req.add_header("Range-Unit", "items")
        req.add_header("Range", rng)
    if prefer:
        req.add_header("Prefer", prefer)
    req.add_header("Accept-Encoding", "gzip")   # 01/12/2026 (tráfego do Supabase): resposta compactada
    with urllib.request.urlopen(req, timeout=120) as r:
        b = r.read()
        if r.headers.get("Content-Encoding") == "gzip":
            import gzip
            b = gzip.decompress(b)
        return json.loads(b.decode()), r.headers.get("Content-Range")


def sb_tudo(path, pagina=1000):
    """PostgREST pagina de 1000 em 1000 — sem isso a soma sai TRUNCADA."""
    linhas, off = [], 0
    while True:
        lote, _ = sb(path, f"{off}-{off + pagina - 1}")
        linhas += lote
        if len(lote) < pagina:
            return linhas
        off += pagina


def corte_do_log():
    """started_at (UTC) do último refresh ok → hora LOCAL, que é a do F2_HORA."""
    linhas, _ = sb("dash_refresh_log?select=started_at,finished_at,rows_nf,janela_de,janela_ate"
                   "&ok=is.true&order=started_at.desc", "0-0")
    if not linhas or not linhas[0].get("started_at"):
        return None, None
    txt = linhas[0]["started_at"].replace("Z", "+00:00")
    # o Postgres corta o zero final do microssegundo (".21007") e o fromisoformat do
    # Python 3.9 só aceita 3 ou 6 dígitos — normaliza para 6 antes de converter.
    m = re.match(r"^(.*?)\.(\d{1,6})(.*)$", txt)
    if m:
        txt = f"{m.group(1)}.{m.group(2):<06s}{m.group(3)}"
    q = dt.datetime.fromisoformat(txt)
    if q.tzinfo is None:
        q = q.replace(tzinfo=dt.timezone.utc)
    return q.astimezone(), linhas[0]


def F_dia(iso):
    return f"{iso[8:10]}/{iso[5:7]}/{iso[:4]}" if iso else "—"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--dias", type=int, default=None,
                    help="janela manual; sem ela vale a janela GRAVADA no último refresh ok")
    ap.add_argument("--corte", help='corte manual, hora local "AAAA-MM-DD HH:MM"')
    ap.add_argument("--espelho", action="store_true", help="força o espelho FAT PLUS fora da rodada final")
    ap.add_argument("--completa", action="store_true",
                    help="confere a janela inteira do retrato fora da rodada final (padrão: últimos 90 dias)")
    args = ap.parse_args()

    if not vpn_ok():
        log("VPN OFF — não dá para conferir. O cache não foi tocado.")
        return 2

    if args.corte:
        corte, info = dt.datetime.strptime(args.corte, "%Y-%m-%d %H:%M").astimezone(), None
        log(f"corte MANUAL: {corte:%d/%m/%Y %H:%M} (local)")
    else:
        corte, info = corte_do_log()
        if corte is None:
            log("Sem refresh ok em dash_refresh_log — não há retrato para conferir.")
            return 2
        log(f"corte = início do último refresh ok: {corte:%d/%m/%Y %H:%M:%S} (local) "
            f"· {info['rows_nf']} NF gravadas")

    # JANELA = a do retrato que está no cache (janela_de do último refresh ok), e não
    # "hoje − 120". Achado em 23/09/2026: o dia que envelhece para fora da janela
    # (25/05, 46 NF, R$ 1.357.805,82) segue no cache e a conferência lia o cache
    # inteiro → acusava "sobra" que não era quebra. Agora a comparação é janela × janela
    # e o que está no cache ANTES dela sai à parte, como informação.
    hoje = dt.date.today()
    if args.dias is None and info and info.get("janela_de"):
        de  = info["janela_de"].replace("-", "")
        ate = (info.get("janela_ate") or hoje.isoformat()).replace("-", "")
        # a origem vai até o corte por hora; 'ate' do log é só o dia da extração
        ate = max(ate, hoje.strftime("%Y%m%d"))
        log(f"janela {de} a {ate} (a do último refresh ok)")
    else:
        dias = args.dias or 120
        de   = (hoje - dt.timedelta(days=dias)).strftime("%Y%m%d")
        ate  = hoje.strftime("%Y%m%d")
        log(f"janela {de} a {ate} ({dias} dias)")
    # rodada de hora em hora: só os últimos 90 dias (tráfego do Supabase FREE, 02/12/2026)
    completa = (args.completa or args.dias is not None
                or dt.datetime.now().strftime("%H:%M") >= ESPELHO_A_PARTIR)
    if not completa:
        de_leve = (hoje - dt.timedelta(days=JANELA_LEVE)).strftime("%Y%m%d")
        if de_leve > de:
            de = de_leve
        log(f"conferência LEVE: janela {de} a {ate} (últimos {JANELA_LEVE} dias; "
            f"a base inteira roda a partir de {ESPELHO_A_PARTIR} ou com --completa)")
    de_iso = f"{de[:4]}-{de[4:6]}-{de[6:]}"

    # ---------------------------------------------------------------- origem
    import pymssql
    conn = pymssql.connect(server=ENV["PROTHEUS_SERVER"], port=int(ENV.get("PROTHEUS_PORT", 1521)),
                           user=ENV["PROTHEUS_USER"], password=ENV["PROTHEUS_PASSWORD"],
                           database=ENV["PROTHEUS_DATABASE"], login_timeout=30, timeout=900)
    try:
        cur = conn.cursor(as_dict=True)
        if PLANO["B"]:
            cur.execute("SET TRANSACTION ISOLATION LEVEL READ UNCOMMITTED")
            log("PLANO B: leitura sem esperar bloqueio do servidor (READ UNCOMMITTED)")
        else:
            cur.execute(f"SET LOCK_TIMEOUT {PLANO_A_LOCK_S * 1000}")
        cur.execute("SELECT GETDATE() AGORA")
        agora_srv = cur.fetchone()["AGORA"]
        skew = abs((agora_srv - dt.datetime.now()).total_seconds())
        if skew > SKEW_MAX:
            log(f"⚠️ relógio do servidor difere do Mac em {skew:.0f}s — o corte por hora "
                f"pode escorregar. Conferir o fuso antes de confiar no veredito.")
        # Mesmo filtro do ETL (sql/01_extracao/01_nf_saida.sql): D_E_L_E_T_, VALFAT>0, janela.
        cur.execute(f"""
            -- MESMO universo e MESMO valor do 01_nf_saida (régua da FAT PLUS, refinada 23/09/2026).
            -- Se divergir da extração, TODA rodada acusa pendência falsa.
            --   universo: F2_TIPO normal · item cuja TES gera duplicata · sem ativo imobilizado (5551/6551)
            --   valor ...: Σ D2_VALBRUT desses itens (= F2_VALFAT nas notas normais; nas 5 de título
            --              manual o cabeçalho zerou e a FAT PLUS usa o valor dos itens)
            SELECT LTRIM(RTRIM(F2.F2_FILIAL)) FIL, LTRIM(RTRIM(F2.F2_DOC)) NF,
                   LTRIM(RTRIM(F2.F2_SERIE)) SER, F2.F2_EMISSAO EMIS,
                   LTRIM(RTRIM(F2.F2_HORA)) HORA, SUM(SD2.D2_VALBRUT) VAL,
                   LTRIM(RTRIM(F2.F2_CLIENTE)) CLI
            FROM   SF2010 F2
            JOIN   SD2010 SD2 ON SD2.D_E_L_E_T_ = '' AND SD2.D2_FILIAL = F2.F2_FILIAL
                             AND SD2.D2_DOC = F2.F2_DOC AND SD2.D2_SERIE = F2.F2_SERIE
                             AND SD2.D2_CLIENTE = F2.F2_CLIENTE AND SD2.D2_LOJA = F2.F2_LOJA
                             AND RTRIM(SD2.D2_CF) NOT IN ('5551','6551')
            JOIN   SF4010 TES ON TES.F4_CODIGO = SD2.D2_TES AND TES.D_E_L_E_T_ = ''
                             AND SUBSTRING(TES.F4_FILIAL,1,4) = SUBSTRING(SD2.D2_FILIAL,1,4)
                             AND TES.F4_DUPLIC = 'S'
            WHERE  F2.D_E_L_E_T_ = ''
              AND  F2.F2_TIPO NOT IN ('D','B')
              AND  F2.F2_EMISSAO BETWEEN '{de}' AND '{ate}'
            GROUP BY F2.F2_FILIAL, F2.F2_DOC, F2.F2_SERIE, F2.F2_EMISSAO, F2.F2_HORA, F2.F2_CLIENTE""")
        origem = {(r["FIL"], r["NF"], r["SER"]): r for r in cur.fetchall()}
        # ---- espelho FAT PLUS: mês corrente e anterior — só na rodada final do dia (≥ 16h25) ou com --espelho
        m_cor = hoje.strftime("%Y%m")
        m_ant = (hoje.replace(day=1) - dt.timedelta(days=1)).strftime("%Y%m")
        fazer_espelho = args.espelho or dt.datetime.now().strftime("%H:%M") >= ESPELHO_A_PARTIR
        fatplus = None
        if fazer_espelho:
          cur.execute(f"""
            SELECT ORIGEM, ANOMES, RTRIM(FILIAL) FIL, RTRIM(NF) NF, RTRIM(CODCLI) CLI, [DT NF] DT,
                   SUM(FATURAMENTO) FAT, SUM(DEVOLUCAO) DEV
            FROM   VW_AZ_FATURAMENTO_ANALITICO_NOVO
            WHERE  ANOMES IN ('{m_ant}','{m_cor}') AND ORIGEM IN ('FAT','DEV')
            GROUP BY ORIGEM, ANOMES, FILIAL, NF, CODCLI, [DT NF]""")
          fatplus = cur.fetchall()
        cur.close()
    finally:
        conn.close()

    # ---------------------------------------------------------------- cache
    cache, fora_janela = {}, {}
    filtro = "" if completa else f"&emissao=gte.{de_iso}"   # leve: o servidor já corta a janela
    for c in sb_tudo("dash_nf_saida?select=filial,nf,serie,valor_faturado,emissao,status"
                     f"&order=filial,nf,serie{filtro}"):
        k = (c["filial"].strip(), c["nf"].strip(), c["serie"].strip())
        (cache if (c["emissao"] or "") >= de_iso else fora_janela)[k] = c

    # ------------------------------------------------------------- comparação
    # F2_HORA é 'HH:MM' 100% preenchida (conferido 21/09) → compara como texto.
    chave_corte = f"{corte:%Y%m%d}{corte:%H:%M}"
    def antes_do_corte(r):
        return f"{r['EMIS']}{r['HORA']}" <= chave_corte

    if fatplus is None:
        problemas_fp = []
        print(f"  ESPELHO FAT PLUS: roda 1× por dia, na rodada final (a partir de {ESPELHO_A_PARTIR}) — "
              "ou agora com --espelho.\n")
    else:
        problemas_fp = espelho_fatplus(fatplus, cache, origem, antes_do_corte, m_ant, m_cor, corte)

    falta_antes, falta_depois, divergentes = [], [], []
    for k, r in origem.items():
        if k in cache:
            dif = float(r["VAL"]) - float(cache[k]["valor_faturado"] or 0)
            if abs(dif) > TOL:
                divergentes.append((k, float(r["VAL"]), float(cache[k]["valor_faturado"] or 0), dif))
        else:
            (falta_antes if antes_do_corte(r) else falta_depois).append(r)
    sobra = [k for k in cache if k not in origem]

    comuns = len(origem) - len(falta_antes) - len(falta_depois)
    val_origem_ate_corte = sum(float(r["VAL"]) for r in origem.values() if antes_do_corte(r))
    qtd_origem_ate_corte = sum(1 for r in origem.values() if antes_do_corte(r))
    val_cache = sum(float(c["valor_faturado"] or 0) for c in cache.values())

    print()
    print(f"  ORIGEM até o corte : {qtd_origem_ate_corte:5d} NF   R$ {val_origem_ate_corte:>16,.2f}")
    print(f"  CACHE              : {len(cache):5d} NF   R$ {val_cache:>16,.2f}")
    print(f"  Δ                  : {len(cache)-qtd_origem_ate_corte:+5d} NF   "
          f"R$ {val_cache-val_origem_ate_corte:>+16,.2f}")
    print(f"  NF comuns conferidas uma a uma: {comuns}")
    print()

    if fora_janela:
        v = sum(float(c["valor_faturado"] or 0) for c in fora_janela.values())
        dias_fora = sorted({c["emissao"] for c in fora_janela.values()})
        print(f"  ℹ️  {len(fora_janela)} NF no cache ANTES da janela (R$ {v:,.2f}; emissão "
              f"{F_dia(dias_fora[0])} a {F_dia(dias_fora[-1])}) — envelheceram para fora dos "
              f"120 dias, não são conferidas nem atualizadas. Não é quebra.")
        print()

    if falta_depois:
        v = sum(float(r["VAL"]) for r in falta_depois)
        print(f"  ℹ️  {len(falta_depois)} NF emitidas APÓS o corte "
              f"(R$ {v:,.2f}) — esperado, entram no próximo refresh:")
        for r in sorted(falta_depois, key=lambda x: (x["EMIS"], x["HORA"]))[:10]:
            print(f"        {r['EMIS'][6:8]}/{r['EMIS'][4:6]} {r['HORA']}  fil {r['FIL']} "
                  f"NF {r['NF']}/{r['SER']}  cli {r['CLI']}  R$ {float(r['VAL']):,.2f}")
        if len(falta_depois) > 10:
            print(f"        ... e mais {len(falta_depois)-10}")
        print()

    problemas = list(problemas_fp)
    if falta_antes:
        v = sum(float(r["VAL"]) for r in falta_antes)
        problemas.append(f"{len(falta_antes)} NF emitidas ANTES do corte não estão no cache "
                         f"(R$ {v:,.2f})")
        print(f"  ❌ {len(falta_antes)} NF ANTES do corte e FORA do cache (R$ {v:,.2f}):")
        for r in sorted(falta_antes, key=lambda x: (x["EMIS"], x["HORA"]))[:20]:
            print(f"        {r['EMIS'][6:8]}/{r['EMIS'][4:6]} {r['HORA']}  fil {r['FIL']} "
                  f"NF {r['NF']}/{r['SER']}  cli {r['CLI']}  R$ {float(r['VAL']):,.2f}")
        print("        (checar se é lançamento com hora retroativa antes de tratar como quebra)")
        print()
    if sobra:
        problemas.append(f"{len(sobra)} NF no cache que não existem na origem")
        print(f"  ❌ {len(sobra)} NF no CACHE e FORA da origem:")
        for k in sorted(sobra)[:20]:
            print(f"        fil {k[0]} NF {k[1]}/{k[2]}  R$ "
                  f"{float(cache[k]['valor_faturado'] or 0):,.2f}")
        print()
    if divergentes:
        problemas.append(f"{len(divergentes)} NF com valor divergente")
        print(f"  ❌ {len(divergentes)} NF com VALOR divergente:")
        for k, vo, vc, dif in sorted(divergentes, key=lambda x: -abs(x[3]))[:20]:
            print(f"        fil {k[0]} NF {k[1]}/{k[2]}  origem {vo:,.2f} × cache {vc:,.2f} "
                  f"= {dif:+,.2f}")
        print()

    if problemas:
        print("  CONFERÊNCIA: ❌ PENDÊNCIA — " + " · ".join(problemas))
        print("  Não ajustar nada por conta própria. Reportar.")
        return 1
    print("  CONFERÊNCIA: ✅ BATEU — cache idêntico à origem no instante da extração "
          "(quantidade e valor, NF a NF).")
    return 0


def espelho_fatplus(fatplus, cache, origem, antes_do_corte, m_ant, m_cor, corte):
    """Painel × FAT PLUS no mês corrente e no anterior, nota a nota (bruto e devoluções).
    Devolve a lista de pendências; imprime o quadro."""
    meses = (m_ant, m_cor)
    iso = lambda m: f"{m[:4]}-{m[4:]}"
    # ---- FAT PLUS
    fp_fat, fp_dev = {}, {}
    for r in fatplus:
        serie, doc = [x.strip() for x in r["NF"].split("-", 1)] if "-" in r["NF"] else ("", r["NF"].strip())
        if r["ORIGEM"] == "FAT":
            k = (r["FIL"], doc, serie)
            if k in FP_EXCECOES:
                continue
            a = fp_fat.setdefault(k, {"mes": r["ANOMES"], "v": 0.0}); a["v"] += float(r["FAT"] or 0)
        else:
            k = (r["FIL"], doc, serie, r["CLI"])
            a = fp_dev.setdefault(k, {"mes": r["ANOMES"], "v": 0.0, "dt": r["DT"]}); a["v"] -= float(r["DEV"] or 0)
    # ---- painel
    pn_fat = {k: {"mes": c["emissao"][:7].replace("-", ""), "v": float(c["valor_faturado"] or 0)}
              for k, c in cache.items() if (c["emissao"] or "")[:7] in (iso(m_ant), iso(m_cor))
              and c.get("status") != "CANCELADA"}
    pn_dev = {}
    for d in sb_tudo("dash_devolucao?select=filial,nf_dev,serie_dev,cliente_cod,cliente_loja,dt_digitacao,valor_contabil"
                     f"&dt_digitacao=gte.{iso(m_ant)}-01&valor_contabil=gt.0"
                     "&order=filial,nf_dev,serie_dev,cliente_cod,cliente_loja"):
        k = (d["filial"].strip(), d["nf_dev"].strip(), d["serie_dev"].strip(),
             (d["cliente_cod"] or "").strip() + (d["cliente_loja"] or "").strip())
        a = pn_dev.setdefault(k, {"mes": d["dt_digitacao"][:7].replace("-", ""), "v": 0.0})
        a["v"] += float(d["valor_contabil"] or 0)

    pend = []
    print("  ESPELHO FAT PLUS (critério contábil em tempo real) — painel × view, nota a nota")
    for nome, fp, pn, eh_fat in (("BRUTO (ORIGEM FAT)", fp_fat, pn_fat, True),
                                 ("DEVOLUÇÕES (ORIGEM DEV)", fp_dev, pn_dev, False)):
        for m in meses:
            a = {k: v for k, v in fp.items() if v["mes"] == m}
            b = {k: v for k, v in pn.items() if v["mes"] == m}
            ta, tb = sum(v["v"] for v in a.values()), sum(v["v"] for v in b.values())
            depois = []
            if eh_fat:   # nota emitida depois do corte: a view já vê, o retrato ainda não
                depois = [k for k in a if k not in b and k in origem and not antes_do_corte(origem[k])]
            else:        # devolução digitada hoje, depois da extração
                depois = [k for k in a if k not in b and a[k]["dt"] >= f"{corte:%Y%m%d}"]
            so_fp = [k for k in a if k not in b and k not in depois]
            so_pn = [k for k in b if k not in a]
            dif = [(k, a[k]["v"], b[k]["v"]) for k in a if k in b and abs(a[k]["v"] - b[k]["v"]) > TOL_FP]
            ok = not (so_fp or so_pn or dif)
            print(f"    {nome:<24} {m[4:]}/{m[:4]}: FAT PLUS {len(a):4d} NF R$ {ta:>15,.2f} · painel "
                  f"{len(b):4d} NF R$ {tb:>15,.2f} · {'✅ bate' if ok else '❌ diverge'}"
                  + (f" · {len(depois)} depois do corte (próxima rodada)" if depois else ""))
            if not ok:
                det = ([f"só na FAT PLUS {k[1]}/{k[2]} R$ {a[k]['v']:,.2f}" for k in so_fp[:5]]
                       + [f"só no painel {k[1]}/{k[2]} R$ {b[k]['v']:,.2f}" for k in so_pn[:5]]
                       + [f"{k[1]}/{k[2]} view {x:,.2f} × painel {y:,.2f}" for k, x, y in dif[:5]])
                for t in det:
                    print(f"        {t}")
                pend.append(f"espelho FAT PLUS {nome.split(' ')[0].lower()} {m[4:]}/{m[:4]}: "
                            f"{len(so_fp)} só na view · {len(so_pn)} só no painel · {len(dif)} com valor diferente")
    print()
    return pend


if __name__ == "__main__":
    segura_mac_acordado()
    PLANO["B"] = plano_a_em_pausa() is not None
    try:
        try:
            rc = main()
        except Exception as e:
            if PLANO["B"] or "1222" not in str(e):
                raise
            log(f"PLANO B acionado: tabela bloqueada no servidor por mais de {PLANO_A_LOCK_S} s (erro 1222) — "
                f"refazendo sem esperar bloqueio")
            PLANO["B"] = True
            rc = main()
        sys.exit(rc)
    except Exception as e:
        if not falha_de_conexao(e):
            raise
        log(f"SEM CONEXÃO ({type(e).__name__}: {str(e)[:300]}) — não deu para conferir agora. "
            f"O cache não foi tocado.")
        sys.exit(2)
