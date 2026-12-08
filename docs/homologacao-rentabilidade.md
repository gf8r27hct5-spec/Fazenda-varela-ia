# Gate de homologação

Executar build e testes recria, recria-reconciliation e recria-period. Conferir cenário 300→390 kg, aquisição 3000, venda 4680, custos 400, margem 1280. Validar estoque sem duplicidade, rateio em centavos, histórico sem sobreposição, RLS, interface autenticada e ausência de dados fictícios. Não liberar fechamento definitivo enquanto histórico persistente e conciliação não estiverem integrados. Não publicar produção antes da aprovação.


## Critérios de fechamento e conciliação
- A seleção de recuperação é feita por consumo de suplemento ou retirada de silagem. A compra permanece no financeiro; não lançar o consumo novamente como despesa.
- Fornecimentos simultâneos de silos distintos são valorados pelo custo móvel de cada origem antes de consolidar por lote/dia. Destinos excluídos não entram na referência, mas reduzem o saldo físico. Custo desconhecido de uma entrada permanece desconhecido até zerar aquele estoque.
- O preenchimento sugerido exige o período exato da aquisição à saída (inclusive), histórico válido e ausência de pendências; períodos diferentes servem apenas para comparação. O limite da consulta personalizada é 366 dias.
- A quantidade registrada de cabeças alimentadas deve coincidir com a quantidade histórica do lote no dia do trato. Ausência de contagem ou divergência bloqueia o rateio individual; não presumir que todos receberam alimento. A conferência humana permanece obrigatória.
- O fechamento confirmado é uma revisão gerencial imutável; a revisão seguinte não duplica resultados mensais e anuais.
## Verificações para liberar produção
- Build e todos os testes automatizados no SHA candidato, não apenas em commits intermediários.
- Com conta de teste autorizada e dados exclusivamente fictícios: entrar, navegar até Custo por animal, escolher período personalizado, abrir saída, conferir o atalho do ciclo, revisar as seis categorias, gravar e confirmar nova revisão; verificar erro para custo ausente. Testar celular, tablet e desktop, sem rolagem horizontal involuntária.
- Confirmar proteção de páginas e API de backup sem login, isolamento entre fazendas e integridade das permissões.
- Exportar e recuperar dados em ambiente isolado. A reconstrução de dados gerenciais em tabelas temporárias não substitui restauração integral de infraestrutura, auth e arquivos.
- Preservar o deployment de produção anterior como candidato a rollback. Não promover enquanto algum critério estiver pendente.
