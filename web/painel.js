/* ============================================================================
   Painel TV Faturamento & Logística — módulo comum às páginas de detalhe.
   Autenticação, leitura do cache, tabela ordenável/paginada e exportação Excel.
   As 4 telas só declaram colunas, KPIs e painéis laterais.
   ========================================================================== */
"use strict";

const SUPABASE_URL = 'https://dzxekwdpktvishdsmiep.supabase.co';
const SUPABASE_KEY = 'sb_publishable_i59McYEiS6vZq6lfLUqB2w_NRVQ6DWN';
const SB = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

const $  = id => document.getElementById(id);
const el = (t, c, h) => { const e = document.createElement(t); if(c) e.className = c; if(h!=null) e.innerHTML = h; return e; };
const MESES = ['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];

/* ---------------------------------------------------------------- formatos */
const F = {
  int:   v => (+v||0).toLocaleString('pt-BR'),
  moeda: v => 'R$ ' + (+v||0).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2}),
  curto: v => { v = +v||0;
    return v >= 1e6 ? 'R$ ' + (v/1e6).toLocaleString('pt-BR',{minimumFractionDigits:1,maximumFractionDigits:1}) + ' mi'
         : v >= 1e3 ? 'R$ ' + (v/1e3).toLocaleString('pt-BR',{maximumFractionDigits:0}) + ' mil'
         : 'R$ ' + v.toLocaleString('pt-BR',{maximumFractionDigits:0}); },
  pct:   v => (+v||0).toLocaleString('pt-BR',{minimumFractionDigits:1,maximumFractionDigits:1}) + '%',
  data:  v => v ? v.slice(8,10)+'/'+v.slice(5,7)+'/'+v.slice(0,4) : '—',
  dia:   v => v ? v.slice(8,10)+'/'+v.slice(5,7) : '—',
};

/* ---------------------------------------------------------------- dados */
/* ⚠️ `ordem` TEM de ser a chave primária COMPLETA. A leitura é paginada por Range, e com
   chave de ordenação não única o Postgres pode devolver a mesma linha em duas páginas
   (e pular outra) — o total sai errado sem erro nenhum. `nf` se repete em dash_venda_linha
   (uma linha por linha de produto) e `nf_dev` em dash_devolucao (o número é do cliente).
   Achado em 22/09/2026: uma NF apareceu com AUDIO duas vezes, R$ 163,65 a mais. */
async function tudo(tabela, campos, ordem, filtro){
  /* Desde 23/09/2026 o cache vai de jan/2025 (~20 mil NF, ~25 mil linhas região × linha): lendo
     página por página em série eram dezenas de idas e voltas. Agora o 1º pedido traz o TOTAL e o
     resto sai em lotes de 6 pedidos simultâneos. A ordem das páginas se mantém (Promise.all
     preserva a ordem) e `ordem` continua tendo de ser a PK completa. */
  const PAG = 1000, LOTE = 6;
  const sel = (opc) => { let x = SB.from(tabela).select(campos, opc); if(filtro) x = filtro(x); return x.order(ordem); };
  const r0 = await sel({count:'exact'}).range(0, PAG-1);
  if(r0.error) throw r0.error;
  const out = [...r0.data];
  if(r0.data.length < PAG) return out;
  if(typeof r0.count !== 'number'){               // sem total: volta à leitura em série
    for(let de = PAG;; de += PAG){
      const { data, error } = await sel().range(de, de+PAG-1);
      if(error) throw error;
      out.push(...data);
      if(data.length < PAG) return out;
    }
  }
  const inicios = [];
  for(let de = PAG; de < r0.count; de += PAG) inicios.push(de);
  for(let i = 0; i < inicios.length; i += LOTE){
    const lote = await Promise.all(inicios.slice(i, i+LOTE).map(de =>
      sel().range(de, de+PAG-1)));
    for(const r of lote){ if(r.error) throw r.error; out.push(...r.data); }
  }
  return out;
}

/* ============================================================================
   CÓPIA LOCAL DAS TABELAS DO DASH (Silvio 01/12/2026 — tráfego do Supabase estourou a cota)
   Antes: TODA abertura de página baixava a base inteira (notas desde jan/2025 ≈ 20 MB + devoluções 5 MB).
   Agora a base fica no navegador (IndexedDB) e só se baixa de novo o que mudou:
     · mesma carga (dash_refresh_log) que a cópia → usa a cópia, ZERO download;
     · carga nova → só as linhas com updated_at depois da carga da cópia (o ETL só regrava o que mudou)
       + conferência do TOTAL de linhas (pega nota excluída/cancelada: total diferente → leitura completa);
     · cópia ausente, ilegível, com mais de 7 dias, ?semcache=1 na URL ou navegador sem armazenamento → leitura completa (como antes).
   Os dados que as pessoas gravam (justificativas, histórico, prazos) NÃO passam por aqui: continuam lidos na hora.
   ========================================================================== */
const LC = { db: undefined, forcar: /[?&]semcache=1/.test(location.search) };
function _lcAbre(){
  if(LC.db !== undefined) return Promise.resolve(LC.db);
  return new Promise(res => {
    try {
      const r = indexedDB.open('amvox_dash_cache', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('t');
      r.onsuccess = () => { LC.db = r.result; res(LC.db); };
      r.onerror = r.onblocked = () => { LC.db = null; res(null); };
    } catch(_){ LC.db = null; res(null); }
  });
}
async function _lcLe(k){
  const db = await _lcAbre(); if(!db) return null;
  return new Promise(res => { try { const q = db.transaction('t').objectStore('t').get(k); q.onsuccess = () => res(q.result || null); q.onerror = () => res(null); } catch(_){ res(null); } });
}
async function _lcGrava(k, v){
  const db = await _lcAbre(); if(!db) return;
  return new Promise(res => { try { const t = db.transaction('t', 'readwrite'); t.objectStore('t').put(v, k); t.oncomplete = t.onerror = t.onabort = () => res(); } catch(_){ res(); } });
}
let _marcaCarga = null;   // { fim: finished_at da última carga OK } — lida uma vez por abertura (consulta de 1 linha)
async function marcaCarga(){
  if(_marcaCarga) return _marcaCarga;
  const r = await SB.from('dash_refresh_log').select('finished_at').eq('ok', true).order('finished_at', {ascending:false}).limit(1);
  _marcaCarga = { fim: r.data && r.data[0] ? r.data[0].finished_at : null };
  return _marcaCarga;
}
/* 02/12/2026 (3ª rodada do tráfego): a cópia vale ENTRE DIAS — o ETL passou a manter o updated_at da linha que não mudou, então
   o delta da 1ª carga do dia é só o que mudou de fato (antes, toda a base). Leitura completa só com cópia de mais de 7 dias,
   ?semcache=1 ou falha. Total diferente (nota excluída/cancelada) → baixa só as CHAVES e tira da cópia o que sumiu.
   ⚠️ Mesma função em web/painel.js e web/index.html (a TV não carrega o painel.js) — mudou num, muda no outro.
   Painel e TV pedem as tabelas com '*' → UMA cópia por tabela no navegador (antes a TV tinha a sua, com outras colunas). */
const LC_VALIDADE = 7 * 24 * 3600 * 1000;
/* `ordem` = chave primária completa (mesma regra do tudo()); campos tem de trazer updated_at para o delta */
async function tudoCache(tabela, campos, ordem){
  const m = await marcaCarga(), k = tabela + '|' + campos + '|' + ordem;
  const pk = ordem.split(','), ch = x => pk.map(c => x[c]).join('|');
  const c = LC.forcar ? null : await _lcLe(k);
  const desde = c ? (c.completa_em || (c.dia ? new Date(c.dia + 'T00:00:00').getTime() : 0)) : 0;   // cópia do formato de 01/12 ('dia')
  const valida = !!(c && c.marca && Array.isArray(c.linhas) && desde && Date.now() - desde < LC_VALIDADE);
  if(valida && m.fim && c.marca === m.fim) return c.linhas;                                    // mesma carga: nada a baixar
  if(valida && m.fim){
    try {                                                                                       // carga nova: só o que mudou
      const novos = await tudo(tabela, campos, ordem, x => x.gt('updated_at', c.marca));
      const mapa = new Map(c.linhas.map(x => [ch(x), x]));
      novos.forEach(x => mapa.set(ch(x), x));
      const tot = await SB.from(tabela).select(pk[0], {count:'exact', head:true});
      if(!tot.error && typeof tot.count === 'number' && tot.count !== mapa.size){                // sumiu nota: confere só as chaves
        const vivas = new Set((await tudo(tabela, ordem, ordem)).map(ch));
        for(const kk of [...mapa.keys()]) if(!vivas.has(kk)) mapa.delete(kk);
      }
      if(!tot.error && typeof tot.count === 'number' && tot.count === mapa.size){
        const linhas = [...mapa.values()];
        await _lcGrava(k, { marca: m.fim, completa_em: desde, linhas });
        return linhas;
      }
    } catch(_){ /* qualquer falha no delta → leitura completa abaixo */ }
  }
  const linhas = await tudo(tabela, campos, ordem);
  if(m.fim) await _lcGrava(k, { marca: m.fim, completa_em: Date.now(), linhas });
  return linhas;
}

const CACHE = {};
async function carregarCache(){
  if(CACHE.nfs) return CACHE;
  const m = await marcaCarga();
  const [nfs, devs] = await Promise.all([
    tudoCache('dash_nf_saida','*','filial,nf,serie'),
    tudoCache('dash_devolucao','*','filial,nf_dev,serie_dev,cliente_cod,cliente_loja')
  ]);
  CACHE.nfs = nfs; CACHE.devs = devs;
  CACHE.atualizado = m.fim ? new Date(m.fim) : null;
  return CACHE;
}

/* dash_venda_linha tem grão NF x LINHA DE PRODUTO — 424 das 1.876 notas têm mais de uma
   linha, então somar por NF aqui DUPLICA nota. Carrega só quando a tela pede. */
async function carregarVendaLinha(){
  if(!CACHE.vls) CACHE.vls = await tudoCache('dash_venda_linha','*','filial,nf,serie,linha');
  return CACHE.vls;
}

/* Venda à ordem: as NOTAS DE REMESSA (5923/6923). A NF-mãe já está em CACHE.nfs
   (venda_ordem = true); a entrega é controlada pelas remessas (regra do Silvio 23/09/2026). */
async function carregarVendaOrdem(){
  if(!CACHE.vo) CACHE.vo = await tudoCache('dash_vo_remessa','*','filial,nf,serie');
  return CACHE.vo;
}

function marcarAtualizacao(){
  const e = $('atualizado'); if(!e) return;
  e.textContent = CACHE.atualizado
    ? CACHE.atualizado.toLocaleString('pt-BR',{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'})
    : '—';
}

/* ================================================================
   SELEÇÃO CRUZADA — clicar em qualquer elemento filtra a tela toda.
   SEL guarda o que está selecionado; cada página informa o MAPA
   (chave da seleção -> campo do registro) e a função que redesenha.
   ================================================================ */
const SEL = {};      // chave -> valor que FILTRA (o código do dado)
const SEL_ROT = {};  // chave -> rótulo que APARECE no chip (texto amigável)
let _mapaSel = {}, _redesenha = () => {};

function configurarSelecao(mapa, redesenha){ _mapaSel = mapa; _redesenha = redesenha; }

/* `valor` é o que existe no dado (ex.: '>15'); `rotulo` é o texto da tela
   (ex.: 'acima de 15 dias'). Confundir os dois quebrava o filtro — foi o bug
   das faixas de dias, reportado pelo Silvio em 21/09. */
function selAlterna(chave, valor, rotulo){
  if(valor == null || valor === '') return;
  if(SEL[chave] === valor){ delete SEL[chave]; delete SEL_ROT[chave]; }
  else { SEL[chave] = valor; SEL_ROT[chave] = rotulo || valor; }
  _redesenha();
}
function selLimpar(chave){
  if(chave){ delete SEL[chave]; delete SEL_ROT[chave]; }
  else Object.keys(SEL).forEach(k => { delete SEL[k]; delete SEL_ROT[k]; });
  _redesenha();
}

/* aplica todas as seleções ativas a uma lista, menos as chaves em `exceto`
   (usado para o painel da própria dimensão não se auto-filtrar até sobrar 1 item).
   `exceto` aceita uma chave ou um array — a matriz região x linha precisa poupar as duas. */
function filtraSel(lista, exceto){
  const fora = Array.isArray(exceto) ? exceto : (exceto ? [exceto] : []);
  const chaves = Object.keys(SEL).filter(k => !fora.includes(k) && _mapaSel[k]);
  if(!chaves.length) return lista;
  return lista.filter(r => chaves.every(k => {
    const campo = _mapaSel[k];
    const v = typeof campo === 'function' ? campo(r) : r[campo];
    return (v == null ? '—' : String(v)) === SEL[k];
  }));
}

const ROTULO_SEL = {cliente:'Cliente', uf:'UF', status:'Status', faixa:'Faixa',
  transportadora:'Transportadora', motivo:'Motivo', origem:'Origem da NF', fonte:'Fonte da entrega',
  regiao:'Região', linha:'Linha', just:'Justificativa', prazo:'Status do plano', resp:'Responsável', pzdata:'Prazo'};

function pintarChips(){
  const alvo = $('chipsSel'); if(!alvo) return;
  const ativos = Object.entries(SEL);
  alvo.innerHTML = ativos.length
    ? `<span class="rot">Filtrando por:</span>` + ativos.map(([k,v]) =>
        `<button class="chip" data-k="${k}">${ROTULO_SEL[k]||k}: <b>${SEL_ROT[k]||v}</b> <span>✕</span></button>`).join('')
      + `<button class="chip lim" data-k="">Limpar tudo</button>`
    : '';
  alvo.style.display = ativos.length ? 'flex' : 'none';
  alvo.querySelectorAll('.chip').forEach(b => b.onclick = () => selLimpar(b.dataset.k || null));
}


/* ---------------------------------------------------------------- filtros da barra superior
   Liga TODO campo da FilterBar ao redesenho. Sem isso o usuário troca a competência (ou a UF,
   ou o status) e a tela não se mexe até clicar em "Aplicar" — foi o bug reportado pelo Silvio
   em 22/09/2026. A TV (index.html) já tinha onchange no seletor de mês; as 5 telas de detalhe
   não tinham nenhum. Fica no motor, e não em cada página, para tela nova já nascer certa. */
function ligarFiltros(){
  const barra = document.querySelector('.filtros');
  if(!barra || !_redesenha) return;
  barra.querySelectorAll('select').forEach(e => e.addEventListener('change', () => _redesenha()));
  barra.querySelectorAll('input').forEach(e => {
    e.addEventListener('change', () => _redesenha());            // sai do campo = aplica
    e.addEventListener('keydown', ev => { if(ev.key === 'Enter') _redesenha(); });
  });
}

/* ---------------------------------------------------------------- consulta por NF
   Pedido do Silvio 23/09/2026: toda tela de detalhe tem o campo "NF" (id fNF). Aceita o número
   com ou sem zeros à esquerda e o INÍCIO do número ("279825", "000279825", "2798"). Com NF
   digitada a competência deixa de filtrar — a nota é achada em qualquer mês do cache. */
function termoNF(){
  const e = $('fNF');
  return e ? e.value.replace(/\D/g, '').replace(/^0+/, '') : '';
}
function casaNF(termo, ...numeros){
  if(!termo) return true;
  return numeros.some(n => String(n || '').split(/[^0-9]+/)
    .some(x => x && x.replace(/^0+/, '').startsWith(termo)));
}

/* Rótulo de barra com valor E participação. O % é sobre o total da DIMENSÃO INTEIRA,
   não sobre os 8 itens exibidos — senão a soma dos rótulos daria 100% enganosamente. */
function rotValPct(v, total){
  return F.curto(v) + (total ? ' · ' + (100*v/total).toFixed(1).replace('.',',') + '%' : '');
}
function rotIntPct(n, total, suf){
  return F.int(n) + (suf ? ' ' + suf : '') +
         (total ? ' · ' + (100*n/total).toFixed(1).replace('.',',') + '%' : '');
}

/* ---------------------------------------------------------------- KPIs */
function kpis(destino, lista){
  $(destino).innerHTML = lista.map(k =>
    `<div class="kpi ${k.alerta?'al':''}"><div class="t">${k.titulo}</div>`+
    `<div class="v">${k.valor}</div><div class="n">${k.nota||''}</div></div>`).join('');
}

/* ---------------------------------------------------------------- card = filtro
   Regra Silvio 01/10/2026 (TODAS as telas): card de resumo é sempre filtro — clicou, a grade abaixo mostra os dados
   que sustentam o número; clicou de novo (ou no card de total, chave ''), o filtro sai. O card ativo fica destacado.
   chaves[i] = chave do i-ésimo card ('' = total / tira o filtro); ativo = chave ativa (ou lista de chaves ativas). */
function cardsClicaveis(elId, chaves, ativo, aoClicar){
  const el = $(elId); if(!el) return;
  const at = Array.isArray(ativo) ? ativo : [ativo];
  el.querySelectorAll('.kpi').forEach((k, i) => {
    const ch = chaves[i]; if(ch === undefined || ch === null) return;
    const sel = ch !== '' && at.includes(ch);
    k.classList.add('clic'); k.classList.toggle('sel', sel);
    k.title = ch === '' ? 'Clique para ver tudo (tira o filtro do card)' : (sel ? 'Clique para tirar o filtro' : 'Clique para filtrar a grade por este card');
    k.onclick = () => aoClicar(ch, sel);
  });
}

/* ---------------------------------------------------------------- faixas de dias sem entrega
   Régua aprovada pelo Silvio em 01/10/2026: o antigo "acima de 15 dias" abre em 16–30, 31–45, 46–60,
   61–90, 91–180 e acima de 180. MESMA régua de faixa_de() em etl/refresh_dash.py e do FAIXA_ENTREGA
   de sql/01_extracao/01_nf_saida.sql. A tela recalcula a faixa pelos dias (fxDe) para não depender
   do código gravado na carga — assim nenhuma tela quebra entre a carga e a publicação. */
/* faixas em DIAS ÚTEIS desde 06/11/2026 (Silvio: a roteirização não é feita aos fins de semana) — ETL dias_uteis_desde() */
const FAIXAS = [
  {k:'0-2',    rot:'0–2 dias úteis',          nota:'normal',                cls:'et-0-2',    tv:'f1', ate:2},
  {k:'3-7',    rot:'3–7 dias úteis',          nota:'acompanhar',            cls:'et-3-7',    tv:'f2', ate:7},
  {k:'8-15',   rot:'8–15 dias úteis',         nota:'cobrar transportadora', cls:'et-8-15',   tv:'f3', ate:15},
  {k:'16-30',  rot:'16–30 dias úteis',        nota:'risco',                 cls:'et-16-30',  tv:'f4', ate:30},
  {k:'31-45',  rot:'31–45 dias úteis',        nota:'risco',                 cls:'et-31-45',  tv:'f5', ate:45},
  {k:'46-60',  rot:'46–60 dias úteis',        nota:'risco',                 cls:'et-46-60',  tv:'f6', ate:60},
  {k:'61-90',  rot:'61–90 dias úteis',        nota:'risco alto',            cls:'et-61-90',  tv:'f7', ate:90},
  {k:'91-180', rot:'91–180 dias úteis',       nota:'risco alto',            cls:'et-91-180', tv:'f8', ate:180},
  {k:'>180',   rot:'acima de 180 dias úteis', nota:'crítico',               cls:'et-180',    tv:'f9', ate:Infinity},
];
const FX_POR_K = Object.fromEntries(FAIXAS.map(f => [f.k, f]));
const faixaDe = dias => FAIXAS.find(f => (+dias || 0) <= f.ate).k;
/* faixa da nota: só quem está na fila (sem data de entrega) tem faixa */
const fxDe = x => x && x.faixa_entrega ? faixaDe(x.dias_sem_entrega) : null;

/* ---------------------------------------------------------------- tabela */
function Tabela(cfg){
  // cfg: { alvo, colunas:[{k,t,fmt,cls,esq,html,grupo}], linhas, porPagina, ordem, desc }
  // `grupo` (opcional): colunas vizinhas com o mesmo grupo ganham um cabeçalho comum acima (ex.: Plano de ação)
  let ordem = cfg.ordem, desc = cfg.desc !== false, pagina = 0;
  const pp = cfg.porPagina || 50;
  const raiz = $(cfg.alvo);

  function ordenar(l){
    if(!ordem) return l;
    return [...l].sort((a,b) => {
      const x = a[ordem], y = b[ordem];
      const nx = (x===null||x===undefined||x==='') ? -Infinity : (isNaN(+x) ? String(x) : +x);
      const ny = (y===null||y===undefined||y==='') ? -Infinity : (isNaN(+y) ? String(y) : +y);
      const r = nx < ny ? -1 : nx > ny ? 1 : 0;
      return desc ? -r : r;
    });
  }
  function pintar(){
    const ord = ordenar(cfg.linhas);
    const tot = ord.length, paginas = Math.max(1, Math.ceil(tot/pp));
    if(pagina >= paginas) pagina = paginas-1;
    const fatia = ord.slice(pagina*pp, pagina*pp+pp);
    raiz.innerHTML =
      `<div class="rolar"><table class="tbl"><thead>` + cabGrupos(cfg.colunas) + `<tr>` +
        cfg.colunas.map(c =>
          `<th class="${c.esq?'esq':''} ${ordem===c.k?'ord '+(desc?'':'asc'):''}" data-k="${c.k}">${c.t}</th>`).join('') +
      `</tr></thead><tbody>` +
        (fatia.length ? fatia.map((r,ir) => `<tr ${cfg.aoClicar?`class="clicavel" data-r="${ir}" title="Clique para filtrar a tela"`:''}>` + cfg.colunas.map(c => {
            const v = c.html ? c.html(r) : (c.fmt ? c.fmt(r[c.k]) : (r[c.k] ?? '—'));
            return `<td class="${c.esq?'esq':''} ${c.cls||''}">${v}</td>`;
          }).join('') + '</tr>').join('')
         : `<tr><td colspan="${cfg.colunas.length}"><div class="vazio">Sem dados no período.</div></td></tr>`) +
      `</tbody></table></div>` +
      `<div class="pag"><span>${F.int(tot)} ${tot===1?'registro':'registros'} · página ${pagina+1} de ${paginas}</span>` +
      `<span><button ${pagina===0?'disabled':''} data-p="ant">Anterior</button>` +
      `<button ${pagina>=paginas-1?'disabled':''} data-p="prox">Próxima</button></span></div>`;
    if(cfg.aoClicar) raiz.querySelectorAll('tbody tr[data-r]').forEach(tr =>
      tr.onclick = ev => {
        // campo editável dentro da linha (ex.: justificativa logística) não dispara o filtro cruzado
        if(ev.target.closest('select,input,textarea,button,a,label')) return;
        cfg.aoClicar(fatia[+tr.dataset.r]);
      });
    if(cfg.aoPintar) cfg.aoPintar(raiz, fatia);
    raiz.querySelectorAll('th[data-k]').forEach(th => th.onclick = () => {
      const k = th.dataset.k;
      if(ordem === k) desc = !desc; else { ordem = k; desc = true; }
      pagina = 0; pintar();
    });
    raiz.querySelectorAll('.pag button').forEach(b => b.onclick = () => {
      pagina += (b.dataset.p === 'prox' ? 1 : -1); pintar();
      raiz.querySelector('.rolar').scrollTop = 0;
    });
  }
  this.dados = l => { cfg.linhas = l; pagina = 0; pintar(); };
  this.atual = () => ordenar(cfg.linhas);
  pintar();
}

function cabGrupos(colunas){
  if(!colunas.some(c => c.grupo)) return '';
  const blocos = [];
  colunas.forEach(c => {
    const g = c.grupo || '';
    if(blocos.length && blocos[blocos.length-1].g === g) blocos[blocos.length-1].n++;
    else blocos.push({g, n:1});
  });
  return '<tr class="grupo">' + blocos.map(b => `<th colspan="${b.n}" class="${b.g ? 'gr' : ''}">${b.g}</th>`).join('') + '</tr>';
}

/* ---------------------------------------------------------------- painel lateral de barras */
function barras(destino, itens, cor, chaveSel){
  const max = Math.max(1, ...itens.map(i => i.v));
  const alvo = $(destino);
  alvo.innerHTML = itens.length ? itens.map((i,idx) => {
    const sel = chaveSel && SEL[chaveSel] === (i.valor !== undefined ? i.valor : i.nome);
    return `<div class="it ${chaveSel?'clicavel':''} ${sel?'sel':''}" data-i="${idx}" `+
      `${chaveSel?`title="Clique para filtrar a tela por ${i.nome}"`:''}>`+
      `<div class="tp"><span class="nm">${i.nome}</span><b>${i.rot}</b></div>`+
      `<div class="br ${cor||''}" style="width:${Math.max(3, i.v/max*100)}%"></div></div>`;
  }).join('') : '<div class="vazio" style="padding:18px">Sem dados.</div>';
  if(chaveSel) alvo.querySelectorAll('.it').forEach(e => {
    const i = itens[+e.dataset.i];
    e.onclick = () => selAlterna(chaveSel, i.valor !== undefined ? i.valor : i.nome, i.nome);
  });
}

/* ---------------------------------------------------------------- matriz cruzada
   Grade linhas x colunas com heatmap e total nas duas bordas. Cada célula, cada
   cabeçalho de linha e cada cabeçalho de coluna filtram a tela (filtro cruzado, §12).
   `fmt` formata o valor; `chaveL`/`chaveC` são as dimensões que o clique seleciona. */
function matriz(destino, dados, opc){
  const {linhas, colunas, fmt, chaveL, chaveC} = opc;
  const alvo = $(destino); if(!alvo) return;
  if(!linhas.length || !colunas.length){
    alvo.innerHTML = '<div class="vazio">Sem dados.</div>'; return;
  }
  const val = (l,c) => (dados[l] && dados[l][c]) || 0;
  const totL = l => colunas.reduce((s,c)=>s+val(l,c),0);
  const totC = c => linhas.reduce((s,l)=>s+val(l,c),0);
  const geral = linhas.reduce((s,l)=>s+totL(l),0);
  const pico = Math.max(1, ...linhas.flatMap(l => colunas.map(c => val(l,c))));
  const th = colunas.map(c =>
    `<th class="cab-c ${SEL[chaveC]===c?'sel':''}" data-c="${c}">${c}</th>`).join('');
  const pctG = v => geral ? (100*v/geral).toFixed(1).replace('.',',')+'%' : '—';
  const corpo = linhas.map(l => {
    const tds = colunas.map(c => {
      const v = val(l,c);
      // intensidade no laranja da marca; teto em 0.85 para o texto continuar legível
      const op = v > 0 ? 0.08 + 0.77*Math.sqrt(v/pico) : 0;
      return `<td class="cel ${v?'clicavel':''}" data-l="${l}" data-c="${c}"
                  style="background:rgba(245,166,35,${op.toFixed(3)})"
                  title="${l} · ${c}">${v ? fmt(v) : '—'}</td>`;
    }).join('');
    // 2ª linha: quanto CADA CÉLULA representa do total geral do quadro (pedido do Silvio 22/09)
    const pcts = colunas.map(c => {
      const v = val(l,c);
      return `<td class="pcel">${v ? pctG(v) : ''}</td>`;
    }).join('');
    return `<tr><th class="cab-l ${SEL[chaveL]===l?'sel':''}" data-l="${l}" rowspan="2">${l}</th>${tds}`+
           `<td class="tot">${fmt(totL(l))}</td>`+
           `<td class="part">${pctG(totL(l))}</td></tr>`+
           `<tr class="lpct">${pcts}<td class="tot pcel">${pctG(totL(l))}</td><td class="part"></td></tr>`;
  }).join('');
  alvo.innerHTML = `<table class="mtz"><thead><tr><th></th>${th}`+
    `<th class="tot">TOTAL</th><th class="part">%</th></tr></thead><tbody>${corpo}</tbody>`+
    `<tfoot><tr><th>TOTAL</th>${colunas.map(c=>`<td class="tot">${fmt(totC(c))}</td>`).join('')}`+
    `<td class="tot">${fmt(geral)}</td><td class="part">100%</td></tr>`+
    `<tr><th class="part">%</th>${colunas.map(c=>
      `<td class="part">${pctG(totC(c))}</td>`).join('')}`+
    `<td class="part">100%</td><td class="part"></td></tr></tfoot></table>` +
    // conferência: a soma dos totais por linha tem de dar o total geral, e este tem de fechar
    // com a FAT PLUS do mesmo recorte. Valor CHEIO, sem abreviar, para dar para conferir.
    `<div class="mtz-conf"><span>Soma dos totais por ${opc.rotuloL || 'linha'}</span>` +
    `<b>${F.moeda(linhas.reduce((s,l)=>s+totL(l),0))}</b>` +
    `<span class="ok">= total geral do quadro · mesma régua da FAT PLUS, <b>sem as NF canceladas</b>`+
    ` (a view ainda conta algumas)</span></div>`;
  // clique: célula seleciona as DUAS dimensões; cabeçalho seleciona só a sua
  alvo.querySelectorAll('td.cel.clicavel').forEach(e => e.onclick = () => {
    SEL[chaveL] = e.dataset.l; SEL_ROT[chaveL] = e.dataset.l;
    SEL[chaveC] = e.dataset.c; SEL_ROT[chaveC] = e.dataset.c;
    _redesenha && _redesenha();
  });
  alvo.querySelectorAll('th.cab-l').forEach(e => e.onclick = () => selAlterna(chaveL, e.dataset.l));
  alvo.querySelectorAll('th.cab-c').forEach(e => e.onclick = () => selAlterna(chaveC, e.dataset.c));
}

/* ---------------------------------------------------------------- Excel (.xlsx nativo) */
const CRCT = (() => { const t = new Uint32Array(256);
  for(let n=0;n<256;n++){ let c=n; for(let k=0;k<8;k++) c = (c&1) ? (0xEDB88320^(c>>>1)) : (c>>>1); t[n]=c>>>0; } return t; })();
const crc32 = u8 => { let c = 0xFFFFFFFF; for(let i=0;i<u8.length;i++) c = CRCT[(c^u8[i])&0xFF]^(c>>>8); return (c^0xFFFFFFFF)>>>0; };
const xmlEsc = s => String(s??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
const colLetra = n => { let s=''; while(n>0){ const r=(n-1)%26; s=String.fromCharCode(65+r)+s; n=(n-r-1)/26; } return s; };

function zipar(arqs){
  const enc = new TextEncoder(), partes = [], central = []; let off = 0;
  const u16 = v => [v&255,(v>>8)&255], u32 = v => [v&255,(v>>8)&255,(v>>16)&255,(v>>24)&255];
  for(const a of arqs){
    const nb = enc.encode(a.nome), crc = crc32(a.dados), n = a.dados.length;
    const lh = [].concat(u32(0x04034b50),u16(20),u16(0x0800),u16(0),u16(0),u16(0),u32(crc),u32(n),u32(n),u16(nb.length),u16(0));
    partes.push(new Uint8Array(lh), nb, a.dados);
    central.push([].concat(u32(0x02014b50),u16(20),u16(20),u16(0x0800),u16(0),u16(0),u16(0),u32(crc),u32(n),u32(n),
      u16(nb.length),u16(0),u16(0),u16(0),u16(0),u32(0),u32(off)), nb);
    off += lh.length + nb.length + n;
  }
  const cdIni = off, cd = [];
  for(let i=0;i<central.length;i+=2){ const h = new Uint8Array(central[i]); cd.push(h, central[i+1]); off += h.length + central[i+1].length; }
  const eocd = new Uint8Array([].concat(u32(0x06054b50),u16(0),u16(0),u16(arqs.length),u16(arqs.length),u32(off-cdIni),u32(cdIni),u16(0)));
  const todos = [...partes,...cd,eocd]; let tot = 0; todos.forEach(p => tot += p.length);
  const out = new Uint8Array(tot); let p = 0; todos.forEach(b => { out.set(b,p); p += b.length; });
  return out;
}

/* Data ISO do cache ('2026-09-25' ou '2026-09-25T13:14:32...') → nº de série do Excel.
   Qualquer outra coisa → null (segue como texto). Com hora, devolve fração do dia. */
function serialData(v){
  if(typeof v !== 'string') return null;
  const m = v.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?)?/);
  if(!m || v.length > 40) return null;
  const dias = Math.round((Date.UTC(+m[1], +m[2]-1, +m[3]) - Date.UTC(1899, 11, 30)) / 864e5);
  if(!m[4]) return dias;
  return +(dias + ((+m[4])*3600 + (+m[5])*60 + (+(m[6]||0)))/86400).toFixed(6);
}

/* Mesmo padrão dos arquivos do app de preços: cabeçalho AMVOX, aba com o nome do relatório. */
function exportarXLSX(nomeArq, titulo, subtitulo, colunas, linhas){
  const enc = new TextEncoder(), A = s => enc.encode(s);
  const d = new Date(), p2 = n => String(n).padStart(2,'0');
  const dataBr = `${p2(d.getDate())}/${p2(d.getMonth()+1)}/${d.getFullYear()} ${p2(d.getHours())}:${p2(d.getMinutes())}`;
  const ult = colLetra(colunas.length);
  const txt = (ref,v,s) => `<c r="${ref}" t="inlineStr"${s?` s="${s}"`:''}><is><t>${xmlEsc(v)}</t></is></c>`;
  let rows = '';
  rows += `<row r="1" ht="20" customHeight="1">${txt('A1','AMVOX / REISTAR — CONTROLADORIA',3)}</row>`;
  rows += `<row r="2" ht="17" customHeight="1">${txt('A2', titulo, 4)}</row>`;
  rows += `<row r="3">${txt('A3', `${subtitulo} · gerado em ${dataBr} · ${linhas.length} registros · uso interno`, 5)}</row>`;
  rows += '<row r="4"></row>';
  rows += `<row r="5">${colunas.map((c,i)=>txt(colLetra(i+1)+'5', c.t, 6)).join('')}</row>`;
  linhas.forEach((l,i) => { const r = i+6;
    rows += `<row r="${r}">` + colunas.map((c,j) => {
      const ref = colLetra(j+1)+r, v = c.val ? c.val(l) : l[c.k];
      if(c.tipo === 'n' && v != null && v !== '') return `<c r="${ref}" s="2"><v>${Number(v).toFixed(2)}</v></c>`;
      /* Data vai como DATA de verdade no padrão brasileiro (dd/mm/aaaa), não como texto
         AAAA-MM-DD — pedido da Logística, 25/09/2026. Vale para toda coluna cujo valor seja
         data ISO do cache, em todas as telas, sem declarar nada na página. */
      const sd = serialData(v);
      if(sd != null) return `<c r="${ref}" s="${sd % 1 ? 8 : 7}"><v>${sd}</v></c>`;
      return txt(ref, v == null ? '' : v);
    }).join('') + '</row>';
  });
  const sheet = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'+
    '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'+
    '<sheetViews><sheetView workbookViewId="0"><pane ySplit="5" topLeftCell="A6" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>'+
    '<cols>'+colunas.map((c,i)=>`<col min="${i+1}" max="${i+1}" width="${c.w||16}" customWidth="1"/>`).join('')+'</cols>'+
    `<sheetData>${rows}</sheetData>`+
    `<mergeCells count="3"><mergeCell ref="A1:${ult}1"/><mergeCell ref="A2:${ult}2"/><mergeCell ref="A3:${ult}3"/></mergeCells>`+
    '</worksheet>';
  const styles = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'+
    '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'+
    '<numFmts count="3"><numFmt numFmtId="164" formatCode="#,##0.00"/>'+
    '<numFmt numFmtId="165" formatCode="dd/mm/yyyy"/><numFmt numFmtId="166" formatCode="dd/mm/yyyy hh:mm"/></numFmts>'+
    '<fonts count="6"><font><sz val="11"/><name val="Calibri"/></font>'+
    '<font><b/><sz val="11"/><name val="Calibri"/></font>'+
    '<font><b/><sz val="14"/><color rgb="FF1A1F2E"/><name val="Calibri"/></font>'+
    '<font><b/><sz val="11"/><color rgb="FFC77C00"/><name val="Calibri"/></font>'+
    '<font><sz val="9"/><color rgb="FF5B6478"/><name val="Calibri"/></font>'+
    '<font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts>'+
    '<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>'+
    '<fill><patternFill patternType="solid"><fgColor rgb="FF1A1F2E"/><bgColor indexed="64"/></patternFill></fill></fills>'+
    '<borders count="1"><border/></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'+
    '<cellXfs count="9"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'+
    '<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>'+
    '<xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>'+
    '<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/>'+
    '<xf numFmtId="0" fontId="3" fillId="0" borderId="0" xfId="0" applyFont="1"/>'+
    '<xf numFmtId="0" fontId="4" fillId="0" borderId="0" xfId="0" applyFont="1"/>'+
    '<xf numFmtId="0" fontId="5" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/>'+
    '<xf numFmtId="165" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>'+
    '<xf numFmtId="166" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs>'+
    '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
  const ct = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'+
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'+
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'+
    '<Default Extension="xml" ContentType="application/xml"/>'+
    '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'+
    '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'+
    '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>';
  const rels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'+
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>';
  const aba = titulo.replace(/[:\\\/?*\[\]]/g,'-').slice(0,31);
  const wb = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'+
    '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'+
    `<sheets><sheet name="${xmlEsc(aba)}" sheetId="1" r:id="rId1"/></sheets></workbook>`;
  const wbr = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'+
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>'+
    '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>';
  const zip = zipar([{nome:'[Content_Types].xml',dados:A(ct)},{nome:'_rels/.rels',dados:A(rels)},
    {nome:'xl/workbook.xml',dados:A(wb)},{nome:'xl/_rels/workbook.xml.rels',dados:A(wbr)},
    {nome:'xl/styles.xml',dados:A(styles)},{nome:'xl/worksheets/sheet1.xml',dados:A(sheet)}]);
  const url = URL.createObjectURL(new Blob([zip],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
  const a = document.createElement('a'); a.href = url; a.download = nomeArq;
  document.body.appendChild(a); a.click();
  setTimeout(()=>{ document.body.removeChild(a); URL.revokeObjectURL(url); }, 1500);
}
const hojeArq = () => { const d = new Date(), p = n => String(n).padStart(2,'0');
  return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())}`; };

/* ---------------------------------------------------------------- login */
function montarLogin(){
  document.body.insertAdjacentHTML('afterbegin', `
<div id="login">
  <div class="marca">AMVO<b>X</b></div>
  <div class="subm">Faturamento &amp; Logística · Controladoria</div>
  <div class="card">
    <div id="fLogin">
      <label for="em">E-mail</label><input id="em" type="email" autocomplete="username">
      <label for="pw">Senha</label>
      <div class="pww"><input id="pw" type="password" autocomplete="current-password"><button type="button" class="pweye" data-alvo="pw" title="Mostrar/ocultar senha">👁</button></div>
      <button class="btn" id="bEntrar">Entrar</button>
      <button class="ghost" id="bEsqueci">Esqueci / quero definir minha senha</button>
      <div class="msg" id="msg"></div>
    </div>
    <div id="fSenha" style="display:none">
      <p style="font-size:14px;color:#C9C9C5">Defina a sua senha de acesso.</p>
      <label for="np">Nova senha (mín. 8 caracteres)</label>
      <div class="pww"><input id="np" type="password" autocomplete="new-password"><button type="button" class="pweye" data-alvo="np">👁</button></div>
      <label for="np2">Repita a senha</label>
      <div class="pww"><input id="np2" type="password" autocomplete="new-password"><button type="button" class="pweye" data-alvo="np2">👁</button></div>
      <button class="btn" id="bSalvarSenha">Salvar senha e entrar</button>
      <div class="msg" id="mSenha"></div>
    </div>
  </div>
  <div class="rodape">AMVOX · Reistar — acesso restrito</div>
</div>`);
  document.querySelectorAll('#login .pweye').forEach(b => b.onclick = () => {
    const i = $(b.dataset.alvo); const m = i.type === 'password';
    i.type = m ? 'text' : 'password'; b.textContent = m ? '🙈' : '👁'; i.focus(); });
  $('bEntrar').onclick = async () => {
    const m = $('msg'); m.className = 'msg'; m.textContent = 'Entrando…';
    const { error } = await SB.auth.signInWithPassword({ email:$('em').value.trim(), password:$('pw').value.trim() });
    if(error){ m.className='msg err'; m.textContent = 'Não foi possível entrar: e-mail ou senha incorretos.'; }
    else { m.textContent=''; abrir(); }
  };
  $('pw').addEventListener('keydown', e => { if(e.key==='Enter') $('bEntrar').click(); });
  $('bEsqueci').onclick = async () => {
    const m = $('msg'), email = $('em').value.trim();
    if(!email){ m.className='msg err'; m.textContent='Digite o e-mail acima e clique de novo.'; return; }
    const { error } = await SB.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname });
    m.className = error ? 'msg err' : 'msg ok';
    m.textContent = error ? 'Não foi possível enviar: ' + error.message
      : 'Enviado! O link é de uso único e vale por pouco tempo; se não chegar, fale com a Controladoria.';
  };
  $('bSalvarSenha').onclick = async () => {
    const m = $('mSenha'), p1 = $('np').value.trim(), p2 = $('np2').value.trim();
    if(p1.length < 8){ m.className='msg err'; m.textContent='A senha precisa ter pelo menos 8 caracteres.'; return; }
    if(p1 !== p2){ m.className='msg err'; m.textContent='As senhas não conferem.'; return; }
    const { error } = await SB.auth.updateUser({ password:p1 });
    if(error){ m.className='msg err'; m.textContent='Erro: ' + error.message; return; }
    history.replaceState(null,'',location.pathname); abrir();
  };
  const ehConvite = /type=(invite|recovery|signup)/.test(location.hash);
  SB.auth.onAuthStateChange((ev, s) => {
    if(ev === 'PASSWORD_RECOVERY' || (s && ehConvite)){
      $('login').style.display='flex'; $('fLogin').style.display='none'; $('fSenha').style.display='block';
    }
  });
}

/* ---------------------------------------------------------------- acesso por aplicativo (07/10/2026)
   Usuário sem o Dash liberado no perfil vê um aviso no lugar do painel (o banco também bloqueia).
   Perfil sem a coluna `apps` (transição) ou falha de leitura = segue; quem trava de verdade é o banco. */
async function semAppDash(session){
  let apps = null;
  try { const r = await SB.from('profiles').select('*').eq('id', session.user.id).single(); apps = r.data && r.data.apps; } catch(_){}
  if(!Array.isArray(apps) || apps.includes('dash')) return false;
  document.body.innerHTML = '<div style="max-width:520px;margin:12vh auto;padding:28px;font:15px/1.6 -apple-system,sans-serif;' +
    'background:#fff;border:1px solid #E6E5E2;border-radius:12px;color:#17181A"><b>Seu usuário não tem acesso ao Dash de Faturamento &amp; Logística.</b><br>' +
    'Se precisar, fale com a Controladoria.<div style="margin-top:16px"><a href="https://silvio8809-arch.github.io/app.ctrl_amvox/">Ir para o início</a> · ' +
    '<a href="#" id="semAppSair">Sair</a></div></div>';
  document.getElementById('semAppSair').onclick = async e => { e.preventDefault(); await SB.auth.signOut(); location.reload(); };
  return true;
}

/* registro de acesso (Silvio 13/10/2026 — informe de gestão de uso): grava quando a tela está VISÍVEL (abrir, recarregar
   ou voltar para a aba); o banco limita a 1 registro a cada 30 min por pessoa. Falhou = segue (não atrapalha a tela). */
function registraAcesso(origem){
  try { if(document.visibilityState === 'visible')
    SB.rpc('dash_registra_acesso', {p_origem:origem, p_pagina:(location.pathname.split('/').pop() || 'index.html')}).then(() => {}, () => {}); } catch(_){}
}

/* BOTÕES DE SESSÃO em todas as telas (Silvio 09/11/2026): "⇄ Mudar de módulo" leva ao PORTAL do app (que só mostra os módulos
   liberados no perfil — profiles.apps; o banco continua travando) e "Sair" encerra a sessão. Mesmo visual das telas do app de Preços. */
const PORTAL_MODULOS = 'https://silvio8809-arch.github.io/app.ctrl_amvox/index.html';
function botoesSessao(){
  if(document.getElementById('botoesSessao')) return;
  const est = 'cursor:pointer;border:1px solid #444;background:#141414;color:#eee;font:600 12px -apple-system,sans-serif;' +
              'padding:7px 14px;border-radius:99px;box-shadow:0 2px 8px rgba(0,0,0,.3);margin-left:8px';
  document.body.insertAdjacentHTML('beforeend', '<div id="botoesSessao" style="position:fixed;right:14px;bottom:14px;z-index:999">' +
    `<button type="button" id="bMudarModulo" style="${est}" title="Voltar ao início e escolher outro módulo">⇄ Mudar de módulo</button>` +
    `<button type="button" id="bSairSessao" style="${est}" title="Encerrar a sessão neste navegador">Sair ⎋</button></div>`);
  document.getElementById('bMudarModulo').onclick = () => { location.href = PORTAL_MODULOS; };
  document.getElementById('bSairSessao').onclick = async () => { try { await SB.auth.signOut(); } catch(_){} location.reload(); };
}

/* ---------------------------------------------------------------- arranque */
let _pagina = null;
/* USUÁRIO CONECTADO no cabeçalho de todas as abas (Silvio 04/11/2026: "colocar o conectado em todas as abas") */
function mostrarUsuario(session){
  const u = session && session.user, dir = document.querySelector('header .dir'); if(!u || !dir) return;
  const nome = (u.user_metadata && u.user_metadata.nome) || '', txt = nome ? `${nome} (${u.email})` : (u.email || '');
  let b = document.getElementById('usuarioLogado');
  if(!b){ dir.insertAdjacentHTML('beforeend', '<br>Conectado: <b id="usuarioLogado" title="Usuário logado nesta tela agora"></b>'); b = document.getElementById('usuarioLogado'); }
  b.textContent = txt;
}
async function abrir(){
  const { data:{ session } } = await SB.auth.getSession();
  const convite = /type=(invite|recovery|signup)/.test(location.hash);
  if(!session || convite){ $('login').style.display='flex'; return; }
  $('login').style.display='none';
  if(await semAppDash(session)) return;
  mostrarUsuario(session);
  botoesSessao();
  registraAcesso('painel');
  if(!window._acessoVis){ window._acessoVis = true; document.addEventListener('visibilitychange', () => registraAcesso('painel')); }
  try { await carregarCache(); marcarAtualizacao(); await _pagina(); ligarFiltros(); }
  catch(e){ $('erro').style.display='block'; $('erro').textContent = 'Falha ao carregar: ' + (e.message||e); }
}
/* Atualização da tela a cada 10 min (mesmo padrão do dash de preço). Não recarrega com a
   tela de login aberta, para não apagar o que a pessoa está digitando.
   01/10/2026 (plano de ação editável na fila): também NÃO recarrega com um campo em edição (foco num
   input/textarea/select) nem quando a página avisa que está ocupada (`window.telaOcupada()`: envio de
   anexo em andamento, texto ainda não salvo, histórico aberto). Vencidos os 10 min, tenta a cada minuto
   até a tela ficar livre. */
/* 🔴 TRÁFEGO (Silvio 27/11/2026, REGRA DURA — cota de egress do Supabase estourada): a tela NÃO rebaixa a base por relógio.
   A cada 2 min só pergunta "houve carga nova?" (última linha OK de dash_refresh_log — poucos bytes) e só recarrega quando
   houver (o ETL grava ~9×/dia). Antes: recarga completa a cada 10 min = a base inteira de notas (≈ 20 MB) por tela aberta.
   Página com dado que muda FORA da carga (ex.: Protocolos — aceites, pedidos) define window.recargaLeve(): a cada 10 min ela
   relê só o que é dela (RPCs pequenas), sem rebaixar a base. Continua valendo: não recarrega com a tela de login aberta, com
   campo em edição nem com a página ocupada (window.telaOcupada) — tenta de novo na próxima checagem. */
let _cargaNovaPendente = false, _ultLeve = Date.now();
const _telaLivre = () => {
  const l = $('login'); if(l && l.style.display === 'flex') return false;
  const a = document.activeElement; if(a && a.matches && a.matches('input,textarea,select')) return false;
  return !(typeof window.telaOcupada === 'function' && window.telaOcupada());
};
async function _houveCargaNova(){
  if(!CACHE.atualizado) return false;
  const r = await SB.from('dash_refresh_log').select('finished_at').eq('ok', true).order('finished_at', {ascending:false}).limit(1);
  return !r.error && r.data && r.data[0] && new Date(r.data[0].finished_at).getTime() > CACHE.atualizado.getTime();
}
setInterval(async () => {
  if(document.hidden) return;                                   // aba em segundo plano não consulta nada
  try { if(!_cargaNovaPendente) _cargaNovaPendente = await _houveCargaNova(); } catch(_){}
  if(!_telaLivre()) return;
  if(_cargaNovaPendente) { location.reload(); return; }
  if(typeof window.recargaLeve === 'function' && Date.now() - _ultLeve >= 10*60*1000){
    _ultLeve = Date.now(); try { await window.recargaLeve(); } catch(_){}
  }
}, 2*60*1000);
document.addEventListener('visibilitychange', async () => {       // voltou para a aba: confere na hora (sem esperar 2 min)
  if(document.hidden) return;
  try { if(await _houveCargaNova() && _telaLivre()) location.reload(); } catch(_){}
});

function iniciarPagina(fn){
  _pagina = fn;
  document.addEventListener('DOMContentLoaded', () => { montarLogin(); abrir(); });
}
