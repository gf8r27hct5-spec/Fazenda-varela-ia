# Pacote de 30 melhorias
Base: 70a3e30e0abff5ef29dc66c2cc30cf8c1c5f4acc
1. Simulação de fornecimento por cabeça com quantidade histórica manual, sem persistência. Corrigida expressão de data do agrupamento. Cinco testes adicionais preparados, execução pendente. Sem migração.
2. Registro persistente de cabeças por lote/data de trato, sem duplicidade, RLS e vínculo com fornecimento existente. SQL silagem-cabecas-dia.sql preparado, não aplicado; backup/exportador e testes de isolamento pendentes antes de publicar.
3. Simulador de custo da silagem aproveitável e custo diário por cabeça/lote, sem lançamentos financeiros. Cinco testes preparados; integração automática com safra e valorização contábil ainda pendentes.
4. Simulador alimentar aberto diretamente na safra com custo atribuído, produção e perdas previstas preenchidos; não assume perdas desconhecidas nem cria despesas. Teste de interface pendente; sem migração.
5. Custo médio ponderado histórico das entradas por silo, com custos atribuídos à safra por kg bruto; bloqueia saldo inicial sem custo e dados incompletos. Não é valorização do saldo remanescente. Cinco testes preparados, execução pendente. Sem migração.
6. Valorização gerencial do saldo por média móvel cronológica, perdas e fornecimentos baixados ao custo médio; bloqueio de custo desconhecido e ordem ambígua. Custos atuais recalculam histórico, sem contabilidade. Cinco testes preparados, execução pendente.
7. Apropriação gerencial do custo médio móvel de fornecimentos por lote/data dentro de cada silo, sem duplicar despesa. Quatro testes preparados, execução pendente; consolidação entre silos ainda pendente.
8. Consolidação de custo de silagem por lote/data entre silos, exigindo cobertura integral da quantidade fornecida; quatro testes preparados, não executados. Sem migração.
9. Integração diária de custos registrados de silagem e suplementos por lote; ausência de registros não equivale a zero.
10. Custo individual combinado condicionado à concordância das cabeças históricas entre registros. Quatro testes preparados, não executados. Não representa dieta completa.
11. Média de fornecimento dos últimos sete dias encerrados, com cobertura diária explícita e bloqueio de dias ausentes.
12. Previsão de autonomia consolidada e primeiro dia de insuficiência, condicionada à integridade dos saldos. Cinco testes preparados, não executados. Sem migração.
13. Estoque de segurança e ponto de reposição parametrizados pela demanda registrada.
14. Planejador de reposição com estoque alvo, quantidade necessária e alerta de insuficiência antes da entrega. Prazos iniciais editáveis 30/15/30 dias, não recomendações agronômicas. Seis testes preparados, não executados. Sem migração.
15. Simulação de custo alimentar por kg de ganho previsto (não medido).
16. Margem econômica projetada por cabeça e lote com compra, alimentação e outros custos explícitos.
17. Projeção de peso, receita, preço de equilíbrio e retorno até venda por kg vivo.
18. Comparação editável de dois cenários com diferença de margem individual. Sete testes preparados, não executados. Sem migração; não substitui apuração real.
19. Rateio gerencial proporcional à massa bruta total das colheitas de cada safra, sem duplicar custo por colheita; bloqueio quando limite de consulta atingido. Custos ainda recalculáveis, não fechamento contábil.
20. Indicador de perdas registradas sobre entradas e custo estimado das perdas, sem nova despesa. Cinco testes preparados, não executados.

Preparação da melhoria 21 (não contabilizada): função pura de simulação de transferência com conservação de massa e valor; três testes preparados. Operação persistente e estorno ainda pendentes.

Melhoria 21 parcial: interface de simulação de transferência usando saldos e valorização existentes; sem persistência. Não contabilizar até operação atômica e homologação.

Preparação 22: prévia pura de estorno do último movimento ativo, com justificativa, proteção contra duplicidade e saldo negativo. Não autoriza persistência; ordem cronológica deve ser garantida pelo chamador, e vínculos históricos/colheitas/custos exigem validação transacional. Quatro testes preparados.

24. Custo alimentar acumulado por lote e intervalo, subtotal conhecido separado de total com cobertura diária completa. Quatro testes preparados. Não inclui dias somente com suplemento nem comprova completude do trato. 21,22,23 ainda pendentes. Contagem declarada 21/30.

23. Integração de pesagens pareadas com custo registrado de silagem e suplementos por período; exige coorte confirmada, cobertura integral, cabeças compatíveis e ganho positivo. Código preparado, compilação e testes integrados pendentes. 22/30.

25 parcial: conferência manual de margem realizada com campos obrigatórios e confirmação contra duplicidade. Ainda falta vínculo automático com vendas e custos históricos. Não contabilizada.

25: oito verificações adicionais de margem manual preparadas no teste existente; execução pendente. Contagem permanece 22/30.

26 parcial: comparador manual de análises de solo com unidades explícitas e confirmação de comparabilidade. Persistência, histórico e testes pendentes. 22/30.

26 parcial: catálogo tipado de analitos, validação de unidades, distinção de ausente e zero, conversão K e comparação condicionada a método e contexto. Sete testes preparados, não executados. Persistência pendente.

26 parcial: SQL preparatório de histórico por piquete, datas independentes, profundidade, metadados e resultados JSON, acesso por proprietário e sem edição/exclusão autenticada. Validação dos analitos no banco, backup, interface e homologação pendentes. Não aplicado.

26: trigger SQL preparado para validar catálogo de 32 analitos, unidades, valores, estados e duplicidade. Não executado; validar permissões do schema private e testar em rollback antes de ativar.

27 parcial: planejamento por área cadastrada, dose prescrita, preço e divisão ajustável 60/40. Persistência e integração com estoque pendentes. Não contabilizada.

26: rota /painel/solo, formulário de 32 analitos, action validada e histórico por fazenda com piquete. Código integrado à adubação. Pendente teste SQL, build, comparação histórica vinculada e anexos privados; não contar como finalizado.

Autorização mais recente: antecipar preview para homologação antes de 30 melhorias. Incluído teste de solo no gate de build. Nenhuma migração definitiva autorizada por esta publicação de testes.
