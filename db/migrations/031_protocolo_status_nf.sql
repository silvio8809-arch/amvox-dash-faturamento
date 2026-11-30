-- =====================================================================================================
-- Dashboard Fat & LOG — migração 031 (30/11/2026) · PROTOCOLO E STATUS NA FILA "NOTAS SEM DATA DE ENTREGA"
-- Projeto: precificacao-app-2026 (ref dzxekwdpktvishdsmiep). Rodar UMA vez (independe da 030). Idempotente (só função).
--
-- Pedido (Silvio 30/11/2026): na fila de notas sem data de entrega, coluna com o NÚMERO DO PROTOCOLO de liberação para
-- expedição ao qual a NF está vinculada e o STATUS dele. As tabelas do protocolo não têm leitura direta: esta função aplica as
-- mesmas regras da aba Protocolos (prot_pode_ver / prot_nota_visivel). A situação de nota ainda SEM protocolo (apta, retida,
-- segurada, venda c/ bonificação pendente) só vai para Controladoria/Faturamento (emissores), como na aba.
-- Tráfego (regra dura 27/11/2026): a tela chama UMA vez por carga, só com as chaves das notas da fila (poucos KB).
-- Status (o último sobrepõe o anterior, mesma régua da aba):
--   REIMP_PENDENTE / REIMP_ENVIADA  — a LOG marcou esta NF no aceite parcial (reimpressão pendente / já reenviada pelo Fiscal)
--   ACEITO_LOG                      — aceite (botão ou confirmação de leitura) de alguém do time LOG
--   AGUARDANDO_LOG                  — enviado à LOG e sem aceite
--   SO_FISCAL                       — protocolo enviado só ao Fiscal / anterior ao aceite da LOG (ACEITE_LOG_DESDE)
-- =====================================================================================================

create or replace function public.prot_status_nf(p_chaves text[]) returns jsonb
language sql stable security definer set search_path = public as $$
  with lg as (select unnest(string_to_array(lower(replace(coalesce((select texto from prot_parametro where chave = 'DESTINO_LOG'), ''), ' ', '')), ';')) as email),
  desde as (select coalesce((select texto::timestamptz from prot_parametro where chave = 'ACEITE_LOG_DESDE'), '-infinity'::timestamptz) as d),
  ch as (select split_part(c, '|', 1) as filial, split_part(c, '|', 2) as serie, split_part(c, '|', 3) as doc from unnest(p_chaves) c),
  nf as (                                              -- protocolo mais recente da nota (reprotocolar = o último vale)
    select distinct on (n.filial, n.serie, n.doc) n.filial, n.serie, n.doc, n.protocolo, n.data_protocolo, n.situacao
      from exped_protocolo_nf n join ch on ch.filial = n.filial and ch.serie = n.serie and ch.doc = n.doc
      join prot_protocolo p on p.numero = n.protocolo and p.situacao = 'ENVIADO'
     order by n.filial, n.serie, n.doc, n.data_protocolo desc, n.protocolo desc),
  st as (
    select nf.*, p.enviado_em, p.destinatarios,
           exists (select 1 from lg where lg.email <> '' and lower(coalesce(p.destinatarios, '')) like '%' || lg.email || '%') as para_log,
           (select e.usuario from prot_evento e
             where e.numero = nf.protocolo and e.acao in ('ACEITE', 'ACEITE_PARCIAL', 'CIENCIA', 'CIENCIA_EMAIL')
               and lower(coalesce(e.usuario, '')) in (select email from lg where email <> '')
             order by e.em limit 1) as aceite_por,
           (select e.em from prot_evento e
             where e.numero = nf.protocolo and e.acao in ('ACEITE', 'ACEITE_PARCIAL', 'CIENCIA', 'CIENCIA_EMAIL')
               and lower(coalesce(e.usuario, '')) in (select email from lg where email <> '')
             order by e.em limit 1) as aceite_em,
           (select r from prot_reimpressao r
             where r.numero = nf.protocolo and r.filial = nf.filial and r.serie = nf.serie and r.doc = nf.doc and r.resolvida_em is null
             order by r.pedido_em desc limit 1) as reimp
      from nf join prot_protocolo p on p.numero = nf.protocolo
  )
  select case when not public.prot_pode_ver() then '[]'::jsonb else coalesce(jsonb_agg(x), '[]'::jsonb) end
  from (
    select jsonb_build_object('filial', s.filial, 'serie', s.serie, 'doc', s.doc, 'protocolo', s.protocolo, 'data', s.data_protocolo,
             'status', case when (s.reimp).id is not null and (s.reimp).enviada_em is null then 'REIMP_PENDENTE'
                            when (s.reimp).id is not null then 'REIMP_ENVIADA'
                            when not s.para_log or s.enviado_em < (select d from desde) then 'SO_FISCAL'
                            when s.aceite_por is not null then 'ACEITO_LOG'
                            else 'AGUARDANDO_LOG' end,
             'aceite_por', s.aceite_por, 'aceite_em', s.aceite_em, 'enviado_em', s.enviado_em) as x
      from st s
     where public.prot_nota_visivel(s.filial, s.serie, s.doc, s.situacao)
    union all
    -- nota ainda SEM protocolo: situação do quadro de aptas — só emissores (Controladoria/Faturamento), como na aba
    select jsonb_build_object('filial', a.filial, 'serie', a.serie, 'doc', a.doc, 'protocolo', null, 'status', 'SEM_PROTOCOLO',
             'apta', a.situacao, 'motivo', a.motivo)
      from prot_apta a join ch on ch.filial = a.filial and ch.serie = a.serie and ch.doc = a.doc
     where public.prot_e_emissor() and not exists (select 1 from nf where nf.filial = a.filial and nf.serie = a.serie and nf.doc = a.doc)
  ) t
$$;
revoke execute on function public.prot_status_nf(text[]) from public, anon;
grant execute on function public.prot_status_nf(text[]) to authenticated;

-- Conferência (como administrador do banco: prot_pode_ver() devolve falso sem usuário logado → mostra a função criada)
select proname, pg_get_function_identity_arguments(oid) as args from pg_proc where proname = 'prot_status_nf';
