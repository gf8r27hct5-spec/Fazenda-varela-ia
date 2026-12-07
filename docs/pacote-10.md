# Pacote seguinte (base dd53474)
1. Índice de duplicidade de laudo (testado em rollback).
2. Exportação lógica inclui análises de solo e cabeças por dia; aplicar após as duas tabelas, teste pendente.
3. Histórico de produtividade ponderada por cultura, com comparação de metas apenas nos ciclos comparáveis; build e teste pendentes.
Não publicar antes de 10 melhorias. Não aplicar SQL isoladamente.

4. Comparação de laudos persistidos por área, profundidade, coleta, método e unidade; exclui correspondências ambíguas. Build pendente.

5. Planejamento persistente de adubação por piquete, produto, dose, preço, duas datas e divisão 60/40 editável; RLS e backup preparados. SQL e build pendentes.

6. Pesagem IA retroativa mantém peso atual quando há data posterior; atualiza data da última pesagem quando aplicável. Teste funcional pendente; não aplicar isoladamente.

7. Classificação manual do destino de custo na prévia IA, validada pela API e RPC, inclusive compra de estoque. Padrão revisar; receitas não classificadas. Migração 6 incorpora 7; build e testes funcionais pendentes.

8. Dashboard rural integrado: área cadastrada, silos, colheita mensal e planos de adubação; falhas/limites exibem indisponibilidade. Build pendente. Transferências e estornos continuam pendentes.
