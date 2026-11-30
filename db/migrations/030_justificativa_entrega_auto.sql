-- =====================================================================================================
-- Dashboard Fat & LOG — migração 030 (27/11/2026) · JUSTIFICATIVA DESATUALIZADA → "ENTREGA REALIZADA" AUTOMÁTICO
-- Projeto: precificacao-app-2026 (ref dzxekwdpktvishdsmiep). Rodar UMA vez no SQL Editor, DEPOIS da 029.
-- Idempotente: pode rodar de novo (só mexe em linha cuja NF já está ENTREGUE e a justificativa ainda não é ENTREGA_REALIZADA).
--
-- Pedido do Silvio (27/11/2026): "Se a LOG informar NFS sem entrega, mas já tem data de entrega no TOTVS e o dash já
-- mostra isso, o status está desatualizado; então o app tem que mudar o status automaticamente para ENTREGUE e deixar
-- o rastro."
--   • Regra: NF com status ENTREGUE e data de entrega no cache do dash (vinda do Protheus: FIN / GFE / BAIXA) e
--     justificativa diferente de ENTREGA_REALIZADA → justificativa vira ENTREGA_REALIZADA.
--   • Rastro: o gatilho da 006 grava no histórico imutável o ANTES (justificativa da LOG) e o DEPOIS; "quem" = o texto
--     da regra automática com a data e a origem da entrega (o carimbo da 006 só troca por e-mail de usuário logado).
--   • DEVOLVIDA_TOTAL / DEVOLVIDA_PARCIAL / CANCELADA não entram (o status não é ENTREGUE).
--   • Roda: agora (abaixo, uma vez) e depois de cada carga do ETL (etl/refresh_dash.py → rpc dash_just_entrega_auto).
-- Nada volta ao Protheus (base SOMENTE LEITURA).
-- =====================================================================================================

create or replace function dash_just_entrega_auto() returns integer
language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  update dash_justificativa_logistica l set
    justificativa = 'ENTREGA_REALIZADA',
    complemento   = null,
    usuario       = 'automático — entrega registrada no TOTVS em ' || to_char(s.dt_entrega, 'DD/MM/YYYY')
                    || ' (origem ' || case coalesce(s.dt_entrega_origem, '')
                                        when 'FIN'   then 'Financeiro'
                                        when 'GFE'   then 'GFE'
                                        when 'BAIXA' then 'título quitado'
                                        else coalesce(nullif(s.dt_entrega_origem, ''), 'Protheus') end || ')',
    updated_at    = now()
  from dash_nf_saida s
  where s.filial = l.filial and s.nf = l.nf and s.serie = l.serie
    and s.status = 'ENTREGUE'
    and s.dt_entrega is not null
    and l.justificativa is distinct from 'ENTREGA_REALIZADA';
  get diagnostics n = row_count;
  return n;
end $$;

revoke execute on function dash_just_entrega_auto() from public, anon, authenticated;
grant execute on function dash_just_entrega_auto() to service_role;

-- aplica já nas justificativas que estão desatualizadas hoje
select dash_just_entrega_auto() as justificativas_atualizadas;
