# Recuperação da infraestrutura — procedimento de administrador

O repositório é público. **Nunca** armazenar nele dumps de dados, SQL histórico bruto, arquivos de backup, senhas, chaves, cookies ou variáveis de ambiente reais. Guardar as cópias em armazenamento privado criptografado, com acesso limitado ao administrador. Não solicitar credenciais por chat.

## Estado verificado em 11/12/2026
- Versão de aplicação homologada: a3cd320bda1f6e8510c58272b2332ac510532c20. As quatro suítes concluíram com sucesso; 53 verificações de interface e escrita QA aprovadas.
- Nova restauração lógica: 32 tabelas, 30 registros fictícios e 77 FKs internas; conteúdo idêntico. Somente tabelas temporárias, rollback. Não equivale à restauração integral de projeto.
- Supabase gratuito: não presumir disponibilidade de backups diários gerenciados.
- Inventário: 36 tabelas públicas, 450 colunas, 97 políticas, 86 FKs, 21 funções públicas, 23 privadas, 22 gatilhos públicos, 1 bucket, 3 políticas de storage e 42 migrações. Todas as tabelas públicas com RLS. Esses números são referência de auditoria, não prova isolada de equivalência de esquema.
- O histórico de migração existe no banco; os timestamps do GitHub divergem. Não reaplicar indiscriminadamente as versões antigas.
- Nenhum objeto de storage foi encontrado na auditoria; verificar novamente antes de backup.
- Teste físico de microfone/reprodução no iPhone ainda pendente.

## Backup completo, fora do GitHub

Usar computador de administrador com Supabase CLI e Docker, conforme documentação oficial:
https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore
https://supabase.com/docs/guides/platform/backups

Conferir versão da CLI e executar supabase db dump --help. Seguir os comandos oficiais de exportação de roles.sql, schema.sql, data.sql, history_schema.sql e history_data.sql, mantendo o destino fora de qualquer repositório. A string de conexão deve ser preenchida localmente pelo administrador; não copiá-la para logs, commits ou mensagens. Não resetar a senha desnecessariamente. Usar janela sem gravações para evitar inconsistências entre os arquivos. Exportar customizações de auth/storage (incluindo políticas) conforme o guia, inventariar extensões e serviços e copiar objetos de storage separadamente. Manter registro de configuração de Auth, Vercel e variáveis somente por nome; segredos devem permanecer em cofre privado. Verificar funções de borda e demais recursos usados. Validar integridade e criptografar antes de transferir cópias.

Executar scripts/sql/inventario-recuperacao.sql na origem e no destino descartável. Comparar também definições, grants, funções, políticas e índices, não apenas contagens. Restaurar exclusivamente em projeto/instância isolados, seguindo a documentação; jamais usar a URL do banco real como destino. Não contratar projeto pago sem autorização. Testar login, isolamento, dados, integridade referencial, operações e backup. Descartar cópias de teste de dados reais de modo seguro.

## Publicação
Manter a versão a3cd320 congelada até a confirmação dos gates de recuperação e teste físico. O procedimento aqui foi documentado; dump integral e restauração integral ainda não foram executados. Nenhuma alteração no schema ou dados de produção é necessária para este roteiro.
