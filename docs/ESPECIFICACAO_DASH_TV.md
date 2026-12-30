# Especificação — Dashboard TV Faturamento & Logística (AMVOX)

**Versão 1.66** · 30/12/2026 · Dono das definições: Silvio Amaral (Controladoria) · Mantido por: Claude

> Documento de consulta e de validação. Descreve **o que cada número do painel significa e como é
> calculado**. Toda definição nova aprovada pelo Silvio gera uma nova versão deste documento, com a
> mudança registrada no **Histórico** (última seção). O código do painel declara a versão que
> implementa; se os dois divergirem, a atualização automática avisa no resumo.

## 1. Para que serve

Painel em duas camadas, alimentado pelo Protheus (TOTVS):

| Tela | Pergunta que responde |
|---|---|
| **TV (início)** | Como está o mês: notas emitidas, maiores clientes, notas sem entrega, devoluções |
| **Notas emitidas** | Quais notas saíram, de quanto, e em que situação cada uma está |
| **Top clientes** | Quem concentra o faturamento |
| **Sem data de entrega** | Quais notas ainda não têm entrega registrada — a fila de ação |
| **Devoluções** | O que voltou, de quem e por quê |
| **Região × linha** | Onde e o que se vende (Nordeste, Sudeste… × Áudio, Lar…) |
| **Auditoria** | Desvios encontrados por controles automáticos (subgrupos LOG e FAT) |

Todas as telas de detalhe têm filtros, filtro cruzado (clicar em qualquer barra, linha ou célula
filtra a tela inteira) e exportação para Excel.

**Consulta pelo número da NF** — campo *NF* em todas as telas de detalhe. Aceita o número com ou sem
zeros à esquerda e também o começo dele ("279825", "000279825" ou "2798"). Com a NF digitada, a
competência deixa de filtrar: a nota é encontrada em qualquer mês. O que o campo procura em cada tela:

| Tela | Procura na |
|---|---|
| Notas emitidas · Top clientes · Região × linha | NF de venda |
| Sem data de entrega | NF da fila; no quadro de venda à ordem, a NF-mãe **ou** qualquer remessa dela (mostra também as concluídas) |
| Devoluções | NF de devolução **ou** a NF de venda de origem |
| Auditoria | NF-mãe **ou** remessa da ocorrência |

## 2. Princípios que valem para tudo

- **Base somente leitura.** O painel só lê o Protheus; nunca grava nada no ERP.
- **FAT PLUS = relatório OFICIAL de receita bruta, deduções e bonificações** (Silvio 03/11/2026): traz os critérios
  contábeis em tempo real, sem esperar a contabilização do mês. Devolução que a FAT PLUS traz como **DEV** é devolução
  — inclusive as de **conserto** (assistência/OS).
- **Faturamento = número oficial da FAT PLUS.** Todo valor de faturamento bate com a consulta
  *Faturamento Analítico Plus* (visão `VW_AZ_FATURAMENTO_ANALITICO_NOVO`, origem FAT). A conferência é
  nota a nota. Única diferença conhecida: a NF 000278810 (R$ 5.249,73), que a visão conta estando
  excluída — nesse ponto o painel está certo.
- **Bonificação não é faturamento.** Fica fora de todos os totais.
- **Leitura da AMVOX = faturamento líquido:** bruto − devoluções (e descontos incondicionais) do mesmo
  mês. A visão já vem líquida do desconto incondicional.
- **Card "Notas emitidas" da TV mostra as duas leituras (03/11/2026):** **Faturamento bruto** = conta 3110101
  (régua da FAT PLUS: com IPI, já líquido do desconto incondicional) e **Faturamento líquido** = 3110101 − 3110102,
  com as devoluções e o % sobre o bruto ao lado. A devolução do líquido segue a **contabilidade**: entra no mês da
  **digitação** da nota de entrada (não da emissão do cliente) e pelo **valor contábil** — itens com TES que gera
  duplicata (mercadoria + IPI − desconto), sem o ICMS-ST das devoluções 1410/2410 e sem retorno de remessa.
  Conferido contra o razão 3110102 mês a mês em 2026 (out/26: 16.606.725,94 − 2.127.487,05 = **14.479.238,89**);
  mar/26 (−641,52) e abr/26 (−23.209,64) são diferenças antigas razão × FAT PLUS, em aberto.
- **Quadro Devoluções da TV = critério contábil (03/11/2026):** mesmo universo, mês e valor do líquido acima
  (conta 3110102) — quantidade, R$, % do faturado, causas e quem mais devolve. Inclui as devoluções com motivo
  *conserto* (assistência/OS) que a contabilidade lança como devolução de venda (out/26: 94 notas, R$ 95,4 mil,
  4,5% do valor).
- 🔴 **PREMISSA DURA (Silvio 03/11/2026): todo número de faturamento e devolução do painel FECHA com o critério
  contábil** (3110101 e 3110102) — não pode ser desobedecida. Vale para a TV, a tela *Devoluções* (universo padrão
  "devolução de venda — contábil", competência pela **digitação**, colunas Digitação/Emissão e Valor contábil/Valor
  da NF; "todas as entradas tipo D" acrescenta os retornos pelo valor da nota) e a tela *Top clientes*
  (Devolvido e Líquido por cliente). Out/26 nas três: 16.606.725,94 − 2.127.487,05 = 14.479.238,89.
- **Valor sempre acompanhado da participação (%).** Todo quadro-resumo mostra o R$ e quanto ele
  representa do total da dimensão inteira (não só dos itens visíveis).
- **Divergência sem explicação vira pendência.** Nada é ajustado ou arredondado para "fechar".
- **Período dos dados:** desde **01/01/2025**, até o momento da última atualização.
- **Competência da tela inicial = o mês do seletor (03/11/2026).** Todos os quadros por mês (notas, top clientes,
  devoluções) usam o mês que aparece no seletor. No começo do mês, enquanto não houver nenhuma nota de **faturamento**
  (remessa, retorno e bonificação não contam), o seletor abre no **último mês com faturamento** e um aviso amarelo
  logo abaixo diz "<mês atual>: ainda sem notas de faturamento". Na primeira venda do mês, a tela passa sozinha ao
  mês corrente (na recarga de hora em hora) e o aviso some.

## 3. O que é uma nota emitida (faturamento)

Entra no painel a nota de saída que é **venda** — a régua é a mesma da FAT PLUS:

1. Nota de saída normal — ficam fora as notas de **devolução de compra** ao fornecedor e as de
   **beneficiamento** (tipos D e B).
2. Ao menos um item cuja operação (TES) **gera duplicata**, e que **não** seja venda de ativo
   imobilizado (CFOP 5551/6551 — sucata, equipamentos).
3. **Valor da nota** = soma desses itens, com IPI. Itens de bonificação na mesma nota não entram.

Remessas, bonificações, demonstrações e outras saídas sem cobrança ficam fora.

## 4. Nota cancelada

Uma nota está **cancelada** quando o livro fiscal (SF3) registra o cancelamento **e não resta nenhum
registro vivo** dela. Nota com registro vivo e título pago é venda válida, mesmo que tenha passado
por um cancelamento parcial no livro. Nota excluída do Protheus depois de uma atualização sai do
painel na atualização seguinte.

## 5. Data de entrega

A data de entrega de uma nota é a **primeira** disponível nesta ordem:

| Ordem | Fonte | Observação |
|---|---|---|
| 1º | **Financeiro** — data de entrega do título (`E1_DTSAIDA`) | É a referência oficial |
| 2º | **GFE** — entrega registrada pela logística (`GWU_DTENT`) | Quando o Financeiro está vazio |
| 3º | **Título quitado** — data da 1ª baixa | Se o cliente pagou tudo, recebeu a mercadoria |

A data de entrega da nota fiscal (`F2_DTENTR`) **não é usada**: diverge das outras fontes em quase
todas as notas. Exceção a esta ordem: **NF-mãe de venda à ordem** (seção 8).

## 6. Situação (status) da nota

| Status | Quando |
|---|---|
| **Entregue** | Tem data de entrega |
| **Em trânsito** | Não tem data de entrega — é o mesmo que "sem entrega" |
| **Devolvida total / parcial** | Foi entregue e teve devolução (total ou parte do valor) |
| **Cancelada** | Seção 4 |

**Coerência garantida:** a mesma nota diz a mesma coisa em todas as telas. Toda nota "em trânsito"
em *Notas emitidas* está na fila de *Sem data de entrega*, e vice-versa. A atualização automática
confere isso nota a nota e **não grava** se encontrar uma única divergência. Nota devolvida sem
data de entrega continua "em trânsito"; a devolução aparece na coluna *Devolução em aberto*.

## 7. Fila de notas sem data de entrega

- **O que entra:** toda nota não cancelada sem data de entrega, **desde jan/2025, sem corte de
  dias** — mostra a realidade, e a fila diminui à medida que as áreas resolvem.
- **Faixas por dias desde a emissão** (9 faixas, Silvio 01/10/2026 — o antigo "acima de 15 dias" foi
  aberto): 0–2 (normal) · 3–7 (acompanhar) · 8–15 (cobrar transportadora) · 16–30 · 31–45 · 46–60 (risco)
  · 61–90 · 91–180 (risco alto) · acima de 180 (crítico). Mesma régua na carga, na tela, no Excel e na TV.
  **Desde 06/11/2026 a contagem é em DIAS ÚTEIS** (Silvio: "a roteirização não é feita aos finais de semana"):
  dias úteis DEPOIS da emissão até hoje (emitida ontem = 1), sem sábado, domingo e feriados nacionais e de
  Camaçari — calendário único `.claude/scripts/dias_uteis.py`, aplicado no ETL (`dias_uteis_desde`). Coluna "Dias úteis" ("N d.u.").
- **Valor principal:** saldo em aberto dos títulos, em R$, com a participação de cada faixa.
- **Devolução em aberto:** para cada nota, o valor devolvido pelo cliente cujo crédito (NCC) o
  Financeiro ainda não compensou, com a marca *total*, *parcial* ou *compensada*. Mostra que a nota
  não tem entrega porque voltou, e que só falta o Financeiro compensar o saldo.
- **Marcas na fila:** notas de *venda à ordem*, *sinistro* e *funcionário* aparecem na fila com
  etiqueta — os grupos têm quadros próprios, mas a pendência nunca é omitida.
- A TV mostra a fila inteira e o recado das notas com mais de 7 dias.

### 7.1 Plano de ação (Justificativa + Observações + Anexos)

- Na fila, a seção **Plano de ação** tem três campos por nota (Silvio 01/10/2026):
  - **Justificativa** — **só a lista suspensa padronizada** (Silvio 27/11/2026, migração 028): **AG.EXPEDIÇÃO ·
    AG.CANCELAMENTO · AG.TRATATIVA COMERCIAL · AG.TRATATIVA FINANCEIRA · EM ROTA DE ENTREGA · ENTREGA REALIZADA ·
    FATURAMENTO TRANSPORTADOR · NFS NÃO ENVIADA PARA LOGÍSTICA** + **AG.ROMANEIO** (incluída pelo Silvio em 04/12/2026). Não há mais texto livre no campo (o detalhe vai em
    Observações). Na padronização, as 200 justificativas existentes foram convertidas pelo de-para aprovado (ex.: agendamento
    confirmado → AG.EXPEDIÇÃO; aguardando devolução/devolvida/tratativa → AG.TRATATIVA COMERCIAL; sinistro/avaria → FATURAMENTO
    TRANSPORTADOR; "outros" pelo texto do complemento) e o **texto cortado (motivo antigo + complemento) ficou no histórico**
    imutável da nota, com o usuário "padronização da lista (Silvio 27/11/2026)". Até 26/11/2026 valia a lista anterior de 13
    motivos com complemento (versões 1.6 a 1.53).
    - **Cadastro da lista** — botão **⚙ Justificativas** no topo da tela, visível só para a **coordenadora e o gerente de
      Logística** (parâmetro `JUST_CADASTRADORES`) e o papel ADM: cadastrar, desativar e reativar. Nada é apagado — a
      justificativa desativada continua aparecendo na nota que já a tinha ("(desativada)") e no histórico. Trava no banco
      (funções `dash_just_cadastrar` / `dash_just_ativar`; a tabela não aceita escrita direta), registro em
      `dash_justificativa_opcao_log`.
    - **NFS NÃO ENVIADA PARA LOGÍSTICA × protocolo on-line** — toda nota com essa justificativa é conferida no protocolo de
      liberação para expedição (seção 15-A) pela rotina da fila, a cada 15 min, e a tela mostra o resultado embaixo da
      justificativa: **⚠ consta no PROT-AAAA-NNN** (com aceite de quem e quando — a Logística recebeu: rever a classificação) ·
      **consta em protocolo enviado só ao Fiscal** (antes de 04/11/2026, quando a Logística ainda não recebia) · **✓ não consta
      em protocolo**. Reclassificar = nova conferência. No primeiro caso, comunicado THOR ao time de Logística ("a NF X foi
      classificada como NÃO ENVIADA À LOG, mas consta no protocolo on-line Y, cujo aceite foi dado por … em …; favor rever a
      classificação") — liga pelo parâmetro `JUST_NAO_ENVIADA_COMUNICA`. O Excel leva a coluna CONFERÊNCIA NO PROTOCOLO.
      **Desde 03/12/2026** a conferência olha **todos** os protocolos da nota (prevalece o que tem aceite) e a fila **reconfere a cada
      rodada** as notas ainda sem aceite — a nota que entra num protocolo depois da classificação passa a "consta no PROT-…".
      **Regra dos 4 dias (Silvio 04/12/2026):** o comunicado "rever a classificação" só sai se a nota tem **aceite** da LOG e se
      passaram **4 dias corridos ou mais** entre a classificação e o aceite (`JUST_NAO_ENVIADA_DIAS_ACEITE`, padrão 4). Com a troca
      automática ligada (acima), ele só sobra para a classificação feita ao menos 4 dias depois do aceite.
    - 🔴 **AG.ROMANEIO × AG.EXPEDIÇÃO** (definições do Silvio, 04/12/2026 — valem para toda regra e alerta da fila):
      **AG.ROMANEIO** = nota emitida e romaneio/programação de expedição **ainda não providenciado** · **AG.EXPEDIÇÃO** = **já existe
      romaneio**. **Romaneio feito prova que a Logística tem a nota.** Na estreia, as 25 notas em AG.EXPEDIÇÃO sem romaneio
      (R$ 2.555.268,58) foram trocadas uma única vez para AG.ROMANEIO, com o rastro "AUTOMÁTICO — sem romaneio (definição de 04/12)"
      (não é regra permanente).
    - **Trocas automáticas da justificativa** (todas com antes × depois no histórico imutável e "quem" = *AUTOMÁTICO …*):
      - **NFS NÃO ENVIADA PARA LOGÍSTICA → AG.ROMANEIO ou AG.EXPEDIÇÃO** (04/12/2026, parâmetro `JUST_NAO_ENVIADA_AUTO_ROMANEIO` = SIM):
        nota com essa justificativa que está em protocolo **enviado à LOG com aceite posterior à classificação** muda sozinha na
        rodada da fila (15 min) — com romaneio → AG.EXPEDIÇÃO; sem romaneio → AG.ROMANEIO. Classificação feita **depois** do aceite
        não troca (é decisão consciente da LOG); protocolo enviado só ao Fiscal não troca.
      - **Sem justificativa + previsão de entrega frustrada → AG.EXPEDIÇÃO** (04/12/2026, migrações 033/034, parâmetro
        `JUST_AUTO_AG_EXPEDICAO` = SIM): a previsão do romaneio já passou (régua da seção 7.1, "previsão superada") e a nota não
        tem justificativa — o romaneio prova que a LOG tem a nota, então não se exige aceite. Emissão a partir de 01/07/2026.
        Roda no banco depois de cada carga do ETL (função `dash_just_expedicao_auto`). Estreia: 9 notas, R$ 200.468,89.
      - **AG.ROMANEIO que ganhou romaneio → AG.EXPEDIÇÃO** (migração 034, mesma função e mesmo parâmetro).
      - **Ocorrência do TOTVS "ROTA ITINERANTE" → EM ROTA DE ENTREGA** (11/12/2026, migração 037, parâmetro
        `JUST_AUTO_EM_ROTA_TOTVS` = SIM): nota sem entrega, emitida a partir de 01/07/2026, com essa ocorrência registrada pela
        Logística no TOTVS e justificativa vazia, AG.ROMANEIO ou AG.EXPEDIÇÃO. As demais justificativas não mudam (são decisão
        consciente da LOG). Vale **uma vez por nota**: se a LOG alterar depois, a troca não se repete. Roda depois de cada carga,
        antes da troca por previsão frustrada.
    - **Ocorrência do TOTVS** (11/12/2026, pedido da Logística, migração 036): a fila mostra a ocorrência de atraso ou devolução que a
      LOG registra no TOTVS (tela "Registrar Atraso"): cliente mudou endereço · rota itinerante · questões financeiras · carga foi
      retida · outros, com a observação. Coluna e filtro próprios na Fila e duas colunas no Excel; no Aging e no Aging LOG aparece abaixo do
      motivo, aberta pelo "+". O TOTVS não informa data nem usuário do registro.
    - **Justificativa desatualizada → ENTREGA REALIZADA automática** (Silvio 27/11/2026, migração 030): se a nota já tem
      **data de entrega no TOTVS** e o dash a mostra **ENTREGUE** (origem Financeiro, GFE, título quitado ou remessa), qualquer
      justificativa diferente de ENTREGA REALIZADA — inclusive a nota ainda sem justificativa — passa sozinha para
      **ENTREGA REALIZADA**. Rastro no histórico imutável: antes × depois, e no "quem" o texto *automático — entrega registrada
      no TOTVS em dd/mm/aaaa (origem X)*. Roda depois de cada carga do ETL (função `dash_just_entrega_auto`, só service_role;
      falha não desfaz a carga). Nota devolvida ou cancelada não entra. Na estreia (27/11/2026) foram 133 notas: 56 AG.EXPEDIÇÃO,
      22 EM ROTA, 11 NFS NÃO ENVIADA, 6 AG.TRATATIVA FINANCEIRA, 4 AG.TRATATIVA COMERCIAL, 4 FATURAMENTO TRANSPORTADOR e 30 sem
      justificativa.
    - **Alerta diário THOR — NFS NÃO ENVIADA PARA LOGÍSTICA** (Silvio 27/11/2026): nota pendente de entrega (sem data de
      entrega, não cancelada) com essa justificativa e que **não consta** em protocolo enviado à LOG vai num alerta ao
      **Afonso**, com cópia ao Comercial e à Logística, com duas saídas: **(a) refaturar** (com chamado) ou **(b) chamado para
      cancelar a venda** e liberar o estoque (`.claude/scripts/alerta_nf_nao_enviada_log.py`; sem nota, não envia).
      **Desde 04/12/2026 (parâmetro `THOR_NFS_NAO_ENVIADA_FISCAL` = SIM) é um comunicado ÚNICO ao Fiscal** — Para Mayara (Faturamento/
      Fiscal), Cc Tailana e Alexandro — pedindo o envio da nota à Logística: nota classificada há **2 dias úteis ou mais**, **sem aceite
      da LOG e sem romaneio**. Sai **só quando há nota nova** (as já cobradas ficam registradas) e, às quartas, com a lista inteira; com
      ele ligado, a regra NFS NÃO ENVIADA do THOR de quarta não sai mais (sem cobrança dupla). Brecha fechada em 03/12/2026: o alerta
      **confere cada nota ao vivo no protocolo** antes de montar o e-mail — com aceite da LOG = fora; em protocolo sem aceite = fica, com
      a indicação "no protocolo X de dd/mm, sem aceite"; **falha na conferência = não envia**.
    - **THOR semanal por justificativa** (Silvio 01/12/2026 — quarta-feira 09h45, dia útil; `.claude/scripts/alerta_justificativas_semanal.py`,
      parâmetro `THOR_JUST_SEMANAL_ATIVO`): notas da fila (sem data de entrega, não canceladas) agrupadas pela justificativa, um
      comunicado por regra, uma vez por semana enquanto houver nota:
      **NFS NÃO ENVIADA PARA LOGÍSTICA** → Mayara (Faturamento/Fiscal) cobrando o reenvio; sai quando a nota passa a constar em
      protocolo com aceite do time LOG · **FATURAMENTO TRANSPORTADOR com boleto/cobrança nas Observações** → Contas a Receber
      (Cc gerente Financeiro: boletos ativos e não vencidos? vencido → avisar a LOG e reenviar, com protesto se for a política) e,
      em paralelo, Clenio (Cc Lucas): o que falta para preencher a data de entrega? · **FATURAMENTO TRANSPORTADOR sem boleto** →
      responsável do plano (sem ele, Clenio), Cc Clenio e Lucas: preencher a data de entrega (cobrança no fluxo normal do
      Financeiro) · **AG.EXPEDIÇÃO há mais de 30 dias no status** (pelo histórico) → Clenio, Cc Lucas · **AG.CANCELAMENTO** com nº
      de chamado nas Observações → Fiscal, Cc Ingrid, analistas da LOG e Afonso; sem chamado → Ingrid (Cc Clenio e Lucas): qual
      chamado foi aberto? · **AG.TRATATIVA COMERCIAL** → Afonso e time Comercial, Cc Eron · **AG.TRATATIVA FINANCEIRA** → Contas a
      Receber, Cc gerente Financeiro (não reconhecendo, falar com a coordenação de Logística) · **EM ROTA DE ENTREGA** → nada ·
      **ENTREGA REALIZADA sem data de entrega** → Ingrid e Clenio, Cc Lucas. Gerente e diretor da área em cópia (LOG = Clenio/Lucas;
      Comercial = Afonso/Eron). Destinatário **sem acesso ao Dash** → o comunicado leva o **Excel** das notas (sem dar acesso).
      **Revisão de 04/12/2026 (no ar desde então; 1º envio quarta 09/12/2026):** a cobrança passa a olhar os **dias úteis no status**
      (coluna "No status desde", abaixo — a mesma régua da tela) e só cobra a nota acima do limite: **FATURAMENTO TRANSPORTADOR > 3** ·
      **AG.CANCELAMENTO > 7** · **AG.TRATATIVA COMERCIAL e FINANCEIRA > 10** (um comunicado só, ao Contas a Receber) · **EM ROTA DE
      ENTREGA > 35** (novo → Ingrid). AG.EXPEDIÇÃO > 30 dias e ENTREGA REALIZADA sem data seguem. Quem é cobrado em FATURAMENTO
      TRANSPORTADOR (com/sem boleto) e em AG.CANCELAMENTO (com/sem chamado) continua pela regra acima. **Cópia enxuta** = só gerentes
      e diretores (Clenio e Lucas · Eron · gerente Financeiro, que leva o Contas a Receber em cópia). A regra NFS NÃO ENVIADA saiu da
      quarta (vai no comunicado único ao Fiscal). **FATURAMENTO TRANSPORTADOR COM BOLETO está PAUSADO** pelo Silvio (nem o Contas a
      Receber nem o Clenio recebem essa parte) — só volta com ordem dele. O "prazo sugerido" do texto é só recomendação de prioridade.
  - **Responsável** — nome da pessoa que a Logística indica para realizar a ação (texto livre; a tela sugere
    os nomes já usados).
    **Padrão: Ingride Soares**, responsável geral da Logística (Silvio 05/10/2026): toda nota sem responsável informado é dela —
    a tela mostra o nome com a marca *padrão*; delegar = trocar o nome. No banco (migração 009) o campo nasce com o padrão e, se for
    gravado vazio, volta para o padrão. O Excel leva RESPONSÁVEL e RESPONSÁVEL DEFINIDO? (informado × padrão).
  - **Prazo** — data até a qual o responsável deve realizar a ação. A tela marca *vencido há N dias*, *vence
- **Protocolo** (Silvio 30/11/2026, migração 031) — coluna logo depois de *Status roteirização*: número e data do **protocolo de liberação para expedição** mais recente da nota (seção 15-A) e o **status** dele: *Aceito pela LOG* (quem e quando) · *Aguardando aceite da LOG* · *Aceite parcial — reimpressão pendente* · *Reimpressão enviada — aguardando LOG* · *Enviado só ao Fiscal (antes de 04/11)*. Nota sem protocolo: *Sem protocolo* (NF-mãe de venda à ordem: *expede pela remessa*); para Controladoria e Faturamento, a situação do quadro de aptas (apta, retida com o motivo, segurada, venda com bonificação pendente/reprovada) — a Logística não vê essa parte, como na aba Protocolos. Lida uma vez por carga da tela, só para as notas da fila (função `prot_status_nf`). Excel: PROTOCOLO e STATUS DO PROTOCOLO.
  - **THOR semanal** (segunda, 09h15; terça se a segunda não for dia útil): notas da fila com protocolo **aceito pela LOG há mais de 20 dias** e **sem roteirização** (nenhum romaneio) → Clenio (gerente de Logística), Cc Lucas (diretor de operações), pedindo verificar se faz sentido. Liga pelo parâmetro `THOR_PROT_SEM_ROT_ATIVO`.
    **Desde 04/12/2026** o mesmo comunicado traz também a nota **do Nordeste com mais de 14 dias úteis da emissão**, aceita e sem
    romaneio (coluna CRITÉRIO; `THOR_PROT_SEM_ROT_NE`), e uma 2ª seção **"romaneio sem aceite da LOG"** — nota com romaneio que está
    fora de protocolo ou em protocolo enviado à LOG sem aceite (o legado só-Fiscal, antes de 04/11, fica fora; `THOR_PROT_ROM_SEM_ACEITE`).
    **Desde 07/12/2026** vai **Para Ingrid**, Cc Emilly, Clenio e Lucas (pedido do Lucas). Nota com justificativa **AG.CANCELAMENTO**:
    **sem nº de chamado** nas Observações (atuais ou do histórico) → fica neste comunicado, cobrando a LOG pelo chamado; **com chamado**
    → sai daqui e vai num 2º e-mail ao **Fiscal** (fiscal@ e fiscal4@), **sem cópia fora do Fiscal**, pedindo atender o chamado
    (`THOR_PROT_SEM_ROT_FISCAL` = SIM; 1º envio 14/12/2026). A nota com chamado também pode ser cobrada na quarta (AG.CANCELAMENTO
    > 7 dias úteis no status) — mantido pelo Silvio: resolvida na segunda, não aparece na quarta.
- **No status desde** (Silvio 04/12/2026, migração 035) — data em que a nota entrou na justificativa atual e quantos **dias úteis**
  está nela: "dd/mm · X d.ú.", com ⚠ quando passa da régua da cobrança de quarta (FATURAMENTO TRANSPORTADOR 3 · AG.CANCELAMENTO 7 ·
  tratativas 10 · EM ROTA 35). Reinicia só quando a justificativa muda (a padronização de 27/11/2026 não reiniciou; AGENDAMENTO =
  AG.EXPEDIÇÃO). Filtro "No status há" e 3 colunas no Excel. Calculado no banco (view `dash_justificativa_status`, função
  `dash_dias_uteis`, calendário das rotinas) — é a **mesma régua** que o THOR de quarta usa.
- **Status roteirização** (pedido da Logística, Silvio 14/10/2026) — **primeira coluna do plano de ação**. Vem da
  carga automática (não é digitado): o **romaneio do GFE** atrelado à nota — documento de carga `GW1010` (tipo NFS,
  `GW1_NRROM`) → romaneio `GWN010` — e a previsão de entrega `GWU_DTPENT`. Três textos:
  **Roteirizado com previsão de entrega dd/mm/aaaa** · **Roteirizado SEM previsão de entrega** (há romaneio, previsão em
  branco) · **Não roteirizado** (nenhum romaneio). Qualquer romaneio conta, mesmo ainda *Digitado* (sem saída). Ao passar
  o mouse: número do romaneio, situação (Digitado/Emitido/Liberado/Encerrado) e data/hora de saída. **NF-mãe de venda à
  ordem** não embarca: mostra o romaneio da **remessa** (a mais recente ainda não entregue). A coluna ordena pela
  previsão. O Excel leva **STATUS ROTEIRIZAÇÃO** (texto completo), **ALERTA ROTEIRIZAÇÃO**, **MOTIVO DO ALERTA** e
  **ROMANEIO**. Mesma leitura do SFA (NF 000280444: romaneio 00088932, saída 13/10 14:28, previsão 14/10). Migração 011.
  - **Na tela, texto abreviado** (Silvio 14/10/2026): *Roteirizado c/ Prev. Entrg. dd/mm/aaaa* · *Roteirizado S/ Prev.
    Entrg. ??/??/??* · *Não roteirizado*.
  - **Cor = alerta** (Silvio 14/10/2026): **verde = OK** · **laranja = atenção** · **vermelho = anomalia**. *"Pior que ter
    uma entrega demorada é não ter qualquer previsão de entrega, ou ter uma previsão já frustrada."*
    - **⚠ Anomalia grave** — nota **sem romaneio emitida há mais de 9 dias úteis** (dias úteis = sem sábado, domingo e
      feriado nacional ou de Camaçari, o mesmo calendário das rotinas): fundo vermelho cheio, símbolo ⚠ e moldura dupla.
      **Por que 9** (medição de 14/10/2026): da emissão à criação do romaneio no GFE, nas 1.226 notas de jul–set/2026, a
      mediana é 4 dias úteis e 9 de cada 10 notas têm romaneio em até 9 dias úteis. A Logística só monta o romaneio depois
      da cotação de frete aprovada, perto do carregamento — antes desse prazo a nota não é cobrada. O prazo era 7 e é
      revisto com a mesma medição. A tela e o informe trazem essa explicação em nota de rodapé.
    - **Anomalia (vermelho)** — **previsão superada** (a data já passou) ou **roteirizado sem previsão**. Previsão
      anterior à emissão é erro de digitação no GFE e vale como *sem previsão*.
    - **Atenção (laranja)** — **previsão longa**: mais de 45 dias depois da emissão (na fila de 14/10 a mediana era 30
      dias e 90% ficavam até 38).
    - **OK (verde)** — previsão dentro da régua. **Sem cor** (contorno tracejado) — sem romaneio até 9 dias úteis.
    - O motivo aparece ao passar o mouse.
- **Status da linha** (Silvio 02/10/2026) — cada nota da fila mostra o status do plano em função do prazo: **Vencido há N d** · **Vence hoje** · **Vence em N d** (até 7 dias) · **No prazo** (mais de 7 dias) · **Sem prazo** (há plano, falta a data) · **Sem plano** (nada informado). A coluna ordena do mais urgente para o menos urgente e muda na hora em que o prazo é gravado. Acima da grade, 6 cards de status (card = filtro). O Excel leva **STATUS DO PLANO** (todas as linhas) e **DIAS P/ O PRAZO** (negativo = vencido).
    hoje*, *vence em N dias* ou *em N dias*.
  - **Observações** — texto livre: o que está sendo feito, com quem, próximo passo. Pode ser registrada
    antes de escolher o motivo.
  - **Anexos** — evidências em arquivo (PDF, imagem, Excel, Word, texto, e-mail), até **10 MB** cada,
    guardados numa pasta privada (só usuário logado abre; o link de abertura vale 5 minutos).
    **Remover** um anexo só o tira da fila: o arquivo continua guardado e a remoção fica registrada.
    Ninguém apaga nem substitui um arquivo.
- **Quem informou e quando** é gravado pelo próprio banco, a partir do usuário logado — a tela não
  consegue registrar em nome de outra pessoa. Toda inclusão, troca, exclusão e anexo fica no **histórico**
  (seção 7.2).
- Filtro por motivo, *sem justificativa*, *com justificativa*, *com anexo*, *prazo vencido* e *sem responsável*. O Excel da fila leva a
  justificativa, o complemento, o responsável, o prazo e a situação do prazo, as observações, a quantidade e o nome dos anexos, quem informou e quando.
- O plano de ação é **escrito pelas pessoas, não pela carga automática**: a atualização de hora em hora
  nunca o apaga. Quando a nota ganha data de entrega, ela sai da fila e o plano fica guardado.
  Nada disso volta para o Protheus. Motivo novo entra na lista sem publicar tela.
- **Datas no Excel** de todas as telas saem como data de verdade no padrão brasileiro (dd/mm/aaaa).

### 7.2 Histórico do plano de ação (log de alteração)

- Toda **inclusão, alteração e exclusão** do plano de ação gera uma linha no histórico com **antes e
  depois** (motivo, complemento, responsável, prazo e observações); cada anexo incluído ou removido também (nome do arquivo), **quem** (e-mail do usuário logado, gravado pelo banco) e **quando**
  (hora do servidor).
- **Salvar sem mudar nada não gera registro** e não troca o "quem/quando" da justificativa vigente.
- O histórico é **imutável**: ninguém altera nem apaga uma linha — nem pela tela, nem pelo acesso
  administrativo do banco. Só se acrescenta.
- Na fila, o botão **histórico** de cada nota abre a linha do tempo dela (mais recente primeiro). O botão
  **Exportar histórico** gera o Excel com todas as mudanças de todas as notas (quando, ação, quem, NF,
  cliente, justificativa e complemento de antes e de depois).

### 7.3 Área Dash da tela

- Os gráficos saíram da fila (Silvio 01/10/2026): a tela tem duas abas — **Fila de ação** (a tabela com
  o plano de ação e os quadros de sinistro/funcionários e venda à ordem) e **Dash** (as 9 faixas com
  quantidade e saldo, *saldo por faixa (aging)*, *plano de ação · justificativa*, *plano de ação · prazo* (vencido, vence hoje, até 7 dias, no prazo, sem prazo), *top clientes* e
  *por transportadora*).
- **Aging em dois quadros** (10/12/2026): **Vencidos** em cima e **A vencer** embaixo, no mesmo padrão (motivo × faixa). As faixas do
  *a vencer* contam os dias **até** o vencimento (0–30 · 31–60 · 61–90 · acima de 90). O % é sobre o total de cada quadro; a soma dos
  dois é o saldo da fila. No Excel, a faixa leva o nome do quadro ("Vencidos · …" / "A vencer · …").
- **Aging LOG** (aba nova, 10/12/2026): o mesmo quadro, contado pela **data de emissão da nota**, em **dias úteis**. Faixas: até 7 · até
  15 · até 30 · até 60 · até 90 · acima de 90. O Aging por vencimento continua.
- **Filtrar motivos** (10/12/2026), no Aging e no Aging LOG: marca um ou vários motivos; vazio = todos. Vale para o quadro, a lista do
  clique e o Excel, que registra no subtítulo os motivos escolhidos.
- **Aging — lista da seleção** (04/12/2026): ao escolher uma faixa, a lista traz as colunas do plano de ação da Fila (dias úteis,
  status roteirização, protocolo e status, justificativa com a conferência no protocolo e o histórico) — só leitura; editar continua
  na Fila. O Excel do Aging (base inteira e seleção) leva DIAS ÚTEIS, STATUS ROTEIRIZAÇÃO, PROTOCOLO, STATUS DO PROTOCOLO, STATUS
  DO PLANO, CONFERÊNCIA NO PROTOCOLO e CLASSIFICADO POR.
- Os filtros do topo valem para as duas abas. Clicar numa barra do Dash filtra a fila (filtro cruzado);
  o Dash mostra quantas notas e quanto saldo ficaram na fila com os filtros do momento.
- **Cards de resumo acima da grade** (Silvio 01/10/2026): na Fila de ação, as 9 faixas aparecem em cards logo acima
  da grade, no mesmo padrão do quadro de Sinistro e funcionários; o Dash repete os cards como visão geral.
- **Card é sempre filtro** (regra Silvio 01/10/2026, vale para todo card de resumo): clicou no card, a grade abaixo mostra
  exatamente as notas que formam aquele número; clicou de novo (ou no card de total), o filtro sai. O card ativo fica
  destacado. Faixas: filtra a fila (e o Dash). Sinistro e funcionários: total · sinistro · funcionários · entrega pendente com
  saldo. Venda à ordem: total · com remessa · com entrega · com remessa sem entrega.
- **A regra vale para todas as telas do dash** (Silvio 01/10/2026, v1.12): Notas emitidas (total · vivas · valor · canceladas),
  Devoluções (cards de total e o de origem da devolução), Top clientes (top 10 · maior cliente · top 3), Região × linha
  (linha e região dominantes viram seleção cruzada; os cards de total limpam) e Auditoria (o card de ocorrências limpa o
  filtro de teste). Card que já é o total da tela não filtra — limpa.
- **Previsão de entrega no Dash** (Silvio 14/10/2026), logo abaixo dos cards de faixa:
  - **Resumo em destaque**: quantas notas da fila (e quanto saldo) estão **sem previsão ou com previsão superada** — o
    problema real da fila —, e quantas delas são anomalia grave.
  - **6 cards** (card = filtro da fila): ⚠ sem romaneio > 9 dias úteis · previsão superada · roteirizado sem previsão ·
    previsão longa · previsão em dia · sem romaneio até 9 dias úteis. Cada um com notas, % das notas, saldo e % do saldo.
  - **Previsto × realizado — entregas por mês** (últimos 6 meses, pelo mês da entrega): barra com a composição do mês —
    no prazo (entregue até a previsão) · atraso 1–3 · 4–10 · mais de 10 dias · entregue sem previsão · previsão inválida —,
    com total de entregas, **% no prazo** (sobre as entregas que tinham previsão), atraso médio das atrasadas e % sem
    previsão. **Só entra data de entrega real** (Financeiro, GFE ou remessa): a nota quitada sem data de entrega fica fora,
    porque a data é a do pagamento (chegava a 400 dias de "atraso"). Previsão anterior à emissão (erro do GFE, ex.: 1973)
    fica fora do % e do atraso. Segue os filtros de UF, transportadora, cliente e NF.
  - **Previsto × realizado por transportadora**: entregas dos últimos 90 dias (no prazo, atrasadas, atraso médio, sem
    previsão) lado a lado com a fila de hoje (previsão superada, roteirizado sem previsão, ⚠ sem romaneio > 9 dias
    úteis). As 15 com mais notas problemáticas; clique no nome filtra a fila.
- **Painel de pendências do plano de ação no Dash** (Silvio 02 e 05/10/2026): cards de status; quadro **Pendências por responsável** (notas, saldo e % do saldo, quantidade por status, maior atraso, próximo prazo — clique no nome filtra o responsável; num número, responsável + status); gráficos **Status do plano por faixa de dias** e **por responsável** (barras empilhadas por status; "sem responsável" em linha de resumo), **Agenda de prazos** (vencidos + cada dia dos próximos 14) e **Atividade no plano de ação** (notas com plano incluído/alterado/anexado por dia, últimos 30 dias, a partir do histórico imutável). Cores = estado do prazo (vermelho vencido · laranja hoje · amarelo até 7 dias · verde no prazo · cinza sem prazo · cinza-claro sem plano), sempre com legenda e rótulo.

### 7.4 Alertas THOR da fila — regras gerais (04 a 08/12/2026)

- **Catálogo e auditoria:** todo alerta (novo ou mudado) entra no catálogo de alertas antes de ir ao ar e passa por uma auditoria
  que aponta duplicidade (mesma nota à mesma pessoa em alertas diferentes), sobreposição, conflito com troca automática, falta de
  corte e volume acima de 5 e-mails por pessoa por semana. A auditoria roda sozinha toda sexta, 10h, e só reporta. Preferência:
  **fundir** no e-mail que já vai às mesmas pessoas em vez de criar outro.
- **Corte padrão:** só notas **emitidas a partir de 01/07/2026**, salvo ordem escrita do Silvio para um alerta. O informe semanal
  de uso do Dash usa o mesmo corte e mostra o legado (antes de 01/07) numa linha à parte.
- 🔴 **Responsável no PARA (regra dura, Silvio 08/12/2026, a pedido do Lucas e da Emilly):** nota com **responsável** no plano de
  ação → o comunicado vai **Para o responsável**; quem seria o Para padrão passa para a cópia e as cópias se mantêm (ninguém sai).
  Nota sem responsável mantém o Para padrão. Vale para o THOR de quarta, o de segunda e o comunicado único ao Fiscal.
- **Padrão da Logística (07/12/2026, pedido do Lucas):** comunicado que iria só ao Clenio e ao Lucas vai **Para Ingrid**, Cc Emilly,
  Clenio e Lucas. Onde já iam mais pessoas, nada muda (o SEGURAR EXPEDIÇÃO segue para o time LOG com cópia do Fiscal).
- **Cobrança ao Fiscal** para enviar/atender nota à LOG não copia ninguém fora do Fiscal (07/12/2026).
- Título vencido em nota não entregue **não** gera alerta: sem data de entrega o vencimento é só prévia (Silvio 04/12/2026).

## 8. Venda à ordem

**A operação.** A **NF-mãe** (CFOP 5118/6118, ou 5119/6119 para mercadoria de terceiros) gera o
financeiro e serve para cobrar. A mercadoria sai depois, em **notas de remessa** (CFOP 5923/6923).
A soma das remessas deve igualar o valor da NF-mãe, e a entrega é controlada pelas remessas.

**Qual remessa é de qual mãe.** O Protheus não liga as duas notas num campo padrão. O vínculo é lido,
nesta ordem: (1) campo de referência da nota de remessa (`F2_XDOCREF`); (2) texto da **nota** de
remessa ("REF A NF 222423"); (3) texto do **pedido**. O texto da nota vem antes do pedido porque um
pedido gera várias remessas e cita só uma das mães. Remessa que cita várias mães ("REF AS NF'S
254954 E 254946") tem o valor **rateado** entre elas, proporcional ao valor de cada mãe.

**Checagem complementar pelo pedido — só para notas a partir de 01/08/2026** (definição do Silvio,
23/09/2026). O pedido de venda ganhou campos próprios de rastreio da venda à ordem, que se somam ao
CFOP e ao cliente para confirmar o cenário:

| Pedido de | Campo (tela do pedido) | O que guarda |
|---|---|---|
| Remessa | Filial Ref · Série Ref · Doc Ref (`C5_XFILREF`, `C5_XSERREF`, `C5_XDOCREF`) | A NF-mãe da remessa ("Origem NF 000235741 Venda Ordem") |
| NF-mãe | Venda Ordem (`C5_XVENDAO`) | CNPJ de quem vai receber a mercadoria (o destinatário das remessas) |

Preenchimento medido em 23/09/2026: Doc Ref em 100% das remessas de ago–set/26; Venda Ordem em 8 de
10 NF-mães de ago/26. Antes de agosto a checagem não se aplica (campos novos). Uso: confirmar que a
NF-mãe citada no pedido da remessa é a mesma do vínculo lido pela nota, e que o destinatário da
remessa é o CNPJ informado no pedido da mãe. Quando nenhuma outra fonte achou a mãe, o Doc Ref do
pedido vira a 4ª fonte do vínculo. Os testes estão na Auditoria (seção 13.2).

**Base de comparação:** valor **total** da NF-mãe, **com IPI** — a remessa leva o valor cheio.
Tolerância de arredondamento: R$ 1 ou 0,5% do valor da mãe, o que for maior.

**Data de entrega da NF-mãe** (substitui a seção 5 para estas notas):

| Ordem | Regra |
|---|---|
| 1º | **Data da última remessa entregue**, quando as remessas cobrem o valor da mãe e **todas** têm data de entrega |
| 1º-B | **Remessas cobrem 100% da mãe, mas alguma ainda sem data no GFE** → vale a data da **última remessa**: a de entrega no GFE, ou a **emissão** dela quando não tem (fonte "Emissão da última remessa"). Não há mais nada a remeter, então a mãe não fica sem data de entrega — e passa na frente da data do Financeiro. Não conta como entrega comprovada no previsto × realizado |
| 2º | Na falta disso, a data da própria mãe: **Financeiro → GFE → título quitado**. Mãe paga está OK: o cliente não quita sem ter recebido |
| 3º | Sem nenhuma das duas: **pendente** (entra na fila) |

O disparo de boleto não é objeto do painel — o Financeiro tem controle próprio e automático.

**Quadro "Venda à ordem"** (tela *Sem data de entrega*): uma linha por NF-mãe com valor, Σ remessas,
a remeter, entregue, % entregue, **saldo a receber**, data de entrega da mãe (e de onde veio) e situação.
O filtro padrão *"Com pendência e saldo a receber"* mostra só a mãe com situação em aberto **e** saldo a
receber no título; *"Todas"* mostra o quadro inteiro. Mãe sem saldo não é pendência (seção 9.1):

| Situação | Significado |
|---|---|
| Concluída | Remessas cobrem 100% da mãe (com ou sem data no GFE — regra 1º-B); "Entregue" = Σ remessas |
| A remeter | Falta remessar parte do valor |
| Remessa sem entrega | Há remessa sem data de entrega no GFE **e** as remessas ainda não cobrem a mãe |
| Sem remessa | Nenhuma remessa encontrada para a mãe |
| Remessado a maior | Remessas acima do valor da mãe (ver Auditoria) |

Clicar na NF-mãe abre a cascata das remessas com a entrega de cada uma. Um segundo quadro lista as
**remessas sem mãe identificável** (texto não cita a NF, ou cita bonificação ou venda comum).

## 9. Sinistro e funcionários

- **Quem é:** venda a transportadora que causou **sinistro** (nome do cliente contém TRANSFARRAPOS ou
  PATRUS) e venda a **funcionário** (cliente do grupo de vendas 000001 — FUNCIONÁRIOS, no cadastro).
- **Regra:** o grupo é só **marcado**. A data de entrega é a real (seção 5): tem data, mostra; não
  tem, está pendente. *Segrega-se, mas não se omite a pendência.*
- **Onde aparece:** quadro próprio e destacado na tela *Sem data de entrega* (total, sinistro,
  funcionários, entrega pendente com saldo), e as pendentes também na fila com etiqueta. O filtro padrão
  do quadro é *"Com saldo a receber"*; *"Todas"* mostra também as notas já quitadas.

### 9.1 Só é pendência a entrega que tem saldo a receber

Definição do Silvio (24/09/2026): *o que se controla é a entrega que ainda tem saldo a receber.* Sem
saldo em aberto no título, a falta de data de entrega **não é pendência** — a nota aparece com a
etiqueta *sem saldo*, nunca como *pendente*. Vale para os quadros de sinistro, funcionários e venda à
ordem. A fila principal (seção 7) não muda: por construção ela não tem nota sem saldo, porque título
quitado já dá a data de entrega (seção 5).

## 10. Devoluções

- **Universo:** todas as notas de entrada de devolução (tipo D), de todas as filiais, desde jan/2025.
- **Origem:** separada entre **emitida pela AMVOX** (formulário próprio) e **emitida pelo cliente**.
- **Devolução de venda:** CFOP 1201/2201 (99% do volume), 1202/2202/2203/1410/2410. Retornos de
  remessa (2914/2949/2208) não são devolução de venda.
- **Vínculo com a venda:** pela nota de origem informada no item da devolução.
- **Motivo:** lido do texto da própria nota de devolução ("MOTIVO DEV: …" ou "… MOT.: …"). Sem
  taxonomia fixa até se definir um campo próprio — a tela lista as causas como estão na base.
- **Crédito do cliente (NCC):** cada devolução gera um crédito no contas a receber; saldo maior que
  zero = ainda não compensado (alimenta a *Devolução em aberto*, seção 7).

## 11. Região × linha

- **Grão:** nota × linha de produto (uma nota com Áudio e Lar vira duas linhas). A soma da tela é
  igual, ao centavo, ao faturamento de *Notas emitidas* — a atualização não grava se não for.
- **UF:** do cadastro do cliente. **Região:** agrupamento do IBGE (Norte, Nordeste, Centro-Oeste,
  Sudeste, Sul).
- **Linha:** grupo do produto no cadastro (Áudio, Lar, Clima, Informática, Vídeo…).
- **Matriz:** cada célula mostra o R$ e, logo abaixo, a participação no total geral; a coluna Total
  soma as linhas para conferência com a FAT PLUS.

## 12. Top clientes

Clientes agrupados pela **raiz do CNPJ** (8 primeiros dígitos) — lojas e filiais do mesmo grupo somam
juntas. Concentração mostrada em R$ e em % do faturamento do período.

## 13. Auditoria

Controles automáticos que **apontam** desvios; não alteram nenhum outro número do painel. São dois
subgrupos, pensados para, no futuro, dar acesso por perfil. **Cada auditoria pertence a um único
grupo**, definido quando ela é aprovada:

| Subgrupo | Escopo | Auditorias ativas |
|---|---|---|
| **Auditoria FAT** | Faturamento | Venda à ordem — remessa × NF-mãe (13.1) · Venda à ordem — conferência pelo pedido (13.2) |
| **Auditoria LOG** | Expedição e entrega física | Nenhuma ainda |

A cada atualização a auditoria é refeita inteira: ocorrência corrigida no Protheus some sozinha.

### 13.1 FAT · Venda à ordem — remessa × NF-mãe

*Não se pode entregar mais mercadoria (R$) do que a NF-mãe registrou, nem produto diferente do
dela.* Compara, **produto a produto**, a NF-mãe com as remessas vinculadas (seção 8). Quando uma
remessa cita mais de uma mãe, a comparação é feita no grupo das mães citadas.

| Teste | Dispara quando | Severidade |
|---|---|---|
| **Valor maior** | Σ remessas (valor bruto) > valor da NF-mãe + tolerância | Alta se o excesso passa de R$ 1.000 e de 10% da mãe; senão Média |
| **Produto distinto** | Remessa com produto que não está na NF-mãe | Alta |
| **Quantidade maior** | Produto remessado em quantidade maior que a da NF-mãe | Alta |

Clicar numa ocorrência abre a comparação produto a produto (quantidade e valor, mãe × remessas).
Não há retorno de remessa registrado na base — nada é abatido.

### 13.2 FAT · Venda à ordem — conferência pelo pedido (notas desde 01/08/2026)

Usa os campos do pedido da seção 8, só para notas emitidas a partir de 01/08/2026.

| Teste | Dispara quando | Severidade |
|---|---|---|
| **Pedido aponta outra NF-mãe** | O Doc Ref do pedido da remessa não é a NF-mãe lida na nota, nem a mãe de nenhuma outra remessa do mesmo pedido | Alta |
| **Destinatário divergente** | O CNPJ de quem recebeu a remessa é diferente do CNPJ do campo Venda Ordem do pedido da NF-mãe | Alta |
| **NF-mãe sem destinatário no pedido** | NF-mãe de venda à ordem sem o campo Venda Ordem preenchido | Média |

**Pedido agrupador:** um pedido pode gerar várias remessas para mães diferentes, mas o campo Doc Ref
guarda uma só (caso de ago/26: 1 pedido, 8 remessas, 8 mães). Por isso a divergência considera todas
as mães das remessas daquele pedido.

## 14. Atualização automática

- **Tela:** 🔴 **só recarrega quando há carga nova** (Silvio 27/11/2026 — REGRA DURA de tráfego: a cota de tráfego do banco estourou). A cada 2 minutos a tela pergunta só "houve carga nova?" (última atualização gravada) e recarrega quando houver — a TV e todas as telas passam a ver o retrato novo poucos minutos depois de cada carga, sem rebaixar a base inteira por relógio (antes: a cada 10 min nas telas e de hora em hora na TV). A aba Protocolos relê só os protocolos e as notas aptas a cada 10 min (dado que muda fora da carga). Aba em segundo plano não consulta; ao voltar para ela, confere na hora. O recarregamento zera filtros e rolagem; não acontece com a tela de login aberta, com campo em edição ou com a página ocupada.
- **Cópia local no navegador** (Silvio 01/12/2026 — a cota de tráfego seguia estourando: cada abertura de página baixava a base inteira, ~25 MB): as tabelas da carga (notas de saída, devoluções, região × linha, venda à ordem; na TV, notas e devoluções) ficam guardadas no navegador. **Mesma carga** → nenhum download; **carga nova** → só as linhas regravadas depois da carga da cópia (`updated_at`) + conferência do total de linhas (total diferente = nota excluída/cancelada → leitura completa); cópia com **mais de 7 dias**, cópia ilegível, janela anônima ou `?semcache=1` na URL → leitura completa, como antes. Justificativas, histórico, prazos e protocolos **não** passam pela cópia: continuam lidos na hora. As rotinas do Mac (carga, conferência, protocolo) pedem as respostas compactadas (gzip, ~8x menos tráfego).
- **Cópia local — ajustes de 02/12/2026** (a 1ª carga do dia ainda fazia cada navegador rebaixar a base inteira, 13 a 17 vezes por pessoa/dia): (1) a carga **só muda a marca de atualização (`updated_at`) da linha que mudou de fato** — inclusive na gravação completa da 1ª rodada do dia, que antes remarcava as 22 mil notas; (2) a cópia **vale entre dias** e só é refeita por inteiro a cada **7 dias**; (3) a **TV e as telas usam a MESMA cópia** (antes a TV tinha a sua, com outras colunas — duas leituras completas por pessoa); (4) total diferente (nota cancelada/excluída) → baixa **só as chaves** e tira da cópia o que sumiu, sem rebaixar a base; (5) a varredura de notas que sumiram do Protheus confere primeiro pela **contagem** da janela e só baixa as chaves se o total não bater (varredura inteira 1× por dia, na 1ª rodada); (6) a conferência de hora em hora olha só os últimos 90 dias — base inteira 1× por dia, às 16h30. Meta: tráfego ≤ 150 MB por dia útil.

- **Quando:** de hora em hora das 09h às 16h e uma rodada final às 16h30, em dias úteis. Fora disso a
  TV mostra o último retrato, sempre com a data e a hora dele.
- **Falha de conexão** (VPN, servidor, Mac em repouso) não é erro: a rotina tenta de novo sozinha
  (até 3 vezes, 5 min entre elas; a das 16h30 insiste até as 18h). Sem conexão, nada é gravado e o
  painel segue com o retrato anterior.
- **Plano A / plano B (Silvio 17/12/2026 — mesmo plano B da carga de Redes):** o painel lê direto das tabelas do
  Protheus (não usa view); o que trava é o **bloqueio das tabelas no servidor**. **Plano A** = leitura normal, esperando
  bloqueio no máximo 2 min por consulta. Bloqueio ou tempo estourado → **plano B na mesma rodada, sem esperar**: a mesma
  leitura **sem esperar o bloqueio** (pode ver lançamento ainda não confirmado no Protheus; a próxima rodada do plano A
  corrige). Depois de uma falha do A, as rodadas seguintes vão direto ao B por **2 horas** e então o A é testado de novo.
  O resumo da rodada avisa quando a carga saiu pelo plano B. Medição de 17/12: A bloqueado em 2 min; B completo em 92 s. A conferência segue o mesmo plano.
- **Travas — se qualquer uma falhar, nada é gravado:**
  1. região × linha soma exatamente o faturamento das notas;
  2. coerência status × fila, nota a nota (seção 6);
  3. **estrutura do banco:** antes de gravar, o código compara as colunas que vai mandar com as que
     existem no banco do painel. Faltou algo, ele diz **qual arquivo de migração rodar**. Tabela
     essencial faltando = não grava nada; tabela nova ainda não criada = pula só ela e avisa;
  4. nota que sumiu do Protheus sai do painel, mas só se a sobra for menor que 5% (proteção contra
     extração incompleta).
- **Conferência** após cada carga: o painel é comparado nota a nota com o Protheus, cortando pela
  hora da extração. Diferença vira pendência no resumo. **Janela (02/12/2026, tráfego):** nas cargas de hora em hora
  confere só as notas dos **últimos 90 dias** de emissão (~1,9 mil em vez de ~22 mil); a base inteira do retrato é
  conferida 1× por dia, na rodada final (16h30), junto com o espelho FAT PLUS.
- **Espelho FAT PLUS (03/11/2026) — 1× por dia, na rodada final (16h30):** a view calcula o faturamento na hora
  (≈ 80 s só para 2 meses), então não roda nas cargas de hora em hora (conferência = ≈ 13 s). Compara, **nota a nota**, o **mês corrente e o anterior**
  com a FAT PLUS — bruto (origem FAT) e devoluções (origem DEV, valor contábil pela digitação). A FAT PLUS já
  traz os critérios contábeis e existe em tempo real: é o **espelho contábil sem esperar a contabilização do
  mês** (Silvio). Qualquer nota só na view, só no painel ou com valor diferente vira **pendência** no resumo;
  nota emitida/digitada depois da extração só informa. Exceção conhecida: NF 000278810 (cancelada que a view
  ainda conta).
- **Sempre a última versão do código:** a rotina agendada só executa os programas do projeto; o que
  gravar e como está no próprio código (manifesto das tabelas). Tabela ou regra nova passa a valer na
  primeira rodada depois de publicada, e o resumo de cada rodada é gerado pelo código.

## 15. Acesso

Login individual por e-mail (mesmo cadastro do app de preços). **Acesso por aplicativo (07/10/2026):**
cada usuário tem a lista de aplicativos liberados — **Preços** e/ou **Dash** — e o banco só entrega os
dados do Dash a quem tem o Dash (trava no banco, não só na tela; vale também para os anexos do plano de
ação). Quem não tem vê o aviso "Seu usuário não tem acesso…". Divisão vigente: Logística (Ingride,
Larissa, Emilly) só Dash; comercial, comercial3 e vendas só Preços; Controladoria, gerentes e diretor de
operações os dois. A TV usa o login de um usuário da Logística. O menu do app de preços tem o cartão do
Dash. Dentro do Dash, todos os usuários com acesso veem todas as telas, inclusive os dois subgrupos da
Auditoria; a segregação por tela (ex.: LOG × FAT) segue prevista e não definida.

**Botões de sessão (09/11/2026):** todas as telas (inclusive a TV) têm, no canto inferior direito, **⇄ Mudar de módulo** —
leva ao portal do app (`app.ctrl_amvox`), que só mostra os módulos liberados no perfil (`profiles.apps`; o banco continua
travando) — e **Sair** — encerra a sessão e volta à tela de login. Mesmo visual das telas do app de Preços.

## 15-A. Protocolos de expedição (aba "Protocolos" — central on-line)

Central dos protocolos de notas **LIBERADAS PARA EXPEDIÇÃO** pelo Faturamento, com a **ciência** da Logística
(aprovada pelo Silvio em 20/10/2026; etapa 1 = consulta + ciência; etapas 2 e 3 = notas aptas, retenção e protocolo
complementar sob demanda).

| Regra | Como funciona |
|---|---|
| O que aparece | Só protocolos **já enviados** e só as notas deles — nada do que o Faturamento ainda não liberou |
| Cancelada / devolvida | Nota cancelada ou devolvida (total ou parcial) depois da liberação **não aparece**; Controladoria e Faturamento veem só "N oculta(s)" |
| Quem vê a aba | **Homologação:** só Controladoria (papel ADM) e Faturamento (lista PROT_EMISSORES). A partir de **04/11/2026** (ABA_LIBERA_EM; adiada de 03/11 — Silvio 03/11/2026) a aba abre sozinha para todo usuário do Dash — e a LOG continua vendo só os protocolos enviados |
| Ciência | Botão "Dar ciência" grava usuário e hora (vale a 1ª; todas ficam no histórico imutável). **Ciência ACUMULADA** (Silvio 04/11/2026, migração 022): a coluna mostra a 1ª ciência em destaque + "+ N leitura(s): fulano, beltrano" (lista completa com hora e meio — e-mail ou botão — ao passar o mouse) e o detalhe do protocolo traz "Ciência — quem leu (N)" em ordem (1º, 2º…), uma linha por pessoa com a hora da SUA 1ª leitura: prova de quem leu primeiro e de todos que leram. Quem recebe o protocolo e ainda não leu tem o botão "+ minha ciência" (emissores não). Alerta: sem ciência há mais de 2 h (CIENCIA_HORAS). Protocolos anteriores a 21/10/2026 = "anterior à central" (sem alerta) |
| Aceite LOG | **ACEITE DA LOGÍSTICA no app** (Silvio 06/11/2026, migração 023): o e-mail do protocolo pede à LOG o aceite pela confirmação de leitura OU no aplicativo. Coluna "Aceite LOG" (entre Ciência e PDF): botão **"Dar aceite"** só para o time LOG (lista `DESTINO_LOG`; trava também no banco — `prot_dar_aceite` recusa quem não é da LOG), com confirmação; grava evento ACEITE (imutável, um por pessoa) e, se o protocolo ainda não tinha ciência, registra a 1ª ciência (encerra os lembretes). Os demais veem a situação: "✓ fulano · no app / pela leitura do e-mail · hora" (1º aceite da LOG + "+ N aceite(s)"), "aguardando a Logística" (vermelho se passou de 2 h) ou "— não enviado à LOG" (protocolos anteriores a 04/11/2026). O botão "Dar ciência" da coluna Ciência foi RETIRADO — a coluna Ciência passou a só mostrar a situação |
| Consulta da nota | **CONSULTA POR NOTA** (Silvio 06/11/2026, caso NF 282773; migração 024 `prot_consulta_nf`): com a NF no filtro (5+ dígitos) + Aplicar, o quadro "Consulta da nota" no topo mostra os dados da nota (emissão, cliente, UF, valor, CFOP, transportadora, romaneio, situação logística) e **em que protocolo ela está** (link abre o detalhe; um só protocolo = abre sozinho; quadros e lista ficam filtrados) **ou por que não está**: NF-mãe de venda à ordem (não expede; mostra a remessa e o protocolo dela) · remessa de venda à ordem (hoje fora do protocolo) · cancelada · e, SÓ para Controladoria/Faturamento: APTA / RETIDA / SEGURADA (motivo), retenção manual ativa, pedido de protocolo pendente. A Logística vê "ainda não liberada para expedição" (só enxerga o liberado). Nota emitida antes de 06/10/2026 (início do protocolo) tem mensagem própria — não é mais "sem DANFE autorizada" (caso 283803/04, 08/12/2026) |
| Universo do protocolo | 🔴 **REGRA GERAL (Silvio 06/11/2026): entra no protocolo TODA nota que represente EXPEDIÇÃO FÍSICA do produto pela Logística, sem duplicidade** (NF-mãe que gera duplicata × nota-filha que só entrega). Venda à ordem: a NF-mãe (5118/5119/6118/6119) fica fora e a **REMESSA (CFOP 5923/6923) entra** — tipo "REMESSA V.O.", com "remessa da NF-mãe X" no PDF (migração 025 = rótulo). Saídas do **PÓS-VENDA** (retorno de conserto 5916/6916, garantia 5949/6949, transferência 6151, industrialização 5901, imobilizado 5554, comodato 6909, retrabalho) **ficam fora** — não são da Logística (fora do escopo, Silvio 06/11/2026). **Fora por exceção** (Silvio 08/12/2026): lista `FORA_PROTOCOLO` (filial|série|doc) — notas já entregues à LOG por **protocolo manual** (hoje as 6 remessas de venda à ordem de out/2026). **Devolvida por inteiro** (quantidade devolvida ≥ quantidade da nota) sai do universo; parcial continua |
| PDF | Em pasta privada (prot-pdf). O PDF **enviado** é o documento oficial e nunca é apagado nem alterado (OneDrive + caminho original na pasta). Protocolos anteriores ao padrão atual ganharam uma **2ª via** (mesmas notas, valores, ordem e data; SUFRAMA em vermelho; cliente pela razão social; NF cancelada depois do envio com município "—" explicado no rodapé) — é a que o botão 📄 abre; o histórico registra o evento "2ª via do PDF" com o caminho do original. Gerador: `protocolo_2via.py` (confere quantidade e total com o envio; divergência = pendência) |
| Venda para área de SUFRAMA | Nota de cliente com **inscrição SUFRAMA no cadastro** (SA1.A1_SUFRAMA) sai **em vermelho** com a etiqueta SUFRAMA — no quadro de aptas, no detalhe do protocolo e no PDF enviado (linha vermelha + legenda com a quantidade). Critério escolhido por cobrir 100% das notas com tabela 227/228/229 e das com desconto ZF na nota (teste de 120 dias: 41 notas; a tabela do pedido sozinha perderia 10). Sugestão do Faturamento, 20/10/2026 |
| Situação logística | A de cada nota no próprio dash (entregue com data · em trânsito/a expedir) e a transportadora |
| Aprovação do automático | Desde 23/10/2026 (parâmetro APROVACAO_AUTOMATICO = SIM): às 09h a rotina monta o protocolo do dia como **RASCUNHO** e só o alerta de canceladas/devolvidas sai na hora. Controladoria ou Faturamento aprovam no painel "Protocolo automático do dia — AGUARDANDO APROVAÇÃO": desmarcar = a nota volta às aptas; **Reter** = segura com motivo; **Aprovar e enviar** = a fila (15 min) gera o PDF e envia (assunto normal, central "Automático · aprovado por …"); **Não enviar hoje** = descarta com motivo. Rascunho não aprovado é substituído pelo do dia seguinte (nada se perde). Dia sem notas: e-mail "SEM NOTAS" como antes. NÃO = volta ao envio direto. **Desde 08/12/2026** o rascunho e o protocolo complementar procuram as notas **desde 06/10/2026** (antes: só a última semana) — nota antiga que acabou de ser liberada (ex.: retida por dias) entra no rascunho das 09h |
| Confirmação de leitura | **Regra universal** (Silvio 22/10/2026): todo e-mail de notificação das rotinas pede confirmação de leitura (Outlook: Opções › Mais opções). A confirmação recebida ("Lida: … PROT-…") vira **ciência na central**: "✓ Fulano · pelo e-mail de notificação · dd/mm hh:mm" (cada leitor no histórico). **Lembrete**: só se não houver NENHUMA confirmação nem ciência depois de CIENCIA_HORAS (2 h) e **repete a cada 2 h** desde o último ("2º LEMBRETE", "3º…") até a primeira confirmação pelo e-mail ou ciência no app (Silvio 23/10/2026); só nas rodadas de dia útil — se alguém leu, nada é enviado a ninguém. **Modo teste** (EMAIL_TESTE): alerta, protocolo e lembrete vão só para o e-mail de teste, com "[TESTE]" e a lista de quem receberia |
| Horas úteis | **Expediente AMVOX** (Silvio 10/12/2026): toda contagem de pendência de usuário (aceite da LOG, ciência, reimpressão) conta só o expediente — **segunda a sexta, 07h às 17h**, sem feriados. Prazo: **3 horas úteis**. Vale na tela (a hora corrida aparece ao passar o mouse) e nos lembretes por e-mail, que só saem no expediente. Substitui a contagem corrida e as janelas 08h–16h59 e 09h–17h59 citadas em outras linhas e no histórico |
| Avisos só no expediente | 🔴 **REGRA DURA (Silvio 30/12/2026):** todo aviso automático do protocolo — falha de conexão, atraso, volta ao normal, lembretes, reimpressão, venda × bonificação e suas cobranças, segurar/pode expedir, rever classificação, dúzia de 13, guia de ICMS-ST, nota retida — e o protocolo automático da venda liberada só saem no expediente: **segunda a sexta, 07h às 17h**, sem feriado nacional nem de Camaçari. O que nasce fora dele fica registrado e sai **uma vez só**, na 1ª rodada do expediente seguinte. Vale para qualquer disparo da rotina (agendado, atrasado ou manual). Não vale para o protocolo que uma pessoa pede ou aprova na aba: esse sai a qualquer hora (28/10/2026) |
| Depósito 21 | O depósito 21 (devolução em trânsito) entra no universo **a partir da NF 284832** (Silvio 14/12/2026). Nota anterior só com item no 21 continua fora. Lista atual: 21, 40, 51, 52, 53 e 85 |
| Falha de conexão | O protocolo lê pela consulta padrão (plano A) e, com bloqueio ou demora, refaz na mesma rodada direto nas tabelas e sem esperar bloqueio (plano B) — 10 e 17/12/2026. Sem conexão com o TOTVS, a rodada encerra e os pedidos ficam na fila; a Controladoria e o Fiscal (Mayara e Alexandro) são avisados de que o protocolo vai atrasar e de quando voltou ao normal (20/12/2026) |
| Reenvio por exceção | Parâmetro REPROTOCOLAR (lista filial|série|doc): nota que já consta em protocolo volta a ser apta e sai de novo no próximo protocolo (caso: PROT-2026-014 de teste, que só foi ao e-mail do Silvio — duplicidade aceita em 22/10/2026). A rotina tira a nota da lista quando o protocolo real sai; na central a nota fica no protocolo mais recente |
| Retenção manual | Nota faturada que não pode ser liberada (ex.: "Comercial solicitou reter"): botão **Reter** no rascunho ou nas aptas, motivo obrigatório, fica fora de qualquer protocolo (automático, complementar, aprovação) até **Liberar**, que vale na hora (o motivo some da tela); quem reteve/liberou e quando ficam no histórico de retenções |
| Item do aceite nos e-mails | Desde 03/12/2026 os e-mails do protocolo (liberação, sem notas, alerta de retenção e lembrete) trazem a ação da LOG como item próprio: **"Logística: dar o ACEITE — …"** |
| Envio | Protocolo automático: 1 por dia útil às 09h. Complementares só sob demanda (abaixo). Até 03/11/2026: e-mails só para fiscal@ + fiscal4@; a partir de **04/11/2026** (DESTINO_LIBERA_EM) também para o time LOG. O alerta de canceladas/devolvidas fica só no Fiscal |
| Notas aptas a liberar | Só Controladoria e Faturamento veem: notas autorizadas e ainda sem protocolo, atualizadas a cada carga do dash (prot_apta). Cards Aptas · Retidas · Em pedido na fila · Selecionadas (todos filtram a grade). 🔴 **Desde 08/12/2026 o quadro lê todas as notas desde 06/10/2026** (antes, só a última semana — a nota retida há mais tempo sumia do quadro e o registro de bonificação era encerrado por engano; caso Le Biscuit 283654). A nota **retida aparece até ser cancelada ou devolvida**. Filtro **Emissão** (últimos 30 dias — padrão — · 60 · 90 · mais de 90 · todas): os cards e a lista seguem o filtro e o subtítulo mostra quantas ficaram fora do período; NF digitada no filtro ignora o período. O card de retidas mostra à parte quantas são **retenção manual** |
| Atualizar aptas agora | Botão ↻ no quadro de aptas (só Controladoria e Faturamento): grava um pedido (um pendente por vez); a rodada da fila de complementares (a cada 15 min, dias úteis 09h–17h) atende antes da fila e relê as aptas no TOTVS; a tela mostra a situação e recarrega o quadro ao terminar. VPN/Protheus fora = pedido volta à fila com o motivo |
| Segurada | Nota de bonificação marcada **ERRO DE EMISSÃO** no app Redes: nunca vai a protocolo e aparece no quadro de aptas como "Segurada — erro de emissão" (sem caixa de seleção; conta no card "Retidas e seguradas") até ser cancelada no TOTVS. Caso 281598 DOMESTILAR (22/10/2026) |
| Retida | **Nota de cliente com ICMS-ST** aguardando a guia (seção 15-A.3). Bonificação com **RETER indicado pelo gestor** (e-mail RETER EXPEDIÇÃO [AV-n] no app Redes) ou com a **venda do 1º pedido cancelada**: não entra em protocolo até o "PODE LIBERAR" enviado (ou justificativa, na venda cancelada). Retenção manual com motivo (botão Reter da aba) também; acima de 5 dias úteis, quem reteve recebe um aviso para analisar (seção 15-A.4). Bonificação devolvida (anulada) não conta |
| Alerta (bonificação sem faturamento) | Desde a v1.31 (Silvio 28/10/2026, caso NF 281268): bonificação **sem venda do grupo/raiz de CNPJ** no prazo ± BONIF_PRAZO_DIAS é **só ALERTA** — fica **Apta**, com "⚠️ ALERTA: bonificação sem faturamento…" no quadro de aptas e no rascunho do dia, **segue no protocolo** e não gera notificação automática. O alerta traz a **natureza sugerida** pela observação do pedido no TOTVS (VPC em produtos · Campanha 10% · Bonificação autorizada — mostruário, doação, brinde, marketing, cortesia, amostra, premiação · sem classificação), mesma régua da regra B15 do app Redes (v1.32). Reter é decisão do gestor do protocolo, nota a nota (Reter na aba ou RETER no app Redes); indicada a retenção, antes ou depois do protocolo, segue o fluxo de comunicação (RETER → PODE LIBERAR) — migração 032. Desde a v1.33 a aba confere o alerta **ao vivo** (prot_bonif_alertas): justificou/reteve no app Redes, o alerta some sem esperar a releitura das aptas |
| Protocolo complementar | O emissor marca as notas aptas e pede o protocolo — na próxima rodada ou agendado. Travas no banco: só notas APTAS, sem protocolo, fora de outro pedido em andamento; horário no passado é recusado. Pedido pendente pode ser cancelado. A rotina do Mac processa a fila a cada 15 min nos dias úteis (09h–17h) e envia no mesmo padrão de e-mail + PDF |

A leitura é só por funções do banco (`prot_lista`, `prot_notas`, `prot_historico`, `prot_dar_ciencia`; emissores: `prot_aptas`,
`prot_pedidos`, `prot_solicitar`, `prot_cancelar_pedido`), que aplicam as regras acima — as tabelas não têm leitura direta.
Quem grava os protocolos é a rotina do protocolo (migrações 012 e 013). Cliente = **razão social** do cadastro (A1_NOME).

### 15-A.1 Aceite parcial com pendência de reimpressão (09/11/2026, migração 026)

Caso PROT-2026-029: o Fiscal aprovou e enviou o protocolo, mas não mandou todas as notas para a impressora da Logística.
- **LOG — "Aceite c/ pendência"** (ao lado do "Dar aceite"): abre o detalhe do protocolo com caixas de seleção; a LOG marca
  as notas que NÃO chegaram impressas, escolhe o motivo (NF não impressa · DANFE ilegível · Outro, com texto) e confirma
  uma vez. O protocolo fica **"⚠ Aceite parcial — N NF p/ reimpressão"**; as demais notas ficam aceitas. Conta como aceite
  da LOG (o lembrete à LOG para) e a cobrança passa ao Fiscal.
- **Fiscal/Faturamento/Controladoria — "Reimpressão enviada"**: no detalhe, marca as notas reenviadas à impressora.
- **LOG — "Aceito s/ pendências"**: ao receber a reimpressão. O **último status sobrepõe o anterior** → "sem pendências
  (após reimpressão)".
- A reimpressão fica **dentro do mesmo protocolo** (sem protocolo complementar — a nota não pode estar em dois protocolos).
- Card **"Pendências de reimpressão"** (filtro); coluna **Reimpressão** no detalhe (pendente · reimpressa · recebida);
  histórico com quem/quando de cada etapa. Travas no banco: só a LOG pede e dá o aceite; só emissores marcam a reimpressão.
- Comunicados THOR (rotina da fila, 15 min): pedido → Para Fiscal, Cc LOG · reimpressão enviada → Para LOG, Cc Fiscal ·
  lembrete ao Fiscal a cada 3 h, contadas em **horas úteis** (seg–sex 07h–17h), enquanto houver nota sem reimpressão.

### 15-A.2 Venda retida por bonificação pendente (23/11/2026, migração 027 — NO AR; prévias dos comunicados aprovadas pelo Silvio)
Pedido do Gerente Comercial (via Silvio): o cliente só aceita receber a compra **junto com a bonificação**.
- **Regra:** NF de VENDA (origem FAT) não vai a protocolo enquanto o **mesmo cliente + loja** tiver pedido de BONIFICAÇÃO (todos os itens 5910/6910) aberto e sem decisão. Sem corte de data.
- **Bonificação aprovada** = o 1º que acontecer: NF emitida para o pedido BON **ou** `C5_XAPRSTA = 'A'` (app Redes / SFA). **Pendente** = `C5_XAPRSTA 'P'` sem NF · **Reprovada** = `C5_XAPRSTA 'R'` ou `C5_XESTPED 'RP'` · cancelada (`CN`) não retém.
- **Na aba (só emissores):** a nota fica no quadro **sem caixa de seleção** — "Venda c/ Bonf. Pendente Liberação Pedidos: X, Y" ou "Venda c/ Bonf. Reprovada — aguardando Comercial: Pedidos X"; entra no card "Retidas e seguradas". O banco recusa no `prot_solicitar` (só APTA) e no `prot_aprovar` (rascunho montado antes do pedido BON).
- **Comunicados (rotina da fila, 15 min):** (a) 1º aviso à Controladoria — "falta você aprovar/reprovar"; (b) posição diária, dias úteis a partir das 09h, ao gerente do pedido de venda (`C5_XCODGER`; vazio → gerente do vendedor; sem gerente → Controladoria) com Cc LOG, só das notas avisadas à Controladoria no dia anterior ou antes; (c) aprovada → **protocolo automático** à LOG (origem `BONIF_LIBERADA`) com o quadro "PODE LIBERAR" e a orientação de expedir junto com a NF de bonificação — **aparece no quadro de protocolos e segue o aceite da LOG, a confirmação de leitura e o lembrete exatamente como os demais protocolos; a única diferença é não passar pela aprovação do Fiscal** (Silvio 24/11/2026; na central = tipo Automático, "venda liberada (bonificação aprovada pela Controladoria)"); (d) reprovada → gerente, Cc Afonso, Samuel e Fernanda (`BONIF_REPROV_CC`).
- **Saída manual:** botão "Liberar" com justificativa (`prot_liberar_venda_bonif`) — os pedidos BON citados deixam de reter as vendas do cliente. Venda cancelada sai do quadro sozinha.
- **Controle:** `prot_bonif_venda` (situação, pedidos, gerente e data de cada aviso). Parâmetros: `BONIF_VENDA_ATIVA`, `BONIF_AVISO_CONTROLADORIA`, `BONIF_REPROV_CC`, `BONIF_GERENTE_IGNORAR` (000021 REISTAR).
- **Aprimoramentos (Silvio 02/12/2026, migração 030):**
  - 🔴 **Aprovar não basta — a venda só é liberada com a NF de bonificação AUTORIZADA** (DANFE). Pedido aprovado sem NF autorizada continua
    retendo a venda, com o motivo "Venda c/ Bonf. aprovada — aguardando NF de bonificação". O aviso à Controladoria ("falta você aprovar")
    só sai quando há pedido realmente pendente de decisão.
  - **Validade de 30 dias** (`BONIF_VALIDADE_DIAS`): pedido de bonificação com mais de 30 dias de emissão deixa de reter a venda; a retida
    cujo pedido venceu é encerrada com esse motivo.
  - **Posição diária também das REPROVADAS** (`BONIF_POSICAO_REPROVADAS`): ao gerente, Cc LOG, até o Fiscal clicar em **Liberar** (com
    justificativa) ou a venda ser cancelada. **Fiscal em cópia** (`BONIF_FISCAL_CC`) do aviso de reprovada e da posição com reprovada.
  - **Bonificação lançada depois do protocolo** (`BONIF_POS_PROTOCOLO`, controle `prot_bonif_pos_prot`): venda já liberada em protocolo
    (últimos 30 dias), ainda sem entrega, cujo cliente+loja teve pedido de bonificação emitido no dia do protocolo ou depois → comunicado
    à LOG **SEGURAR EXPEDIÇÃO**; depois, **PODE EXPEDIR** junto com a NF de bonificação (autorizada) ou o desfecho (reprovada → consultar o
    Comercial; cancelada ou vencida → segue o fluxo normal).
  - Os três comunicados nascem desligados até a aprovação das prévias.

### 15-A.3 Nota retida à espera da guia de ICMS-ST (22/12/2026)

Acordo comercial: para o cliente com ICMS-ST, a AMVOX **emite e paga a guia antes de o carro sair** e depois pede o reembolso.
- **Regra:** toda nota emitida para esse cliente (venda, bonificação ou remessa) **nasce RETIDA**, com o motivo "Aguardando emissão e
  pagamento da guia de ICMS-ST pelo Fiscal". Não entra no rascunho, no complementar nem no protocolo automático da bonificação.
- **Clientes:** lista pela **raiz do CNPJ** (parâmetro `RETER_ICMS_ST_CNPJ`; vazio = regra desligada). Hoje: **Supermercados BH**
  (04.641.376) e **DAVO Supermercados** (52.130.481, inclui as lojas Poupaki Atacadista), qualquer filial. A regra é por cliente porque o ICMS-ST sai **zerado na nota** — a guia é avulsa.
- **Liberação:** depois de pagar, o Fiscal clica em **Liberar** e informa a **data do pagamento e o nº da guia** (obrigatório). Fica
  registrado com usuário e hora. A nota liberada fica apta na hora e não volta a ser retida.
- **Na tela:** etiqueta "Retida — guia ICMS-ST"; o card "Retidas e seguradas" mostra à parte quantas aguardam a guia.
- **Bonificação:** a venda retida por qualquer motivo espera o Liberar mesmo com a bonificação aprovada; o protocolo automático sai depois.
- **Na dúvida, retém:** se a lista de retenções não puder ser lida, a nota desse cliente fica fora da rodada.
- **Aviso ao Fiscal** (no ar desde 22/12/2026, parâmetro `ICMS_ST_AVISO_FISCAL` = SIM): comunicado THOR a Alexandro e Mayara, sem cópia
  fora do Fiscal, assim que a nota nasce retida, e **lembrete uma vez por dia útil**, a partir das 09h, até o Liberar ou o cancelamento
  da nota. Um e-mail só por rodada, com todas as notas pendentes.

### 15-A.4 Nota retida à mão há mais de 5 dias úteis (29/12/2026)

Regra do Silvio (29/12/2026): a nota retida há mais de 5 dias úteis volta a **quem reteve**, para analisar se ainda precisa ficar retida.
Se ela já estiver em romaneio, o aviso informa.
- **O que entra:** nota retida pelo botão **Reter** e ainda não liberada, há **mais de 5 dias úteis** (o dia da retenção não conta), que
  continua no quadro de aptas.
- **O que fica fora:** retenções com fluxo próprio — guia de ICMS-ST (15-A.3), venda retida por bonificação (15-A.2) e bonificação com
  RETER do app Redes —, nota cancelada, devolvida por inteiro ou já protocolada e a lista `FORA_PROTOCOLO`.
- **Quem recebe:** só quem reteve, sem cópia. Um comunicado THOR por pessoa, com todas as notas dela acima do prazo.
- **O que o aviso pede:** clicar em **Liberar**, dar andamento ao cancelamento ou à devolução, ou responder com o motivo e a previsão em
  3 dias úteis.
- **Romaneio:** número, situação e saída registrada, lidos no TOTVS na hora. Com saída registrada, o aviso pede para confirmar com a
  Logística se a mercadoria já saiu; sem saída, pede para avisar a Logística antes dela. A retenção na aba **não impede** o romaneio no TOTVS.
- **Quando sai:** conferência uma vez por dia útil, a partir das 09h. Repete a cada **3 dias úteis** até o **Liberar**; sai antes disso se
  uma nota já avisada ganhar romaneio.
- **Sem leitura, não envia:** se as retenções ou o romaneio não puderem ser lidos, o aviso fica para a rodada seguinte.
- **Parâmetro:** `RETIDA_PARADA_AVISO` = SIM (no ar desde 29/12/2026; NAO desliga).

## 16. Em aberto — aguardando definição

| Assunto | Situação |
|---|---|
| Canal B2B × B2C | Campo candidato no cadastro do cliente; falta confirmação de negócio |
| Perfis de acesso por tela / subgrupo de auditoria | Previsto, não definido (inclui quem pode informar a justificativa logística — hoje todo usuário logado) |
| Próximas auditorias (LOG e FAT) | A listar |
| Mães sem remessa, remessadas a maior e remessas sem mãe | Casos para correção no Protheus (quadros da seção 8 e Auditoria) |

## Histórico de versões

| Versão | Data | O que mudou | Aprovado por |
|---|---|---|---|
| 1.0 | 23/09/2026 | Primeira versão consolidada: universo = FAT PLUS; regra de cancelamento corrigida; data de entrega FIN → GFE → título quitado; venda à ordem (vínculo pela nota, rateio, base com IPI, data da mãe pela última remessa com retaguarda FIN/GFE/pago); sinistro e funcionários só marcados; devolução em aberto (NCC); fila sem corte de 120 dias; dados desde jan/2025; Auditoria LOG/FAT com o 1º controle (remessa × NF-mãe); atualização guiada pelo código com checagem de estrutura | Silvio Amaral (definições de 21 a 23/09/2026) |
| 1.1 | 23/09/2026 | Venda à ordem: registrada a checagem complementar pelos campos do pedido (Filial/Série/Doc Ref no pedido da remessa; Venda Ordem = CNPJ do destinatário no pedido da mãe), só para notas a partir de 01/08/2026 | Silvio Amaral |
| 1.2 | 23/09/2026 | Aprovada a forma de uso dos campos do pedido: 3 testes na Auditoria (seção 13.2) e Doc Ref do pedido como 4ª fonte do vínculo; regra do pedido agrupador | Silvio Amaral |
| 1.3 | 23/09/2026 | Cada auditoria pertence a um único grupo; as duas auditorias de venda à ordem passam para a Auditoria FAT (LOG fica sem auditoria ativa) | Silvio Amaral |
| 1.4 | 23/09/2026 | Consulta pelo número da NF em todas as telas de detalhe (seção 1) | Silvio Amaral |
| 1.5 | 24/09/2026 | Só é pendência a entrega com saldo a receber: quadros de sinistro, funcionários e venda à ordem abrem filtrados pelo saldo; nota sem saldo leva a etiqueta *sem saldo* (seções 8 e 9.1) | Silvio Amaral |
| 1.6 | 25/09/2026 | Justificativa logística na fila de notas sem data de entrega (lista de motivos + complemento, quem/quando gravado pelo banco, histórico, quadro e filtro por motivo); datas do Excel em dd/mm/aaaa (seção 7.1) | Silvio Amaral (pedido da Logística) |
| 1.7 | 29/09/2026 | Histórico da justificativa com antes × depois, quem e quando; salvar sem mudança não registra; histórico imutável; botão de histórico por nota e Excel do histórico (seção 7.2) | Silvio Amaral |
| 1.8 | 30/09/2026 | Recarregamento automático de cada tela a cada 10 minutos (padrão do dash de preço); efeito aceito: perda dos filtros da tela (seção 14) | Silvio Amaral |
| 1.9 | 01/10/2026 | Faixas de dias abertas em 9 (16–30 até acima de 180) na carga, tela, Excel e TV (seção 7); Plano de ação = Justificativa + Observações + Anexos, com histórico (7.1, 7.2); gráficos movidos para a aba Dash (7.3) | Silvio Amaral |
| 1.10 | 01/10/2026 | Plano de ação ganha Responsável (nome indicado pela Logística) e Prazo (data), com histórico, filtros (prazo vencido, sem responsável), quadro de prazos no Dash e colunas no Excel (seção 7.1) | Silvio Amaral |
| 1.11 | 01/10/2026 | Cards de resumo das faixas acima da grade da fila (padrão do quadro de Sinistro e funcionários); todo card de resumo vira filtro — clicou, filtrou; clicou de novo, tira (seção 7.3) | Silvio Amaral |
| 1.12 | 01/10/2026 | Card-filtro estendido às demais telas: Notas emitidas, Devoluções, Top clientes, Região × linha e Auditoria (seção 7.3) | Silvio Amaral |
| 1.13 | 05/10/2026 | Status de cada linha pelo prazo do plano (6 situações), cards de status, Excel com status e dias p/ o prazo (7.1); no Dash, pendências por responsável e gráficos do plano: por faixa, por responsável, agenda de prazos e atividade (7.3) | Silvio Amaral |
| 1.14 | 05/10/2026 | Responsável padrão = Ingride Soares (responsável geral, delega trocando o nome): tela, quadros, gráficos e Excel; banco com default e preenchimento dos vazios (migração 009) (seção 7.1) | Silvio Amaral |
| 1.15 | 07/10/2026 | Acesso por aplicativo (Preços × Dash) com trava no banco; cartão do Dash no menu do app de preços; aviso para usuário sem o Dash (seção 15) | Silvio Amaral |
| 1.32 | 28/10/2026 | Aba **Protocolos**: o alerta de bonificação sem faturamento mostra a **natureza sugerida** pela observação do pedido (regra B15 do app Redes) | Silvio Amaral |
| 1.33 | 28/10/2026 | Aba **Protocolos**: o alerta de bonificação sem faturamento é **conferido ao vivo** (justificativa, RETER ou venda nova no app Redes tiram o alerta na hora); botão **Atualizar aptas agora** e **protocolo complementar** atendidos **a qualquer hora, todos os dias** (rodada a cada 15 min; a confirmação de leitura → ciência também é lida em todas as rodadas; só o LEMBRETE fica em dia útil 09h–17h59). **Layout**: texto das tabelas quebra linha (números não), cabeçalhos em até 2 linhas e, em telas < 1700 px, os quadros laterais descem para baixo da tabela (TV 1920 igual) — nenhuma informação removida | Silvio Amaral |
| 1.34 | 03/11/2026 | Aba **Protocolos**: início do envio ao time LOG e da abertura da aba para a Logística adiado de 03/11 para **04/11/2026** (DESTINO_LIBERA_EM e ABA_LIBERA_EM); demais regras iguais | Silvio Amaral |
| 1.35 | 03/11/2026 | Tela inicial: os quadros seguem **o mês do seletor**; sem faturamento no mês corrente, mostra o último mês com faturamento + aviso "ainda sem notas de faturamento" (antes o seletor dizia Outubro e os quadros calculavam Novembro, zerados) ; seção 15-A: registrado o **lembrete que repete a cada 2 h** até a confirmação (regra de 23/10/2026 que faltava no documento) | Silvio Amaral |
| 1.36 | 03/11/2026 | Card **Notas emitidas**: linhas **Faturamento bruto** (3110101) e **Faturamento líquido** (3110101 − 3110102), devolução pela data de digitação e valor contábil — migração 021 (seção 2) | Silvio Amaral |
| 1.37 | 03/11/2026 | Quadro **Devoluções** da TV passa ao **critério contábil** (conta 3110102: mês da digitação, valor contábil) — mesmo número do líquido do card (seção 2) | Silvio Amaral |
| 1.38 | 03/11/2026 | **Premissa dura: fechar com o critério contábil** — telas *Devoluções* e *Top clientes* passam à conta 3110102 (digitação, valor contábil); out/26 conferido nas três telas (seção 2) | Silvio Amaral |
| 1.39 | 03/11/2026 | Conferência de cada carga ganha o **espelho FAT PLUS**: mês corrente e anterior, nota a nota, bruto e devoluções (seção 14) | Silvio Amaral |
| 1.40 | 03/11/2026 | FAT PLUS = relatório oficial (receita bruta, deduções, bonificações); conserto que a FAT PLUS traz como DEV = devolução; espelho FAT PLUS só na rodada final do dia, por desempenho (seções 2 e 14) | Silvio Amaral |
| 1.41 | 04/11/2026 | Aba **Protocolos**: **ciência acumulada** (todas as leituras, não só a 1ª — migração 022); botão **Exportar selecionadas (Excel)** nas notas aptas (só as marcadas, com quem exportou); cabeçalho mostra o **usuário conectado** (seção 15-A) | Silvio Amaral |
| 1.42 | 04/11/2026 | **Usuário conectado** no cabeçalho de **todas as abas** (inclusive a TV); aba **Protocolos**: retirada a faixa de homologação (envio à Logística ativo desde 04/11/2026) | Silvio Amaral |
| 1.43 | 06/11/2026 | Aba **Protocolos**: coluna **Aceite LOG** — botão "Dar aceite" exclusivo do time de Logística (migração 023); botão "Dar ciência" retirado da coluna Ciência (seção 15-A) | Silvio Amaral |
| 1.44 | 06/11/2026 | **Notas sem data de entrega**: DIAS SEM ENTREGA e as 9 faixas passam a ser em **DIAS ÚTEIS** (sábado, domingo e feriados nacionais e de Camaçari não contam — a roteirização não é feita no fim de semana); calculado no ETL (`dias_uteis_desde`, mesmo calendário de `.claude/scripts/dias_uteis.py`) → vale também para a TV, Clientes e Excel; coluna "Dias úteis" ("N d.u.") e rótulos "X–Y dias úteis" | Silvio Amaral |
| 1.45 | 06/11/2026 | Aba **Protocolos**: **Consulta da nota** — em que protocolo a nota está ou por que não está (venda à ordem, cancelada, apta/retida/segurada, pedido pendente), migração 024 (seção 15-A) | Silvio Amaral |
| 1.46 | 06/11/2026 | **Protocolo**: remessas de venda à ordem (5923/6923) entram como "REMESSA V.O." (regra geral: toda expedição física da Logística, sem duplicidade); pós-venda fora do escopo (seção 15-A) | Silvio Amaral |
| 1.47 | 06/11/2026 | **Protocolo**: LEMBRETE de protocolo sem confirmação passa a cada **3 h**, só em dia útil **08h–16h59** (era 2 h, 09h–17h59); card "Sem ciência há mais de 3 h"; texto do lembrete aponta o botão DAR ACEITE (coluna Aceite LOG) | Silvio Amaral |
| 1.48 | 06/11/2026 | **Protocolo**: o LEMBRETE só para com o **aceite do time de Logística** (1 aceite basta — botão DAR ACEITE ou confirmação de leitura de um e-mail da lista DESTINO_LOG); leitura do Fiscal não encerra; só cobra protocolos enviados à LOG. **Alerta de expedição só com ocorrência** (sem e-mail/PDF "sem ocorrências") | Silvio Amaral |
| 1.49 | 06/11/2026 | **Protocolo**: marco `ACEITE_LOG_DESDE` = 04/11/2026 12h — protocolo enviado antes (PROT-2026-024) é DISPENSADO do aceite da LOG (vale a ciência do Fiscal); coluna Aceite LOG mostra "dispensado — vale a ciência do Fiscal" + quem deu a ciência | Silvio Amaral |
| 1.50 | 09/11/2026 | **Botões de sessão** em todas as telas, inclusive a TV: **⇄ Mudar de módulo** (portal do app, que respeita os módulos do perfil) e **Sair** (seção 15) | Silvio Amaral |
| 1.51 | 09/11/2026 | **Aceite parcial com pendência de reimpressão** na aba Protocolos (botões Aceite c/ pendência · Reimpressão enviada · Aceito s/ pendências; card e coluna de reimpressão; comunicados THOR de reimpressão) — migração 026 (seção 15-A.1) | Silvio Amaral |
| 1.52 | 23/11/2026 | **Venda retida por bonificação pendente** (seção 15-A.2): situações BONIF_PENDENTE/BONIF_REPROVADA no quadro de aptas, protocolo automático na aprovação da bonificação, 4 comunicados THOR — migração 027 | Silvio Amaral |
| 1.53 | 24/11/2026 | Protocolo automático da **venda liberada por bonificação aprovada** passa a aparecer no **quadro de protocolos**, com aceite, confirmação de leitura e lembrete iguais aos demais (só não passa pela aprovação do Fiscal); PROT-2026-046 e 047 carregados na central (seção 15-A.2) | Silvio Amaral |
| 1.54 | 27/11/2026 | Justificativa da fila sem entrega = lista suspensa padronizada de 8 itens, sem texto livre (existentes convertidas; texto cortado no histórico); cadastro da lista pela coordenadora/gerente de Logística (botão ⚙ Justificativas); NFS NÃO ENVIADA PARA LOGÍSTICA conferida no protocolo on-line (marca na tela + comunicado THOR à LOG, ligável) — seção 7.1, migração 028 | Silvio Amaral |
| 1.55 | 27/11/2026 | **Tráfego:** telas e TV deixam de recarregar por relógio — só quando há carga nova (consulta mínima a cada 2 min); Protocolos relê só a central a cada 10 min (seção 14). Regra dura para todo desenvolvimento novo | Silvio Amaral |
| 1.56 | 27/11/2026 | Justificativa desatualizada (nota já ENTREGUE com data de entrega no TOTVS) vira **ENTREGA REALIZADA** automaticamente a cada carga, com rastro no histórico (133 notas na estreia); alerta diário THOR das notas NFS NÃO ENVIADA PARA LOGÍSTICA ao Afonso, Cc Comercial e LOG — seção 7.1, migração 030 | Silvio Amaral |
| 1.57 | 30/11/2026 | Fila sem entrega: coluna **Protocolo** (nº + status do protocolo de expedição da nota; Excel) — migração 031; THOR semanal de protocolo aceito pela LOG há mais de 20 dias e sem roteirização ao Clenio, Cc Lucas (seção 7.1) | Silvio Amaral |
| 1.58 | 01/12/2026 | **THOR semanal por justificativa** (quarta-feira): um comunicado por regra de justificativa padrão da fila sem entrega (Fiscal, Contas a Receber, LOG, Comercial), gerente e diretor em cópia, Excel para quem não tem acesso ao Dash — seção 7.1 | Silvio Amaral |
| 1.59 | 01/12/2026 | **Tráfego — cópia local:** as telas e a TV guardam a base no navegador e baixam só o que mudou a cada carga (conferência do total; leitura completa 1× por dia); rotinas do Mac com resposta compactada — seção 14 | Silvio Amaral |
| 1.60 | 02/12/2026 | **Venda × bonificação:** venda só liberada com a NF de bonificação autorizada; validade de 30 dias do pedido de bonificação; posição diária também das reprovadas (até o Liberar do Fiscal) e Fiscal em cópia; aviso SEGURAR / PODE EXPEDIR quando a bonificação entra depois do protocolo — migração 030 (seção 15-A.2) | Silvio Amaral |
| 1.62 | 08/12/2026 | **Fila sem entrega e alertas THOR (03–08/12):** justificativa **AG.ROMANEIO** e definições AG.ROMANEIO × AG.EXPEDIÇÃO; trocas automáticas (NFS NÃO ENVIADA com aceite → AG.ROMANEIO/AG.EXPEDIÇÃO; sem justificativa + previsão frustrada → AG.EXPEDIÇÃO; AG.ROMANEIO com romaneio → AG.EXPEDIÇÃO — migrações 033/034); conferência no protocolo refeita a cada rodada e regra dos 4 dias do "rever a classificação"; NFS NÃO ENVIADA = comunicado único ao Fiscal (≥ 2 d.ú., sem aceite e sem romaneio, conferência ao vivo); coluna **No status desde** em dias úteis (migração 035) e réguas da quarta (FAT TRANSP > 3 · AG.CANC > 7 · tratativas > 10 · EM ROTA > 35; FAT TRANSP com boleto pausado); THOR de segunda com Nordeste > 14 d.ú., romaneio sem aceite e AG.CANCELAMENTO com chamado ao Fiscal; Aging com as colunas do plano (tela e Excel); regras gerais dos alertas (catálogo/auditoria, corte 01/07/2026, **responsável no Para**, padrão LOG = Ingrid) — seções 7.1, 7.3 e 7.4 · **Protocolos:** quadro de aptas desde 06/10/2026 com filtro Emissão; retida aparece até cancelada/devolvida; devolvida por inteiro fora; lista FORA_PROTOCOLO; rascunho e complementar desde 06/10; consulta de nota anterior a 06/10; item "Logística: dar o ACEITE" — seção 15-A | Silvio Amaral |
| 1.63 | 17/12/2026 | **Plano A / plano B da carga:** bloqueio das tabelas no servidor (ou tempo estourado) → mesma leitura sem esperar o bloqueio na mesma rodada; A em pausa por 2 h depois de falhar; resumo avisa (seção 14) | Silvio Amaral |
| 1.64 | 22/12/2026 | **Consolidação de 10 a 22/12:** Aging em dois quadros (Vencidos e A vencer), aba **Aging LOG** por emissão em dias úteis e filtro de motivos (7.3); **ocorrência do TOTVS** na fila (migração 036) e troca automática para EM ROTA DE ENTREGA (migração 037) (7.1) · **Protocolos:** contagem em **horas úteis** (seg–sex 07h–17h), depósito 21 a partir da NF 284832, planos A/B e aviso de falta de conexão (15-A), **nota retida à espera da guia de ICMS-ST** (15-A.3) | Silvio Amaral |
| 1.65 | 29/12/2026 | **Protocolos:** nota **retida à mão há mais de 5 dias úteis** gera aviso THOR só a quem reteve, com a informação do romaneio, e repete a cada 3 dias úteis até o Liberar (seção 15-A.4) | Silvio Amaral |
| 1.66 | 30/12/2026 | **Protocolos:** aviso automático **só no expediente** (seg–sex 07h–17h, sem feriado nacional nem de Camaçari), em qualquer disparo da rotina; fora dele fica registrado e sai uma vez na 1ª rodada do expediente. Pedido ou aprovação de uma pessoa na aba continua saindo a qualquer hora (seção 15-A) | Silvio Amaral |
| 1.61 | 02/12/2026 | **Tráfego — 3ª rodada:** a carga só remarca (`updated_at`) a nota que mudou de fato; cópia local vale 7 dias (não mais 1 dia); TV e telas na mesma cópia; nota cancelada baixa só as chaves; varredura de notas sumidas confere pela contagem; conferência de hora em hora só nos últimos 90 dias (base inteira às 16h30) — seção 14 | Silvio Amaral |
| 1.31 | 28/10/2026 | Aba **Protocolos**: bonificação **sem faturamento** deixa de ser retida automaticamente — vira **ALERTA** (fica apta e segue no protocolo); **retida** só com RETER indicado pelo gestor ou venda do 1º pedido cancelada — migração 032 (seção 15-A) | Silvio Amaral |
| 1.30 | 22/10/2026 | Aba **Protocolos**: fim do modo teste; **reenvio por exceção** (REPROTOCOLAR); **Liberar** vale na hora; filtros NF/cliente valem também para as aptas — migração 020 (seção 15-A) | Silvio Amaral |
| 1.29 | 22/10/2026 | Aba **Protocolos**: **confirmação de leitura** como ciência pelo e-mail de notificação, **lembrete** só sem nenhuma confirmação, **modo teste** de e-mail — migração 019 (seção 15-A) | Silvio Amaral |
| 1.28 | 22/10/2026 | Aba **Protocolos**: **aprovação** do protocolo automático (rascunho às 09h, editar, reter com motivo, aprovar/não enviar) e **retenção manual** com motivo — migração 018 (seção 15-A) | Silvio Amaral |
| 1.27 | 22/10/2026 | Aba **Protocolos**: nota com erro de emissão aparece no quadro de aptas como **SEGURADA** (antes sumia da aba) — migração 017 (seção 15-A) | Silvio Amaral |
| 1.26 | 20/10/2026 | Aba **Protocolos**: rodada da fila de complementares (e do botão ↻ Atualizar aptas) passa de 30 para **15 min** (dias úteis 09h–17h: minutos 05, 20, 35 e 50) | Silvio Amaral |
| 1.25 | 20/10/2026 | Aba **Protocolos**: botão **↻ Atualizar aptas agora** (pedido atendido pela rotina do Mac na rodada da fila; tela acompanha e recarrega) — migração 016 (seção 15-A) | Silvio Amaral |
| 1.24 | 20/10/2026 | Aba **Protocolos**: **2ª via** dos PDFs dos protocolos 001–011 no padrão atual (SUFRAMA em vermelho, razão social), original enviado preservado; botão 📄 abre a 2ª via; evento no histórico (seção 15-A) | Silvio Amaral |
| 1.23 | 20/10/2026 | Aba **Protocolos**: venda para **área de SUFRAMA em vermelho** (cliente com inscrição SUFRAMA no cadastro) nas aptas, no detalhe e no PDF do protocolo — sugestão do Faturamento (seção 15-A) | Silvio Amaral |
| 1.22 | 20/10/2026 | Aba **Protocolos**, etapas 2 e 3: quadro de notas aptas (só Controladoria e Faturamento), retenção automática de bonificação sem faturamento do grupo, protocolo complementar sob demanda pela fila (agendável, cancelável), cliente pela razão social; aba e envio ao time LOG liberados automaticamente em 03/11/2026 (seção 15-A) | Silvio Amaral |
| 1.21 | 20/10/2026 | Aba **Protocolos** (central on-line dos protocolos de expedição, etapa 1): só notas já liberadas; cancelada/devolvida não aparece; ciência da LOG com histórico; homologação = aba só para Controladoria e Faturamento e e-mails só ao Fiscal; protocolo automático às 09h (seção 15-A) | Silvio Amaral |
| 1.20 | 20/10/2026 | Venda à ordem: mãe com **100% remetido** fica com a data da última remessa (entrega no GFE ou, sem ela, a emissão da remessa — fonte "Emissão da última remessa"), na frente do Financeiro; situação Concluída e Entregue = Σ remessas; fora do realizado do previsto × realizado (caso QCOMPRA 280558: FIN 02/10 × remessa 280674 de 05/10) (seção 8) | Silvio Amaral |
| 1.19 | 14/10/2026 | Prazo do romaneio de 7 para **9 dias úteis**, medido no GFE (emissão → romaneio, jul–set/2026: mediana 4, 90% até 9); nota de rodapé explicando o prazo na tela e no informe; informe semanal ganha a seção 2 (previsão de entrega), sem a expressão "anomalia grave" (seções 7.1 e 7.3) | Silvio Amaral |
| 1.18 | 14/10/2026 | Previsão de entrega no Dash: resumo "sem previsão ou previsão superada", 6 cards-filtro, previsto × realizado por mês e por transportadora (só entrega real; previsão anterior à emissão = inválida); anomalia grave = sem romaneio > 7 dias úteis (⚠ + moldura); roteirizado sem previsão passa a vermelho (seções 7.1 e 7.3) | Silvio Amaral |
| 1.17 | 14/10/2026 | Status roteirização: texto abreviado na tela e cor por alerta (verde OK · laranja atenção: previsão > 45 dias da emissão ou sem previsão · vermelho anomalia: previsão vencida ou sem romaneio > 7 dias); Excel com alerta e motivo (seção 7.1) | Silvio Amaral |
| 1.16 | 14/10/2026 | Coluna **Status roteirização** no início do plano de ação: romaneio do GFE (GW1 → GWN) + previsão (GWU_DTPENT); NF-mãe de venda à ordem pelo romaneio da remessa; Excel com STATUS ROTEIRIZAÇÃO e ROMANEIO (seção 7.1, migração 011) | Silvio Amaral |
