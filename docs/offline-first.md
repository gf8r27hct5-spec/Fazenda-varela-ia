# Offline web — fase 1
Branch isolada. Sem alterações no banco ou publicação de produção.
- Cópia explícita, somente leitura, dos animais e lotes da fazenda do proprietário autenticado; sem token, senha da conta ou HTML privado no cache.
- IndexedDB guarda somente envelope cifrado AES-GCM, chave derivada de senha exclusiva via PBKDF2 SHA-256 600000 iterações. Senha não enviada. Uma cópia por perfil de navegador; conta/fazenda diferente exige exclusão explícita. Cópia não é backup; navegador pode limpar armazenamento. Acesso local não é uma sessão online, e revogação online não revoga cópias já baixadas.
- Service worker armazena apenas shell público e volta a ele se navegação de painel/lote falhar por rede. Não intercepta POST ou API, não armazena páginas autenticadas.
- Fase 2: fila durável de pesagens com UUID idempotente por fazenda, validação servidor, confirmação e testes de reenvio após perda de resposta. Depois leite/despesas/manejo. Estoque, estornos e exclusões exigem controle de concorrência.
- QA Chromium usa servidor fictício e dados sintéticos; validar endpoint autenticado, iOS Safari/PWA e Android antes da liberação. Não afirmar sincronização de escritas até existir e ser homologada.

## Fase 2 — rascunhos de pesagens
Pesagens individuais de corte ficam na mesma cópia cifrada, com UUID, data, peso e observação. Atualização preserva pendências; compare-and-swap protege de sobrescrita concorrente; exclusão bloqueada enquanto houver rascunhos. Nenhum envio ao Supabase nesta fase. Próxima fase implementará RPC transacional, validação de titularidade, histórico idempotente e reconciliação de conflitos, sem sobrescrever pesagens existentes.

## QA de desconexão
O teste desativa a rede do Chromium e derruba as conexões HTTP no servidor de teste, inclusive requisições do service worker. O fallback também trata indisponibilidade 502/503/504, sem reutilizar páginas autenticadas em cache. Exclusão local usa compare-and-swap atômico para não remover pendências de outra aba.

## Fase 3 — protótipo de sincronização no servidor
RPC transacional e recibo privado por fazenda/operação. Reenvio do mesmo conteúdo confirma sem criar outra pesagem; alteração de conteúdo, registro removido/editado, mudança de lote, animal inativo ou outra pesagem no mesmo dia retornam conflito. Operação histórica não substitui peso mais recente. Teste em PostgreSQL descartável, sem migração aplicada. Próximo: concorrência real com duas conexões, API autenticada, fila local e revisão de conflitos; validar interação com os lançamentos online existentes e não prometer deduplicação universal antes disso.

### Concorrência e permissões
A regressão consulta privilégios por nome sob o administrador e verifica a negação real de SELECT sob authenticated; não concede USAGE nem acesso à tabela privada para facilitar o teste. Duas conexões PostgreSQL simultâneas testam o mesmo UUID e UUIDs distintos para o mesmo animal/data, incluindo preservação de peso mais recente. Não garante exclusividade com caminhos online legados que não adotam o mesmo bloqueio.

### Integração web da sincronização
Endpoint autenticado POST /api/offline/pesagens com mesma origem, usuário da cópia conferido, validação de UUID/data/peso/observação e RPC protegida. Desativado por padrão (OFFLINE_WEIGHING_SYNC_ENABLED) até aprovar a migração. Envio manual e opção automática por reconexão enquanto a cópia está desbloqueada. Confirmação exata do UUID antes de remover pendência; queda de rede preserva dados; conflitos permanecem cifrados. Lote original é capturado no registro; rascunhos legados sem lote exigem revisão, nunca inferência. Teste do navegador usa endpoint simulado, não Supabase real. Ainda falta tela para resolver conflitos, teste integrado com RPC real e compatibilidade com escritas online legadas.

### Revisão explícita de conflitos
A tentativa de rede pode ser repetida pelo próprio Chromium após perda de resposta; o teste verifica UUID e conteúdo estáveis, uma única operação efetiva, e não um número fixo de requisições. Interface permite encerrar somente pendência conflitante/legada após conferência e digitação de ENCERRAR, mantendo histórico local cifrado. Não altera nem recria registro no servidor. Histórico preservado durante atualização da cópia. A exclusão explícita da cópia apaga também esse histórico. Próximas validações: API real e iOS/Android, migração revisada e regras para pesagens online concorrentes.

### Integração do endpoint com SQL real em QA
Teste executa o handler Next.js real e a função SQL real em PostgreSQL descartável via adaptador psql; sessão simulada, sem credenciais Supabase. Exercita flag desabilitada, CSRF, usuário divergente, validação do corpo, reenvio, conflitos e confirmação malformada. A rota limita o corpo por bytes durante leitura e aceita somente confirmações/revisões reconhecidas. Não é teste do PostgREST/autenticação real, nem homologação em iPhone. Produção permanece desabilitada.

### Leite offline — primeira fase
Registro local do total diário do tanque, preço opcional, UUID por operação, data local, validação de litros e centavos, um total por dia por cópia. Preserva registros durante atualização e impede exclusão da cópia enquanto houver pendências de leite. Sem transmissão nem alteração de receita/produção oficial nesta fase. O teste de reabertura após reconexão agora verifica que /painel retorna ao painel online e reabre explicitamente /offline-fazenda.html para conferir as pendências. Isso mantém o comportamento correto, sem forçar a página offline quando a rede retorna.

### Financeiro offline — rascunhos de despesas
Cópia inclui centros de custo da fazenda, filtrados no seletor por ativo. Despesas locais com valor em centavos, competência, categoria, centro, fornecedor, situação pago/a pagar, vencimento, pagamento e classificação de custo da venda. Um UUID por rascunho, validação, detecção local de conteúdo idêntico, proteção contra exclusão e preservação na atualização. Totais locais separados, sem inserir transações, alterar DRE, contas a pagar, estoque ou caixa. Próxima fase: sincronização transacional de leite e despesas, validação de centros e reconciliação financeira. Valores de teste são fictícios.

### Ajuste de calendário e feedback
Testes de pesagem/sincronização/revisão passaram no Chromium e integração SQL. Leite falhou na espera de gravação; o novo commit usa data ISO composta explicitamente com formatToParts, inicializa a data da fazenda, limita produção a hoje e mostra erros específicos junto aos campos. O teste usa ontem em Belém, confere os campos antes de gravar e registra diagnóstico sintético em caso de falha. Causa exata da falha anterior ainda não comprovada; homologação nova necessária. Despesas seguem locais e agora também exibem feedback junto ao formulário.

### Sincronização de leite — protótipo de servidor
RPC e rota autenticada /api/offline/leite, com flag OFFLINE_MILK_SYNC_ENABLED desativada por padrão. Recibo privado, UUID estável, rejeição de outra fazenda, valores inválidos, edição/exclusão posterior e qualquer produção existente na data (inclusive por vaca/turno). Sem inserir transações financeiras. SQL isolado, sem migração de produção. Bloqueio de tabela temporário para serializar escritas durante a operação: revisar desempenho e impedir sobreposição por lançamentos online posteriores antes da publicação. Teste SQL com dados sintéticos incluído no CI. Próximo: integração real da rota com SQL, fila/revisão local e teste concorrente, depois financeiro. A interface ainda não envia leite.

### Fila de leite e revisão local
Envio manual e opção ao reconectar, independente da fila de pesagens. Confirmação exige UUID correto e booleano de reenvio; falhas ou respostas malformadas não removem pendências. Recibos confirmados e conflitos encerrados ficam no histórico cifrado, preservado na atualização. Bloqueio de duplicidade por data local confirmada. Teste Chromium simula endpoint desabilitado, resposta inválida, perda de confirmação, reenvio, reconexão, conflito e encerramento explícito. A rota continua desabilitada por padrão. Não substitui teste real de Supabase nem validação das escritas online concorrentes.

### Financeiro — protótipo de sincronização no servidor
Rota /api/offline/despesas, flag OFFLINE_EXPENSE_SYNC_ENABLED desabilitada por padrão. RPC pública invoker chama implementação privilegiada em esquema interno não exposto, com autorização explícita de proprietário, recibo privado e validação do centro ativo. Valor em centavos, situação, competência, vencimento, pagamento e destino de custo preservados. Reenvio idêntico confirma; despesa semelhante com outro UUID exige revisão (não mescla automaticamente). Exclusão/alteração oficial não é sobrescrita. Somente despesas manuais; não movimenta estoque, não cria receitas, não quita contas preexistentes. Bloqueio por fazenda coordena chamadas offline; caminhos online ainda exigem revisão de concorrência. QA sintético em PostgreSQL; nenhuma migração real. Próximo: fila local, teste integrado API/SQL, concorrência e validação de regras contábeis.

### Fila financeira e revisão local
Envio manual e opção ao reconectar, independente das demais filas. Confirmação exige UUID e booleano de reenvio; falhas e respostas inválidas mantêm a pendência. Histórico cifrado preservado na atualização, com totais locais excluindo itens confirmados. Conflitos são encerrados explicitamente após conferência, sem alterar o financeiro oficial. Teste de navegador com endpoint simulado confere centavos, vencimento, centro e classificação de venda/benfeitoria. Ainda faltam integração das rotas reais de leite e despesas com SQL, validação contábil com dados sintéticos e concorrência com caminhos online; flags permanecem desativadas.
