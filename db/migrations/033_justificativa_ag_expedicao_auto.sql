-- =====================================================================================================
-- Dashboard Fat & LOG — migração 033 (04/12/2026) · SEM JUSTIFICATIVA → "AG.EXPEDIÇÃO" AUTOMÁTICO (cenário 2)
-- Projeto: precificacao-app-2026 (ref dzxekwdpktvishdsmiep). Rodar UMA vez no SQL Editor. Idempotente (função + parâmetro).
--
-- Pedido do Silvio (04/12/2026): "Notas com status com previsão de entrega FRUSTRADA, para qualquer UF de destino, com
-- Protocolo ACEITO PELA LOG, que ainda estejam sem justificativa devemos atribuir justificativa automática para AG. EXPEDIÇÃO.
-- (O Select deve considerar apenas notas emitidas a partir de 01/07/2026)"
--   • Previsão FRUSTRADA = a mesma régua do dash (alerta "Previsão superada"): há romaneio no GFE, a previsão de entrega é
--     válida (não é anterior à emissão) e já passou (romaneio_prevista < hoje). Nota ainda sem data de entrega e não cancelada.
--   • Protocolo ACEITO PELA LOG = mesma régua da coluna Protocolo (migração 031): protocolo mais recente da nota, ENVIADO ao time
--     LOG (DESTINO_LOG), depois de ACEITE_LOG_DESDE, com aceite/ciência de alguém do time LOG.
--   • Sem justificativa = sem linha no plano de ação ou com a justificativa em branco (responsável/observações são mantidos).
--   • Emissão a partir de 01/07/2026 (corte padrão dos alertas — legado fora).
--   • Rastro: o gatilho da 006 grava INCLUIU/ALTEROU no histórico; "quem" = texto da regra automática + nº do protocolo.
--   • Liga/desliga: prot_parametro JUST_AUTO_AG_EXPEDICAO (nasce NAO — só troca depois de o Silvio aprovar).
--   • Roda depois de cada carga do ETL (etl/refresh_dash.py → rpc dash_just_expedicao_auto), dentro do banco: zero tráfego.
-- Nada volta ao Protheus (base SOMENTE LEITURA).
-- =====================================================================================================

insert into prot_parametro (chave, texto, descricao) values
  ('JUST_AUTO_AG_EXPEDICAO', 'NAO',
   'SIM = nota SEM justificativa, com previsão de entrega do romaneio FRUSTRADA (superada) e protocolo ACEITO pela LOG, emitida a partir de 01/07/2026, recebe AG.EXPEDIÇÃO automático depois de cada carga do dash (migração 033, Silvio 04/12/2026)')
on conflict (chave) do nothing;

create or replace function dash_just_expedicao_auto() returns integer
language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  if upper(coalesce((select texto from prot_parametro where chave = 'JUST_AUTO_AG_EXPEDICAO'), 'NAO')) <> 'SIM' then
    return 0;
  end if;
  with lg as (select unnest(string_to_array(lower(replace(coalesce((select texto from prot_parametro where chave = 'DESTINO_LOG'), ''), ' ', '')), ';')) as email),
  desde as (select coalesce((select texto::timestamptz from prot_parametro where chave = 'ACEITE_LOG_DESDE'), '-infinity'::timestamptz) as d),
  cand as (
    select s.filial, s.nf, s.serie
      from dash_nf_saida s
      left join dash_justificativa_logistica l on l.filial = s.filial and l.nf = s.nf and l.serie = s.serie
     where s.faixa_entrega is not null and s.dt_entrega is null and s.dt_cancelamento is null
       and s.emissao >= date '2026-07-01'
       and s.romaneio is not null and s.romaneio_prevista is not null
       and s.romaneio_prevista >= s.emissao and s.romaneio_prevista < current_date
       and l.justificativa is null),
  ult as (
    select distinct on (n.filial, n.serie, n.doc) n.filial, n.serie, n.doc, n.protocolo
      from exped_protocolo_nf n
      join cand c on c.filial = n.filial and c.serie = n.serie and c.nf = n.doc
      join prot_protocolo p on p.numero = n.protocolo and p.situacao = 'ENVIADO'
     order by n.filial, n.serie, n.doc, n.data_protocolo desc, n.protocolo desc),
  ok as (
    select u.filial, u.serie, u.doc, u.protocolo
      from ult u join prot_protocolo p on p.numero = u.protocolo
     where p.enviado_em >= (select d from desde)
       and exists (select 1 from lg where lg.email <> '' and lower(coalesce(p.destinatarios, '')) like '%' || lg.email || '%')
       and exists (select 1 from prot_evento e
                    where e.numero = u.protocolo and e.acao in ('ACEITE', 'ACEITE_PARCIAL', 'CIENCIA', 'CIENCIA_EMAIL')
                      and lower(coalesce(e.usuario, '')) in (select email from lg where email <> '')))
  insert into dash_justificativa_logistica as l (filial, nf, serie, justificativa, complemento, usuario, updated_at)
  select ok.filial, ok.doc, ok.serie, 'AG_EXPEDICAO', null,
         'AUTOMÁTICO — previsão de entrega frustrada e protocolo ' || ok.protocolo || ' aceito pela LOG', now()
    from ok
  on conflict (filial, nf, serie) do update
     set justificativa = excluded.justificativa, usuario = excluded.usuario, updated_at = now()
   where l.justificativa is null;
  get diagnostics n = row_count;
  return n;
end $$;

revoke execute on function dash_just_expedicao_auto() from public, anon, authenticated;
grant execute on function dash_just_expedicao_auto() to service_role;

-- Conferência: a função existe e o parâmetro nasceu NAO (não troca nada até virar SIM)
select proname from pg_proc where proname = 'dash_just_expedicao_auto';
select chave, texto from prot_parametro where chave = 'JUST_AUTO_AG_EXPEDICAO';
