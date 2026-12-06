# Histórico de adubação — pacote preparado
- SQL scripts/sql/adubacao-historico.sql: teste transacional aprovado no Supabase (rollback): duas aplicações de 6 e 7 ha atribuem R$ 1.800 e R$ 2.100 à mesma despesa de R$ 3.900; bloqueios de excesso, área inválida, alteração de valor incompatível, exclusão e isolamento; quitação permitida.
- scripts/sql/adubacao-backup.sql atualiza a exportação lógica para incluir as aplicações. Aplicar após a tabela, testar exportação e RLS antes de liberar.
- Interface: planejamento e registro real com data, produto, método, área, dose, unidade, densidade e garantias N/P2O5/K2O opcionais, custo estimado ou parcela de despesa existente. Não cria despesa ou movimento de estoque.
- Histórico limitado às últimas 100 aplicações, seleção às últimas 200 despesas. Sem edição/estorno de aplicações nesta etapa. Não assume que soma de áreas tratadas é área física. Não altera o banco definitivo hoje.
- Gate: executar os dois SQL na ordem em ambiente de teste, conferir build e backup, então liberar preview conforme quota. Não executar protótipos de parcelas/estornos financeiros. O novo histórico não foi testado no navegador.
