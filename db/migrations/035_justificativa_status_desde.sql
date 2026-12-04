-- =====================================================================================================
-- Dashboard Fat & LOG — migração 035 (04/12/2026) · "NO STATUS DESDE" (tempo da nota na justificativa ATUAL)
-- Projeto: precificacao-app-2026 (ref dzxekwdpktvishdsmiep). Rodar UMA vez. Idempotente. NÃO apaga nada.
--
-- Pedido do Silvio (04/12/2026, sessão de alertas THOR): a fila "Notas sem data de entrega" mostra desde quando a nota
-- está na justificativa atual do plano de ação + DIAS ÚTEIS desde então. As cobranças THOR de quarta passam a usar o
-- tempo NO STATUS (EM ROTA > 35, AG.CANCELAMENTO > 7, tratativas > 10, FAT. TRANSPORTADOR > 3 dias úteis).
--
-- Regras:
--   1. "Desde" = início do trecho contínuo na justificativa atual. Mudar só responsável / prazo / observações / anexo NÃO
--      reinicia. Excluir o plano e incluir de novo reinicia.
--   2. AGENDAMENTO = AG_EXPEDICAO (mesmo status antes da padronização de 27/11).
--   3. A PADRONIZAÇÃO DA LISTA (028 e o ajuste 029, 27/11/2026) só trocou o NOME da justificativa — não reinicia a contagem
--      (sem isso, todas as notas classificadas antes de 27/11 apareceriam "desde 27/11").
--   4. Dias úteis = mesmo calendário do dash (.claude/scripts/dias_uteis.py e diasUteisDesde() da tela): sem sábado, domingo
--      e feriados nacionais e de Camaçari (fixos + Carnaval seg/ter, Sexta-feira Santa, Corpus Christi). Conta os dias úteis
--      DEPOIS do dia de entrada até hoje (entrou ontem, dia útil = 1). Fuso America/Bahia.
--   5. Tráfego (regra dura): a data fica GRAVADA na própria linha do plano (coluna status_desde, mantida por gatilho) — a
--      tela já lê essa tabela; nada do histórico é baixado no navegador.
--
-- Para as rotinas (THOR): view dash_justificativa_status → filial, nf, serie, justificativa, status_desde,
--                         status_desde_dia, dias_uteis_no_status · função dash_dias_uteis(de date, ate date).
-- =====================================================================================================

-- 1) Coluna ---------------------------------------------------------------------------------------------------------
alter table dash_justificativa_logistica add column if not exists status_desde timestamptz;

-- 2) Calendário de dias úteis (espelho de dias_uteis.py) -------------------------------------------------------------
create or replace function dash_pascoa(p_ano integer) returns date
language plpgsql immutable as $$
declare a int; b int; c int; d int; e int; f int; g int; h int; i int; k int; l int; m int;
begin
  a := p_ano % 19; b := p_ano / 100; c := p_ano % 100; d := b / 4; e := b % 4;
  f := (b + 8) / 25; g := (b - f + 1) / 3; h := (19 * a + b - d - g + 15) % 30;
  i := c / 4; k := c % 4; l := (32 + 2 * e + 2 * i - h - k) % 7; m := (a + 11 * h + 22 * l) / 451;
  return make_date(p_ano, (h + l - 7 * m + 114) / 31, ((h + l - 7 * m + 114) % 31) + 1);
end $$;

create or replace function dash_dia_util(p_dia date) returns boolean
language sql immutable as $$
  select extract(isodow from p_dia) < 6
     and to_char(p_dia, 'MM-DD') not in ('01-01','04-21','05-01','09-07','10-12','11-02','11-15','11-20','12-25',   -- nacionais
                                        '01-07','06-24','07-02','09-28')                                          -- Camaçari
     and p_dia not in (dash_pascoa(extract(year from p_dia)::int) - 48,      -- Carnaval (segunda)
                       dash_pascoa(extract(year from p_dia)::int) - 47,      -- Carnaval (terça)
                       dash_pascoa(extract(year from p_dia)::int) - 2,       -- Sexta-feira Santa
                       dash_pascoa(extract(year from p_dia)::int) + 60)      -- Corpus Christi
$$;

-- dias úteis DEPOIS de p_de até p_ate (inclusive) — mesma conta de diasUteisDesde() da tela
create or replace function dash_dias_uteis(p_de date, p_ate date) returns integer
language sql stable as $$
  select case when p_de is null or p_ate is null then null
              else (select count(*)::int from generate_series(p_de + 1, p_ate, interval '1 day') g where dash_dia_util(g::date)) end
$$;

-- 3) Status normalizado (AGENDAMENTO = AG_EXPEDICAO) ------------------------------------------------------------------
create or replace function dash_just_status_norm(p text) returns text
language sql immutable as $$ select case when p = 'AGENDAMENTO' then 'AG_EXPEDICAO' else p end $$;

-- 4) Carga inicial pelo histórico (ANTES de ligar o gatilho) ------------------------------------------------------------
--    Não mexe em justificativa/usuário/updated_at: o carimbo da 009 mantém quem/quando e o histórico não ganha linha.
with h as (
  select filial, nf, serie, id, em, acao, usuario,
         case when acao = 'EXCLUIU' then null else dash_just_status_norm(justificativa) end as cur
    from dash_justificativa_hist
), h2 as (
  select h.*, lag(cur) over (partition by filial, nf, serie order by id) as prev from h
), ini as (
  select filial, nf, serie, max(em) as desde
    from h2
   where cur is not null
     and (acao = 'INCLUIU' or prev is distinct from cur)
     and not (acao = 'ALTEROU' and prev is not null and usuario like 'padronização da lista%')    -- regra 3
   group by filial, nf, serie
)
update dash_justificativa_logistica l
   set status_desde = coalesce((select i.desde from ini i where i.filial = l.filial and i.nf = l.nf and i.serie = l.serie),
                               l.updated_at)
 where l.justificativa is not null
   and l.status_desde is null;

-- 5) Gatilho: daqui em diante o banco mantém a data sozinho ------------------------------------------------------------
create or replace function dash_just_status_desde() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.justificativa is null then
    new.status_desde := null;
  elsif tg_op = 'INSERT' or old.justificativa is null
        or dash_just_status_norm(new.justificativa) is distinct from dash_just_status_norm(old.justificativa) then
    new.status_desde := now();                       -- entrou na justificativa agora
  else
    new.status_desde := old.status_desde;            -- mesma justificativa: a tela não consegue mexer na data
  end if;
  return new;
end $$;

drop trigger if exists trg_dash_just_status_desde on dash_justificativa_logistica;
create trigger trg_dash_just_status_desde
  before insert or update on dash_justificativa_logistica
  for each row execute function dash_just_status_desde();

-- 6) View para as rotinas (THOR) e consultas ---------------------------------------------------------------------------
create or replace view dash_justificativa_status with (security_invoker = true) as
select l.filial, l.nf, l.serie, l.justificativa, l.status_desde,
       (l.status_desde at time zone 'America/Bahia')::date                                         as status_desde_dia,
       dash_dias_uteis((l.status_desde at time zone 'America/Bahia')::date,
                       (now() at time zone 'America/Bahia')::date)                                  as dias_uteis_no_status
  from dash_justificativa_logistica l
 where l.justificativa is not null;
grant select on dash_justificativa_status to authenticated;

-- Conferência (simulação de 04/12/2026 pelo histórico: 236 notas com justificativa, nenhuma sem data;
-- maiores tempos: AG.TRAT. COMERCIAL 45 d.ú., FAT. TRANSPORTADOR 45, ENTREGA REALIZADA 43, NFS NÃO ENVIADA 42)
select justificativa,
       count(*)                                         as notas,
       count(*) filter (where status_desde is null)     as sem_data_0,
       min(dias_uteis_no_status)                        as min_du,
       max(dias_uteis_no_status)                        as max_du,
       (select dash_dias_uteis(date '2026-11-27', date '2026-12-04')) as teste_calendario_5
  from dash_justificativa_status
 group by justificativa
 order by notas desc;
