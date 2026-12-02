-- =====================================================================================================
-- Protocolo on-line — migração 030 (02/12/2026) · VENDA × BONIFICAÇÃO: APRIMORAMENTOS (pedido do Silvio)
-- Projeto: precificacao-app-2026 (ref dzxekwdpktvishdsmiep). Rodar UMA vez, DEPOIS da 029. Idempotente.
--
--  (A) Bonificação aprovada só libera a venda quando a NF de bonificação estiver AUTORIZADA (DANFE) — antes bastava C5_XAPRSTA='A'.
--      Enquanto a NF não sai, a venda continua retida: "aprovada — aguardando NF de bonificação". Regra (rotina), sem parâmetro.
--  (D) Validade: pedido de bonificação com mais de 30 dias de emissão deixa de reter a venda — BONIF_VALIDADE_DIAS.
--  (1) Posição diária ao gerente (dias úteis, a partir das 09h, Cc LOG) passa a trazer também as vendas com bonificação
--      REPROVADA, até o Fiscal clicar em Liberar ou a venda ser cancelada — BONIF_POSICAO_REPROVADAS.
--  (2) Fiscal em cópia no aviso de reprovada e na posição diária quando houver reprovada (é ele quem clica em Liberar) —
--      BONIF_FISCAL_CC.
--  (B) Pedido de bonificação lançado DEPOIS que a venda já saiu em protocolo, com a nota ainda sem entrega: comunicado ao time
--      LOG para SEGURAR a expedição; depois, "PODE EXPEDIR junto com a NF de bonificação" (NF autorizada) ou o desfecho
--      (reprovada → consultar o Comercial; cancelada/vencida → segue normal) — BONIF_POS_PROTOCOLO. Controle: prot_bonif_pos_prot.
-- Comunicados novos/alterados NASCEM DESLIGADOS ('NAO') até as prévias em PDF serem aprovadas.
-- Nada volta ao Protheus (somente leitura).
-- =====================================================================================================

insert into prot_parametro (chave, texto, descricao) values
  ('BONIF_VALIDADE_DIAS', '30',
   'Venda × bonificação: pedido de bonificação com mais de N dias de emissão deixa de reter a venda (Silvio 02/12/2026)'),
  ('BONIF_POSICAO_REPROVADAS', 'NAO',
   'SIM = a posição diária ao gerente inclui as vendas com bonificação REPROVADA (até Liberar/cancelar)'),
  ('BONIF_FISCAL_CC', 'NAO',
   'SIM = Fiscal (DESTINO_FISCAL) em cópia no aviso de reprovada e na posição diária com reprovada'),
  ('BONIF_POS_PROTOCOLO', 'NAO',
   'SIM = comunicado à LOG quando entra pedido de bonificação depois que a venda já saiu em protocolo (segurar / pode expedir)')
on conflict (chave) do nothing;

create table if not exists prot_bonif_pos_prot (
  filial        text not null,
  serie         text not null,
  doc           text not null,              -- NF de venda já protocolada
  pedido        text not null,              -- pedido de bonificação lançado depois do protocolo
  protocolo     text,
  data_protocolo date,
  cliente       text,
  cli_cod       text,
  cli_loja      text,
  valor         numeric,
  pedido_emissao date,
  pedido_valor  numeric,
  status        text,                       -- PENDENTE | AGUARDA_NF | REPROVADA | APROVADA | CANCELADA | VENCIDA | ENTREGUE
  nf_bonif      text,
  detectado_em  timestamptz not null default now(),
  avisado_em    timestamptz,                -- comunicado SEGURAR à LOG
  desfecho      text,                       -- PODE_EXPEDIR | REPROVADA | CANCELADA | VENCIDA | ENTREGUE
  desfecho_em   timestamptz,
  avisado_desfecho_em timestamptz,
  atualizado_em timestamptz not null default now(),
  primary key (filial, serie, doc, pedido)
);
alter table prot_bonif_pos_prot enable row level security;
revoke all on prot_bonif_pos_prot from anon, authenticated;      -- só a rotina (chave de serviço) lê e grava

-- conferência
select (select count(*) from prot_parametro where chave in ('BONIF_VALIDADE_DIAS','BONIF_POSICAO_REPROVADAS','BONIF_FISCAL_CC','BONIF_POS_PROTOCOLO')) as parametros_4,
       (select relrowsecurity from pg_class where relname = 'prot_bonif_pos_prot') as rls_pos_prot;
