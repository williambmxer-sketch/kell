# Agendamento por mecânico

## Aplicação

1. A migração `20261215205416_tenant_workspaces.sql` deve estar aplicada.
2. Execute `supabase/migrations/20261217002453_enforce_mechanic_scheduling.sql` no SQL Editor como administrador do banco, em uma única execução.
3. Execute `supabase/verification/mechanic_scheduling_audit.sql` para listar conflitos e agendamentos ativos inválidos.
4. Publique a versão atualizada do aplicativo junto com a migração. Versões antigas gravavam o status e o horário em chamadas separadas.

A migração preserva os registros existentes. Conflitos legados aparecem na auditoria e precisam de revisão manual. Novas reservas e alterações de horários são validadas no banco.

## Regras

- O fuso da oficina é `America/Sao_Paulo`.
- Reservas em montagem agendada e execução ocupam o mecânico durante todos os segmentos do serviço.
- Um serviço que ultrapassa o fechamento continua no próximo expediente ativo. Cada segmento é verificado.
- Horários contíguos são permitidos. Sobreposições são bloqueadas, inclusive entre sessões simultâneas.
- O seletor oferece intervalos de 15 minutos. A duração vem do tempo de montagem do câmbio ou de 60 minutos quando não informado.
- Alterações de expediente são verificadas contra reservas ativas.

## Verificação local

Execute `node --import tsx --test tests/mechanic-scheduling.test.mjs` para testar divisão, conflitos e auditoria em PostgreSQL embarcado.

No Windows com PostgreSQL instalado, `tests/scheduling-concurrency.ps1` cria um banco temporário local, testa duas sessões simultâneas e remove o ambiente de teste. O caminho dos binários pode ser informado pelo parâmetro `-PostgresBin`.

Para reverter a proteção, existe `supabase/rollback/mechanic_scheduling.sql`. A reversão remove os gatilhos e deixa os dados das OS intactos.
