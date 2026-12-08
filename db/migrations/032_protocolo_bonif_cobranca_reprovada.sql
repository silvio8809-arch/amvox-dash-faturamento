-- =====================================================================================================
-- Protocolo on-line — migração 032 (02/12/2026) · COBRANÇA DAS VENDAS RETIDAS POR BONIFICAÇÃO REPROVADA (pedido do Silvio)
-- Projeto: precificacao-app-2026 (ref dzxekwdpktvishdsmiep). Rodar UMA vez, DEPOIS da 030/031. Idempotente.
--
-- Venda retida porque a bonificação do cliente foi REPROVADA: além do aviso único (gerente, Cc Afonso/Comercial/Fiscal),
-- o AFONSO passa a ser COBRADO 3x ao dia (dias úteis, 09h · 13h · 16h): abrir chamado para cancelar a venda OU confirmar
-- que o cliente recebe as notas mesmo sem a bonificação (aí o Fiscal clica em Liberar).
--   Para: Afonso (BONIF_COBRANCA_PARA) · Cc: gerente de cada nota + Comercial (BONIF_COBRANCA_CC) + Fiscal (BONIF_FISCAL_CC).
-- Com a cobrança ligada, as REPROVADAS saem da posição diária ao gerente (evita e-mail duplicado às 09h).
-- Prévia do THOR APROVADA pelo Silvio em 02/12/2026 → a cobrança já nasce LIGADA ('SIM'). Nada volta ao Protheus (somente leitura).
-- =====================================================================================================

alter table prot_bonif_venda add column if not exists cobranca_em timestamptz;   -- última cobrança enviada
alter table prot_bonif_venda add column if not exists cobranca_n  integer not null default 0;   -- nº de cobranças da nota

insert into prot_parametro (chave, texto, descricao) values
  ('BONIF_COBRANCA_REPROV', 'SIM',
   'SIM = cobra 3x ao dia (BONIF_COBRANCA_HORAS) o Afonso (Cc gerentes, Comercial e Fiscal) pelas vendas retidas por bonificação REPROVADA (Silvio 02/12/2026)'),
  ('BONIF_COBRANCA_HORAS', '09;13;16',
   'Horários (dias úteis) da cobrança das vendas retidas por bonificação reprovada'),
  ('BONIF_COBRANCA_PARA', 'vendas@amvox.com.br',
   'Para da cobrança (Afonso) — os gerentes das notas entram em cópia automaticamente'),
  ('BONIF_COBRANCA_CC', 'comercial@amvox.com.br;comercial3@amvox.com.br',
   'Cc da cobrança (time Comercial); o Fiscal entra com BONIF_FISCAL_CC = SIM')
on conflict (chave) do nothing;

-- conferência
select (select count(*) from prot_parametro where chave like 'BONIF_COBRANCA%') as parametros_4,
       (select count(*) from information_schema.columns
         where table_name = 'prot_bonif_venda' and column_name in ('cobranca_em', 'cobranca_n')) as colunas_2;
