# Gate de publicação — 11/12/2026

## Evidências do candidato 9eee997f37ef1303ffed0fbadca79a236ff52e87
- Homologação autenticada somente leitura: 42/42, celular/tablet/computador, [execução 48762744447](https://github.com/gf8r27hct5-spec/Fazenda-varela-ia/actions/runs/48762744447).
- IA real: leitura fiscal, conversa, voz e transcrição com dados sintéticos, [48762744635](https://github.com/gf8r27hct5-spec/Fazenda-varela-ia/actions/runs/48762744635). A reprodução no navegador foi testada com áudio sintético; o microfone e a reprodução reais no iPhone continuam pendentes.
- Concorrência fiscal e estoque: testes em PostgreSQL descartável, não ativam recursos experimentais.
- Restauração lógica em tabelas temporárias: 32 tabelas, 20 registros da fazenda QA, 77 FKs internas, JSON idêntico. Não é restauração integral do projeto.
- Simulação de sete dias: em memória, não sete dias de gravações reais.

## Próximo gate: gravação isolada
O prefixo de commit aciona a suíte existente de gravação após os testes de leitura. Exige ambiente Homologação protegido, aprovação e correspondência do hash da fazenda QA e nome Fazenda teste. São exercitados lote, animal de corte, duplicidade, pesagem, estoque, vaca leiteira, produção, despesa, rejeição de valor negativo e preservação de registros existentes. Os registros fictícios permanecem na QA para auditoria. Não executar com a conta real.

## Recuperação da infraestrutura
Auditoria de metadados: 42 versões de migração registradas no Supabase, todas com SQL no histórico; 11 arquivos de migração no diretório do repositório, apenas uma versão coincide literalmente. 25 registros contêm padrões SQL que exigem revisão de conteúdo (DML, credenciais, autenticação ou funções relacionadas); isso não demonstra exposição de segredos. Não copiar indiscriminadamente SQL histórico para o GitHub e não reaplicar migrações históricas em produção.
1. Inventariar e reconciliar as versões e seu conteúdo, incluindo diferenças de nomenclatura e migrações manuais.
2. Construir baseline de esquema sanitizada, sem dados de usuários, hashes de senha, chaves, tokens ou identificadores de contas; comparar tabelas, colunas, funções, RLS, permissões, gatilhos, FKs, extensões e políticas de storage.
3. Validar baseline em banco descartável, sem apontar para o banco real; testar importação de dados fictícios e autenticação de teste. Não criar projeto pago sem aprovação.
4. Separar o backup lógico do aplicativo das contas de autenticação, objetos do storage, configuração de infraestrutura e segredos; documentar restauração por administrador em ambiente isolado e validar integridade. Não presumir que um backup gerenciado está disponível sem verificar plano e retenção.
5. Conferir versão de produção anterior e plano de retorno no Vercel, preparar candidato com as variáveis do ambiente correto e manter flags experimentais desativadas. Não promover antes dos gates.
6. Registrar o resultado físico no iPhone e os resultados da gravação; publicar apenas após validação e autorização no escopo acordado.

Estado: recuperação integral pendente. Não houve alteração de dados reais nesta auditoria.
