-- =====================================================================================================
-- Dashboard Fat & LOG — migração 036 (11/12/2026) · OCORRÊNCIA DO TOTVS NA FILA (atraso / devolução)
-- Projeto: precificacao-app-2026 (ref dzxekwdpktvishdsmiep). Rodar UMA vez. Idempotente. NÃO apaga nada.
--
-- Pedido da Logística (Larissa, e-mail "SUGESTÃO DE MELHORIA - BI FATURAMENTO", 11/12/2026; Silvio: "se tiver como, pode
-- fazer"): mostrar no BI as ocorrências de atraso / devolução que a LOG registra no TOTVS (tela "Registrar Atraso" do GFE,
-- que o SFA também mostra).
--
-- Onde está no Protheus (conferido no dicionário em 11/12/2026, somente leitura):
--   GWU010.GWU_XMOTAT  "Motivo do Atraso" (C 30, consulta F3 = tabela genérica WU da SX5)
--   GWU010.GWU_XOBS    "Observação do atraso" (memo → varbinary no banco)
--   SX5 tabela WU      01 CLIENTE MUDOU ENDEREÇO · 02 ROTA ITINERANTE · 03 QUESTÕES FINANCEIRAS · 04 CARGA FOI RETIDA · 05 OUTROS
--   Pedido de devolução também entra por essa tela, como motivo 05 + observação (ex.: "SOLICITADO DEVOLUÇÃO").
--   118 notas com ocorrência em 11/12/2026 (1 trecho por nota). A tela do TOTVS não grava data nem usuário do registro.
--
-- Tabela PEQUENA e separada (só as notas COM ocorrência) — regra dura de tráfego: pôr as colunas na dash_nf_saida mudaria
-- o "hash" das 22 mil notas e todo navegador baixaria a base inteira de novo. Escrita SÓ pelo ETL (refresh_dash.py, MANIFESTO).
-- =====================================================================================================

create table if not exists dash_nf_ocorrencia (
  filial      text not null,
  nf          text not null,
  serie       text not null,
  emissao     date,                    -- emissão da NF (varredura de órfãs do ETL usa a janela por esta data)
  motivo_cod  text,                    -- GWU_XMOTAT (01..05)
  motivo      text,                    -- descrição da tabela WU da SX5
  observacao  text,                    -- GWU_XOBS
  updated_at  timestamptz not null default now(),
  primary key (filial, nf, serie)
);
create index if not exists ix_dash_nf_ocorrencia_upd on dash_nf_ocorrencia (updated_at);

alter table dash_nf_ocorrencia enable row level security;
drop policy if exists "dash_nf_ocorrencia leitura autenticada" on dash_nf_ocorrencia;
create policy "dash_nf_ocorrencia leitura autenticada"
  on dash_nf_ocorrencia for select to authenticated using (true);
-- trava por aplicativo (db/app_precos/006): só quem tem o Dash
drop policy if exists app_trava on dash_nf_ocorrencia;
create policy app_trava on dash_nf_ocorrencia as restrictive for all to authenticated
  using ((select public.tem_app('dash'))) with check ((select public.tem_app('dash')));

-- Conferência: tabela criada e vazia (o ETL das próximas rodadas carrega)
select (select count(*) from dash_nf_ocorrencia)                                              as linhas_0,
       (select count(*) from pg_policies where tablename = 'dash_nf_ocorrencia')               as politicas_2;
