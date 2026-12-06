# Homologação — pacote de publicação 07/12/2026
## Restrição
Vercel informou 402 api-deployments-free-per-day, limite de 100/dia, retryAfter 86400 s em 06/12. Não publicar hoje. Uma única publicação preview depois de 14h de Brasília em 07/12, se quota liberada. Não promover main, nem contratar serviços. Não executar os arquivos prototipo-*-nao-aplicar.sql em produção.
## Código acumulado
- Última publicação observada READY: 5361ac5a7693a82d344dacdefbf64b5421f43771.
- Branch antes do pacote: 2ae857321514680ffb10beb0d0f60ca17293b8ab.
- Após essa publicação: quitação atômica, cancelamento auditável, exportação JSON protegida (17 conjuntos, SHA-256), protótipos de parcelas e estornos, projeção e reconciliação por mês e centro.
- Novos arquivos: settlement-report.ts e settlement-report-test.mjs. A função usa valores em centavos; competência, caixa líquido, pagamentos brutos, estornos e saldos são distintos.
## Evidências locais
node scripts/settlement-projection-test.mjs: PASS (21).
node scripts/settlement-report-test.mjs: PASS (23).
tsc --noEmit --strict --target es2022 src/lib/settlement-projection.ts src/lib/settlement-report.ts: exit 0.
87 verificações anteriores aprovadas no build conhecido. 131 previstas no novo build; não afirmar que o build completo passou.
## Gate de ativação de parcelas/estornos
Ainda NÃO integrar gravação em produção. Projeção e relatório puros aprovados; falta carregar parcelas/estornos de forma consistente e adaptar painel, financeiro, IA (finance-insights, farm-assistant, farm-conversation), alertas, funcionários, custo por animal, previsão, CSV e backup. Auditar também quitação de notas, edição/cancelamento e estorno de pagamentos legados. Testar integração em ambiente isolado e concorrência real. Não aplicar os protótipos até validar tudo.
## Segurança
Advisors atuais: authenticated_security_definer_function_executable e auth_leaked_password_protection. Investigar privilégios e função antes de alterar; ativação de proteção de senhas conforme plano/disponibilidade, sem mudança de cobrança. Não imprimir segredos.
## Recuperação e interface
Exportação e reconstrução lógica testadas; restauração integral com fotos/anexos/auth ainda pendente. Não restaurar a base real. Teste visual e E2E autenticado pendentes. Verificar rota de exportação sem autenticação e download autenticado com conta de teste quando disponível.
## Publicação
Conferir branch, SHA e estado. Agrupar alterações, verificar diff e executar build. Se a branch tiver mudado, não sobrescrever; reconciliar primeiro. Registrar resultado real, sem repetir deploys se quota continuar bloqueada.
