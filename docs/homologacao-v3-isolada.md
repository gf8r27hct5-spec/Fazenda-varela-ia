# Homologação autenticada V3 — ambiente separado

CI 49196954545 integralmente aprovada: 49 tabelas lógicas, 876 linhas, 100 FKs; recuperação física de 58 tabelas, reenvios idempotentes inclusive ajuste de inventário.

O workflow manual homologacao-v3-isolada.yml não publica, não aplica migrações, não aciona modelo real e não executa suíte de gravação. Executa somente leitura autenticada com flags experimentais desligadas. Requer branch v3-offline-first protegida, autorização do ambiente Homologação V3 e variável de repositório QA_V3_AUTH_ENABLED=true. Administrador precisa configurar um projeto Supabase separado, com esquema compatível e uma única fazenda sintética "Fazenda teste V3" visível ao proprietário de teste. Não usar o projeto real, nem criar infraestrutura paga sem aprovação.

Variáveis do ambiente: QA_V3_PROJECT_REF, QA_V3_SUPABASE_URL, QA_V3_FARM_NAME, QA_V3_FARM_SHA256. Secrets: QA_V3_PUBLISHABLE_KEY, QA_V3_EMAIL, QA_V3_PASSWORD. Usar hash SHA256 do UUID da fazenda sintética, nunca registrar credenciais ou dados reais no GitHub. Antes de build, script exige URL exata do projeto separado, proíbe referência de produção, rejeita defaults/secret key, autentica com getUser, verifica proprietário, nome e hash da única fazenda visível. Não imprime dados de login. A regressão sem credenciais exercita caminhos de erro.

A execução depende de ambiente e credenciais ainda não provisionados; não disparar agora. Os testes reais de gravação, flags ativadas, IA multimídia e migração completa precisam de etapas próprias após baseline sanitizada. O workflow é preparação, não aprovação autenticada.
