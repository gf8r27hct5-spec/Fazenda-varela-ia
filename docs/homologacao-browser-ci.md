# Homologação de interface (sem ChatGPT Work)
O workflow `.github/workflows/homologacao-interface.yml` executa o Playwright contra o build local do commit, em Chromium, 390x844, 768x1024 e 1440x900. Não altera o deployment de produção.
## Etapa pública
A cada push na branch de desenvolvimento, compila o código com configuração Supabase apontada para loopback sem serviço (nenhum dado real), verifica login, cadastro, recuperação, páginas protegidas, backup 401 e ausência de rolagem horizontal/erros JavaScript. Não envia e-mails nem senhas. A aprovação depende do resultado efetivo do GitHub Actions.
## Etapa autenticada
Use exclusivamente uma conta de teste que possua uma fazenda independente. Não use senha pessoal, conta de produção, chave service-role, token ou cookies reais no repositório.
1. Proteja a branch desenvolvimento-v2-financeiro com regras de revisão e controle de alterações. Não habilite credenciais em branch desprotegida. Crie um Environment chamado Homologação; restrinja-o à branch de desenvolvimento e exija revisão obrigatória do candidato pelo proprietário, sem bypass administrativo.
2. Em Settings > Environments > Homologação, adicione os secrets QA_EMAIL e QA_PASSWORD; adicione a variável QA_FARM_NAME com o nome exato da fazenda de teste (não da fazenda real).
3. Em Settings > Secrets and variables > Actions > Variables, adicione QA_AUTH_ENABLED=true somente depois dessas verificações. O job autenticado exige github.ref_protected, a variável habilitada e aprovação dos testes públicos e da auditoria de dependências.
4. Um novo push aprovado na branch dispara o workflow. Após integração futura do workflow à branch padrão, também é possível usar Run workflow. Verifique ambos os jobs na aba Actions: skipped não significa aprovado.
O job autenticado compila localmente o candidato com a configuração pública do projeto, entra pela interface oficial, verifica o nome da fazenda antes de consultar os módulos, navega e valida os filtros, confere o checksum do backup em memória e encerra a sessão. Não cria ou exclui registros; a validação de gravação exige uma fixture isolada e separada. Não publica traces, screenshots com dados privados, cookies, senhas ou backup.
## Limites e liberação
Este workflow testa o candidato local, não o deployment protegido da Vercel. Confirme também o build e a proteção da URL de preview do mesmo commit, além de validar operações de gravação em fazenda fictícia e a recuperação integral da infraestrutura. Não promover automaticamente. Não contornar as proteções de credenciais se o plano não permitir ambiente protegido; usar homologação manual em navegador comum com a conta de teste.

## Ativação assistida
Em 08/12/2026, a configuração do ambiente Homologação, secrets de QA, variável da fazenda, proteção da branch e variável de ativação foi realizada pelo proprietário. O primeiro teste autenticado permanece condicionado à aprovação manual do candidato e ao resultado efetivo do workflow; nenhuma credencial deve ser exibida ou recuperada.
