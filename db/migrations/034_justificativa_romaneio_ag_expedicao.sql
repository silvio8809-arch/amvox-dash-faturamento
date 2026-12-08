-- =====================================================================================================
-- Dashboard Fat & LOG — migração 034 (04/12/2026) · ROMANEIO = A LOG TEM A NOTA → "AG.EXPEDIÇÃO" AUTOMÁTICO
-- Projeto: precificacao-app-2026 (ref dzxekwdpktvishdsmiep). Rodar UMA vez no SQL Editor. Idempotente. Substitui a função da 033.
--
-- Decisões do Silvio (04/12/2026, respostas 1 e 2):
--   1. "AG. EXPEDIÇÃO = JÁ EXISTE ROMANEIO; AG. ROMANEIO = a nota está emitida, mas ainda não foi providenciado o romaneio com a
--      programação de expedição."
--   2. "Romaneio feito, sim, prova que a LOG tem a nota." → o cenário 2 deixa de exigir o aceite do protocolo.
-- Regras da função (rodam depois de cada carga do ETL — etl/refresh_dash.py → rpc dash_just_expedicao_auto; dentro do banco, zero tráfego):
--   (a) SEM justificativa + previsão de entrega do romaneio FRUSTRADA (há romaneio, previsão ≥ emissão e < hoje), sem entrega, não
--       cancelada, emissão ≥ 01/07/2026 → AG_EXPEDICAO. (Antes, na 033, exigia também protocolo aceito pela LOG.)
--   (b) Justificativa AG_ROMANEIO e a nota GANHOU romaneio → AG_EXPEDICAO (a nota saiu do "aguardando romaneio").
--   • Responsável e Observações são mantidos; o gatilho da 006 grava antes × depois no histórico; "quem" = texto da regra.
--   • Liga/desliga: prot_parametro JUST_AUTO_AG_EXPEDICAO (continua NAO até o Silvio mandar ligar).
-- Nada volta ao Protheus (base SOMENTE LEITURA).
-- =====================================================================================================

update prot_parametro
   set descricao = 'SIM = depois de cada carga do dash: (a) nota SEM justificativa com previsão de entrega do romaneio FRUSTRADA e (b) nota em AG.ROMANEIO que ganhou romaneio recebem AG.EXPEDIÇÃO automático (romaneio = a LOG tem a nota). Emissão ≥ 01/07/2026. Migrações 033/034, Silvio 04/12/2026',
       atualizado_em = now()
 where chave = 'JUST_AUTO_AG_EXPEDICAO';

create or replace function dash_just_expedicao_auto() returns integer
language plpgsql security definer set search_path = public as $$
declare n1 integer; n2 integer;
begin
  if upper(coalesce((select texto from prot_parametro where chave = 'JUST_AUTO_AG_EXPEDICAO'), 'NAO')) <> 'SIM' then
    return 0;
  end if;
  -- (a) sem justificativa + previsão frustrada
  with cand as (
    select s.filial, s.nf, s.serie, s.romaneio
      from dash_nf_saida s
      left join dash_justificativa_logistica l on l.filial = s.filial and l.nf = s.nf and l.serie = s.serie
     where s.faixa_entrega is not null and s.dt_entrega is null and s.dt_cancelamento is null
       and s.emissao >= date '2026-07-01'
       and s.romaneio is not null and s.romaneio_prevista is not null
       and s.romaneio_prevista >= s.emissao and s.romaneio_prevista < current_date
       and l.justificativa is null)
  insert into dash_justificativa_logistica as l (filial, nf, serie, justificativa, complemento, usuario, updated_at)
  select c.filial, c.nf, c.serie, 'AG_EXPEDICAO', null,
         'AUTOMÁTICO — previsão de entrega frustrada; romaneio ' || c.romaneio || ' (a LOG tem a nota)', now()
    from cand c
  on conflict (filial, nf, serie) do update
     set justificativa = excluded.justificativa, usuario = excluded.usuario, updated_at = now()
   where l.justificativa is null;
  get diagnostics n1 = row_count;
  -- (b) AG.ROMANEIO que ganhou romaneio
  update dash_justificativa_logistica l
     set justificativa = 'AG_EXPEDICAO', complemento = null,
         usuario = 'AUTOMÁTICO — saiu de AG.ROMANEIO: romaneio ' || s.romaneio || ' no GFE', updated_at = now()
    from dash_nf_saida s
   where s.filial = l.filial and s.nf = l.nf and s.serie = l.serie
     and l.justificativa = 'AG_ROMANEIO'
     and s.romaneio is not null and s.dt_entrega is null and s.dt_cancelamento is null
     and s.emissao >= date '2026-07-01';
  get diagnostics n2 = row_count;
  return n1 + n2;
end $$;

revoke execute on function dash_just_expedicao_auto() from public, anon, authenticated;
grant execute on function dash_just_expedicao_auto() to service_role;

-- Conferência: função recriada e a chave segue NAO (nada troca até o Silvio mandar ligar)
select proname from pg_proc where proname = 'dash_just_expedicao_auto';
select chave, texto from prot_parametro where chave = 'JUST_AUTO_AG_EXPEDICAO';
