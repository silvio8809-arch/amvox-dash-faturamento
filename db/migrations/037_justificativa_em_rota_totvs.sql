-- =====================================================================================================
-- Dashboard Fat & LOG — migração 037 (11/12/2026) · OCORRÊNCIA "ROTA ITINERANTE" NO TOTVS → "EM ROTA DE ENTREGA" AUTOMÁTICO
-- Projeto: precificacao-app-2026 (ref dzxekwdpktvishdsmiep). Rodar UMA vez no SQL Editor. Idempotente. NÃO apaga nada.
--
-- Pedido do Silvio (11/12/2026): "Atualizar o status automático no app dash fat e log, para EM ROTA, quando o sub status no
-- TOTVS for esse" — sub status = ocorrência que a LOG registra no GFE, tela "Registrar Atraso" (migração 036, dash_nf_ocorrencia),
-- motivo 02 ATRASO - ROTA ITINERANTE.
--
-- Regra da função (roda depois de cada carga do ETL — etl/refresh_dash.py → rpc dash_just_em_rota_totvs; dentro do banco, zero tráfego):
--   • nota da fila sem entrega (sem data de entrega, não cancelada), emissão ≥ 01/07/2026 (corte padrão da fila),
--     com ocorrência TOTVS motivo 02 (ROTA ITINERANTE)
--   • e justificativa ATUAL = vazia, AG.ROMANEIO ou AG.EXPEDIÇÃO (status ANTES da rota) → EM_ROTA_ENTREGA.
--     Os demais status (FAT. TRANSPORTADOR, AG.CANCELAMENTO, NFS NÃO ENVIADA, tratativas, agendamento…) são outro problema e
--     NÃO são trocados (decisão de borda do Claude, documentada; o Silvio pode ampliar).
--   • UMA vez por nota: se a regra já trocou esta NF antes (rastro no histórico), não troca de novo — a LOG pode mudar o status
--     depois sem a regra "desfazer" a cada 15 min.
--   • Responsável e Observações são mantidos; complemento limpo; o gatilho da 006 grava antes × depois no histórico;
--     "quem" = texto da regra. Roda ANTES da regra de AG.EXPEDIÇÃO (034), que só pega nota ainda sem justificativa.
--   • Liga/desliga: prot_parametro JUST_AUTO_EM_ROTA_TOTVS — nasce SIM (ordem direta do Silvio; não dispara e-mail).
-- Nada volta ao Protheus (base SOMENTE LEITURA).
-- =====================================================================================================

insert into prot_parametro (chave, texto, descricao) values
  ('JUST_AUTO_EM_ROTA_TOTVS', 'SIM',
   'SIM = depois de cada carga do dash, nota sem entrega com ocorrência TOTVS "ROTA ITINERANTE" (GFE Registrar Atraso, motivo 02) e justificativa vazia, AG.ROMANEIO ou AG.EXPEDIÇÃO recebe EM ROTA DE ENTREGA automático (uma vez por nota). Emissão ≥ 01/07/2026. Migração 037, Silvio 11/12/2026')
on conflict (chave) do nothing;

create or replace function dash_just_em_rota_totvs() returns integer
language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  if upper(coalesce((select texto from prot_parametro where chave = 'JUST_AUTO_EM_ROTA_TOTVS'), 'NAO')) <> 'SIM' then
    return 0;
  end if;
  with cand as (
    select s.filial, s.nf, s.serie, o.motivo
      from dash_nf_saida s
      join dash_nf_ocorrencia o on o.filial = s.filial and o.nf = s.nf and o.serie = s.serie
      left join dash_justificativa_logistica l on l.filial = s.filial and l.nf = s.nf and l.serie = s.serie
     where s.faixa_entrega is not null and s.dt_entrega is null and s.dt_cancelamento is null
       and s.emissao >= date '2026-07-01'
       and trim(o.motivo_cod) = '02'
       and coalesce(l.justificativa, '') in ('', 'AG_ROMANEIO', 'AG_EXPEDICAO')
       and not exists (select 1 from dash_justificativa_hist h
                        where h.filial = s.filial and h.nf = s.nf and h.serie = s.serie
                          and h.usuario like 'AUTOMÁTICO — ocorrência TOTVS ROTA ITINERANTE%'))
  insert into dash_justificativa_logistica as l (filial, nf, serie, justificativa, complemento, usuario, updated_at)
  select c.filial, c.nf, c.serie, 'EM_ROTA_ENTREGA', null,
         'AUTOMÁTICO — ocorrência TOTVS ROTA ITINERANTE (GFE Registrar Atraso)', now()
    from cand c
  on conflict (filial, nf, serie) do update
     set justificativa = excluded.justificativa, complemento = null, usuario = excluded.usuario, updated_at = now()
   where coalesce(l.justificativa, '') in ('', 'AG_ROMANEIO', 'AG_EXPEDICAO');
  get diagnostics n = row_count;
  return n;
end $$;

revoke execute on function dash_just_em_rota_totvs() from public, anon, authenticated;
grant execute on function dash_just_em_rota_totvs() to service_role;

-- Conferência: função criada, chave SIM e as notas que a próxima carga do ETL vai trocar (hoje: 1 — NF 283157, R$ 7.786,00)
select proname from pg_proc where proname = 'dash_just_em_rota_totvs';
select chave, texto from prot_parametro where chave = 'JUST_AUTO_EM_ROTA_TOTVS';
select s.filial, s.nf, s.serie, s.emissao, s.valor_faturado, l.justificativa as justificativa_atual, o.motivo, o.observacao
  from dash_nf_saida s
  join dash_nf_ocorrencia o on o.filial = s.filial and o.nf = s.nf and o.serie = s.serie
  left join dash_justificativa_logistica l on l.filial = s.filial and l.nf = s.nf and l.serie = s.serie
 where s.faixa_entrega is not null and s.dt_entrega is null and s.dt_cancelamento is null
   and s.emissao >= date '2026-07-01' and trim(o.motivo_cod) = '02';
