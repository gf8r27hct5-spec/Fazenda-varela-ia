# Fazenda Varela IA V3 — critérios de entrega (13/12/2026)

Objetivo: homologar o sistema web/PWA em ambiente isolado e somente depois autorizar publicação e carga real. Nunca usar dados fictícios na fazenda oficial. O teste de 30 dias usa relógio/datas controlados, não precisa esperar 30 dias corridos.

## Ordem da execução
1. XML offline — teste aprovado no run 49137641997.
2. Financeiro — alertas de contas a pagar/receber, revisão de vencimentos, pagamentos e sincronização das notas fiscais por item.
3. Recebimento de compra — usar livro de estoque/central fiscal, vincular item fiscal, embalagem/unidade, quantidade, custo médio, impedir entrada repetida, estorno auditável.
4. Duplicidade — chave fiscal, identidade, UUID de operação, compra semelhante entre manual/foto/XML/offline; não somar nota e lançamento manual. Testar concorrência e resposta perdida. Sem mesclagem automática.
5. Calculadoras offline — compra/venda, arroba/rendimento, GMD, concentrado/proteinado, silagem, custo animal, margem, calagem, NPK, solo; paridade com funções online.
6. Simulação 30 dias com cenários positivos, falhas, conciliação e evidência verificável.
7. Segurança, desempenho, UX em celular/desktop, backup/restauração, homologação e publicação controlada; carga inicial real separada, conferência com usuário.

## Matriz mínima da simulação integrada
| Domínio | Cenário | Critério |
|---|---|---|
| Rebanho/recria | compra, cadastro, lote, transferência, pesagem, venda, descarte | contagem, histórico, GMD, margem e custo conciliados |
| Reprodução e sanidade | parto, desmame, vacina, tratamento, carência | alertas e histórico corretos, sem alterações automáticas indevidas |
| Leite | produção diária, turnos, preço, venda e custos | não duplicar total/turno, centro leite separado |
| Pastejo | rotação Mombaça/braquiária, entrada/saída, lotação, descanso | datas e cabeças consistentes |
| Agricultura | área, laudo, interpretação, calagem, adubação NPK, aplicação, custo, safra | unidade, recomendações revisadas, aplicação real separada do plano |
| Silagem | colheita, silo, perdas, consumo e cabeças/dia | saldo, custo e autonomia sem dupla baixa |
| Nutrição | fórmula, milho/soja/núcleo, fabricação, suplemento seca/águas, consumo | massa, estoque, custo médio e destino de recuperação |
| Financeiro | compras à vista/a prazo, salários, receitas, parcelas, estornos, contas, caixa e DRE | competência x caixa, saldos, centros, investimento separado |
| Fiscal | foto/QR/XML/manual, sem chave, itens e desconto, recebimento | identidade, soma e vínculo de estoque; rejeição de duplicidades |
| Alertas | vencidos, a vencer, receber, baixo estoque, GMD, leite | valores/datas, sem notificação duplicada |
| IA | texto/áudio/foto/laudo com confirmação e erro | revisão humana, não inventar dado; não enviar registro de teste à produção |
| Offline | desconexão, reinício, bloqueio, reenvio, conflito, dispositivo diferente | retenção cifrada, idempotência, sem perda; autenticação/isolamento |
| Exportação | backup e restauração em banco descartável | contagens, totais e integridade verificáveis |
| Interface | desktop, iPhone, Android, tablet | formulários, legibilidade, navegação e recuperação de falha |

## Evidência e bloqueios
- Baseline executável de 30 dias em memória usa funções reais, não comprova UI, persistência, ações do banco ou integração total.
- Próxima camada: banco descartável com migrações candidatas, fixtures, testes de concorrência e rollback; testes de navegador e APIs reais apontando somente ao ambiente de homologação.
- Notificações financeiras in-app não são push, WhatsApp ou email. Agendamento externo e parcelas oficiais precisam de validação própria.
- Proibir publicação com falhas críticas, diferença de centavos, duplicidade, perda de registro, saldo negativo indevido ou acesso entre fazendas. Registrar versão/commit, relatório por domínio, erros e testes repetidos.
- Antes da carga real: exportar backup, confirmar ambientes e permissões, revisar dados iniciais de animais/lotes, pesagens, saldos/estoque, silos, solo, funcionários e financeiro; separar saldo inicial de nova receita/despesa. Teste com dados reais só após aprovação.

## Evidências de fechamento funcional
- 49148092441: aprovado integralmente — 14 calculadoras, revisão de chave distinta, interface fiscal/estoque e ação real de recebimento integrada ao banco descartável. A sessão é adaptada para testes; não houve autenticação Supabase real.
- Recibos sem chave numerados: nova exceção candidata, limitada e auditada, sujeita a QA. Sem número ou com coincidência manual: bloquear para conferência, sem liberação genérica.
- Entrega parcial e recebimento físico offline não fazem parte do fluxo atual. Registrar como limitação; não confundir com entrada integral homologada.

### Critérios de passagem para a simulação
- Aprovados na rodada funcional: importação fiscal, alertas internos, 14 calculadoras, sincronização, recebimento integral online, identificação de duplicidade e revisão com chave distinta. A exceção de recibos numerados exige aprovação SQL/API e navegador antes de congelar o escopo.
- Limitações registradas: compras sem chave e sem número ou coincidência manual exigem conciliação humana, sem desbloqueio genérico; entrega parcial e recebimento físico offline não estão disponíveis. Nenhuma dessas restrições equivale a aprovação para publicação.
- Próximo marco, após aprovação da revisão numerada: fixar commit candidato e iniciar simulação 30 dias com registro diário por domínio em ambiente descartável; nunca produzir evidência de teste a partir de dados reais. Validar autenticação real, migrações, backup/restore e dispositivos antes de publicação.

## Marco: escopo funcional congelado e simulação iniciada
- Versão candidata funcional: `1aaee95f8fd18f5a74c22b0151478f6029853160`. Run 49148616478 aprovado em ambos os jobs, incluindo revisão numerada. Mantidas as limitações registradas; não autoriza publicação.
- Primeira camada persistente: `scripts/sql/qa-mes-integrado.sql`, 30 dias consecutivos, 40 bovinos, 160 pesagens, 2.550 L leite, 1.800 kg concentrado, 24.000 kg silagem, 15 rotações, compra fiscal com recebimento e duas despesas. Esperados: estoque 200 kg, silo 6.000 kg, peso total 13.200 kg, três despesas R$9.200. Reenvios sem duplicação e acesso externo rejeitado. Usa RPCs originais e schema sintético mínimo em um único PostgreSQL descartável, rollback final. Logs diários; execução ainda a confirmar.
- Não confundir primeira camada com homologação integral: agricultura real (laudo, aplicação e safra), reprodução/sanidade, compra/venda animal, funcionários, faturamento leite, estornos, DRE/caixa completo, IA, backup/restore e autenticação real ainda precisam de cenários integrados. A despesa de adubo e funcionário é apenas lançamento financeiro, não execução dos módulos. A baseline de cálculo em memória continua separada.

### Segunda camada: agricultura e funcionários
Run 49159900497 aprovou a primeira simulação em um único banco descartável (30 dias, 160 pesagens, 2.550 L, 1.800 kg concentrado, 24 t fornecidas, 15 rotações e R$9.200 despesas). A expansão substitui o lançamento genérico de pessoal pelo RPC real de compromisso de funcionário e incorpora as migrações originais de análise de solo, plano e histórico de adubação, safra e custos de silagem. Cenário adicional: área separada de 10 ha, KCl 1.000 kg em 60/40, 600 kg K2O teóricos, R$3.000 atribuídos à despesa existente; 100 t colhidas e 10 t de perda física, silo separado com 90 t; R$20.000 custo atribuído; compromisso salarial pendente R$2.200. Esperados quatro lançamentos R$29.200 (R$23.000 pagos, R$6.200 pendentes). Rejeita unidade de solo inválida, atribuição acima do valor, redução da despesa vinculada, dupla alocação de safra e folha duplicada. Cenários e totais novos aguardam execução do CI; grants de fixture não representam RLS real de produção. Não inclui pagamento real de funcionário, venda de gado/leite, reprodução, sanidade, IA, restauração ou autenticação real. Produção intacta.

### Terceira camada: ciclo completo de corte e conciliação
Run 49160395476: job PostgreSQL aprovado para agricultura e funcionários. Nova simulação utiliza os SQL originais de aquisição, saída/quitação, auditoria e fechamento de recria. Registra compra explícita dos 40 animais a R$3.000 cada na abertura, venda a R$3.960 por cabeça a receber, R$10 de frete pendente por cabeça, fechamento por animal com R$90 de concentrado (consumo real conciliado) e R$120 de silagem inicial (premissa gerencial R$0,20/kg). Quita compra de concentrado e salário, encerra ocupação, registra venda manual de leite conferida de R$6.375 (não faturamento automático). Esperados: 125 transações, R$164.775 receitas, R$149.600 despesas, R$15.175 saldo por competência da janela incluindo abertura, R$6.375 recebidos, R$149.200 pagos, caixa líquido -R$142.825, R$158.400 a receber e R$400 a pagar. Margem gerencial selecionada do lote R$29.600; diferente do resultado geral, inclui consumo e não despesas agrícolas. Testa duplicação de aquisição/venda/quitação e auditoria; execução ainda pendente. Sanidade, reprodução, IA, estornos, backup, autenticação e migração real ainda pendentes. Sem produção.

### Quarta camada: sanidade e reprodução
Run 49160680562: job PostgreSQL aprovado para 40 compras/vendas, 125 transações e margem gerencial R$29.600. Novo cenário usa RPC original de manejo em lote (40 registros, entrada repetida de animal deduplicada no mesmo pedido, rollback de animal inválido) e migrações de reprodução/imutabilidade mais correção de prenhez. Simula duas vacas leiteiras separadas do corte, parto gemelar com cria viva e natimorta, parto histórico preservando nova cobertura, pesagem de cria, rejeição de repetição e rollback de parto inválido. Candidato de índice único fazenda/mãe/data impede parto duplicado com brincos diferentes, sem excluir histórico nem impedir crias múltiplas. Pré-verificação bloqueia migração se existirem duplicidades históricas; não aplicado em produção. Esperados 40 registros sanitários, 2 partos, 3 crias no histórico, 4 animais leiteiros, 161 pesagens totais, 125 transações inalteradas. Datas/medicamento são fictícios, não prescrição. Carência e reforço são registrados, mas bloqueio automático de venda em carência não está demonstrado; alertas do cliente, autenticação real, desmame e testes de dispositivos permanecem pendentes. Nova execução pendente.

### Quinta camada: parcelas, estorno financeiro e cancelamento
Nova expansão exercita SQL original de parcelas/estorno e cancelamento, no mesmo banco descartável. Compra de concentrado R$4.000 recebe R$1.500 e R$2.500; estorna a segunda parcela, reabre R$2.500, recebe reposição de R$2.500. Testa requisição duplicada, pagamento excedente, quitação direta incompatível, estorno duplicado e histórico protegido. Registra e cancela compromisso independente fictício de R$100; exclui cancelado da soma de competência. Esperados 126 transações históricas, 125 válidas, 3 pagamentos brutos, 1 estorno, R$4.000 líquidos, 5 atualizações financeiras auditadas, mesmos totais finais e saldos físicos. Parcelas e estornos são candidatos de SQL, não publicação nem homologação do relatório intermediário de caixa; falta validar os leitores e a interface, estornos de consumo/fabricação, IA, backup/restauração. A rodada de sanidade/reprodução ainda estava em execução na preparação; não declarada aprovada. Sem produção.

### Fechamento financeiro e sanitário — rodada corretiva
49160919775 e 49161102672 falharam na preparação do extrator de função sanitária: a expansão de $$ pelo shell impediu a execução do SQL mensal. Corrigido o delimitador, sem alteração da função extraída. Novo teste usa 30 snapshots persistidos do banco descartável e as funções reais settlementProjection/settlementReport/healthAlerts para reconciliar diariamente parcelas, estorno, saldo aberto, caixa bruto/líquido e datas de alertas. Candidato de bloqueio de saída venda/abate durante carência registrada, inclusive inserção direta, com teste de rollback e venda posterior. Não é prescrição veterinária; depende de registros completos e não impede retroatividade de manejos posteriores. Funções de projeção ainda não ligadas às telas de produção; nova CI pendente, sem aplicação no Supabase. Estornos físicos de consumo/fabricação permanecem separados.

### Correção e interface de conferência financeira
Run 49161308824 avançou até o SQL mensal e falhou por ambiguidade da variável de plano `p` com alias de pagamentos; renomeada para `plano_uuid`. Introduz RPC candidato de leitura consistente, autorização do proprietário, RLS invoker, limites de volume e sem escrita. O teste de 30 snapshots usa esse RPC e verifica acesso externo. Rota `/painel/financeiro/conferir` utiliza projeção e relatório canônicos para totais brutos, estornos, caixa líquido, compromissos e alertas sobre saldo remanescente. Somente leitura, flag SETTLEMENT_REVIEW_ENABLED desligada por padrão; não modifica o financeiro principal nem habilita parcelas na produção. Testes de execução e interface ainda pendentes, demais leitores precisam migração antes de habilitar pagamentos parciais. Produção intacta.

### Conferência final de relatórios e avisos sanitários
Run 49161528443 executou o SQL mensal e produziu snapshots; falhou no relatório por `-0` em estorno inexistente. Normalizado o zero e incluída regressão. Avisos sanitários da ficha e painel passam a usar a mesma regra de carência registrada (inclusive data ausente/incompatível), painel operacional filtra animais ativos mantendo todo histórico, e mensagem de bloqueio do RPC distingue carência de outros erros. Testes de datas e zero acrescidos. A nova execução ainda não foi aprovada; regra SQL de bloqueio permanece candidata, sem aplicação na produção. A tela financeira de conferência é somente leitura e protegida por flag; não habilitar parcelas antes dos demais consumidores e fluxos de escrita estarem compatíveis.

## Gate de publicação atualizado — 13/12/2026
Run 49161746659: job PostgreSQL aprovado, incluindo 30 snapshots, caixa/estornos e carência, reprodução e cancelamento. Job de navegador/compilação ainda em execução no momento da revisão. A nova etapa de recuperação mantém dados exclusivamente fictícios no banco local de CI até executar pg_dump/pg_restore em segundo banco descartável; compara todas as tabelas dos esquemas public/private/offline_internal/auth, DDL, permissões e RLS, testa reenvio fiscal idempotente após recuperação e negação de leitura privada. Não restaura projeto Supabase, contas reais, storage ou segredos; não equivale à recuperação integral da infraestrutura. Nova execução pendente.

### Pendências obrigatórias antes de publicar
- Financeiro: aprovação do navegador; integrar todos os leitores de parcelas (dashboard, alertas, previsão, exportação, IA), escrita idempotente de pagamentos/estornos e interface, ou manter funcionalidade experimental desabilitada explicitamente. Conferência atual é somente leitura.
- Sanidade: navegador e concorrência real entre manejo e saída; validar dados de carência e histórico (sem autorização de edição que contorne proteção), reprodução/desmame.
- Estorno/cancelamento: financeiro mensal aprovado no SQL; consumo/fabricação têm protótipos/QA separados, validar leitores e concorrência com sincronização offline; manter flags desligadas até aprovação.
- IA: repetir QA sintético no candidato atual (fiscal, texto, áudio, confirmação, isolamento, reenvio/cancelamento, sem gravação sem autorização), testar contexto financeiro líquido e carência; modelo real exige ambiente Homologação protegido e credenciais existentes, sem novo gasto não autorizado.
- Backup: ensaio completo local em novo banco, verificar exportação JSON e todas as tabelas novas, inventário de migrações sanitizado e plano de recuperação Supabase/storage/auth; conferir retenção real e política de restauração. Nenhuma restauração em produção.
- Segurança e implantação: autenticação real em fazenda QA, RLS, concorrência, isolamento entre propriedades, fila offline e perda de sessão, iPhone físico/tablet/desktop, desempenho, versão anterior e rollback Vercel; somente promover após gates e autorização. Recebimento parcial/recebimento físico offline não implementados; compras sem evidência suficiente bloqueadas para conciliação. Não carregar dados reais antes disso.

### Recuperação aprovada e estornos físicos em concorrência
49161746659 aprovado nos dois jobs (inclui caixa de 30 snapshots, reprodução, carência). 49162023128 job PostgreSQL aprovado: `MONTH_BACKUP_RESTORE_QA PASS 41 tables`, dados exatos, DDL/ACL/RLS e reenvio fiscal idempotente. Não é recuperação integral do Supabase. Nova expansão do teste de concorrência usa os SQL reais de fabricação/estorno, consumo/estorno e sincronização offline no mesmo banco local descartável. Três pares adicionais: envio offline repetido, estorno repetido, consumo posterior concorrente bloqueando estorno obsoleto. Reenvio de original estornado deve conflitar; lançamento corrigido permitido. Esperados 78kg, custo R$2/kg, 22kg válidos, 3 originais, 1 estorno, 3 recibos e zero despesas. Tabelas relacionadas mínimas são fixtures, exportador de 46 tabelas não exercitado nesse caso. Nova CI pendente. Ainda falta homologar leitores/ações, IA, recuperação completa e segurança. Sem produção.
