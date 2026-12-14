# Gate de recuperação da infraestrutura — 13/12/2026

Consulta de catálogo somente leitura. Evidência: inventario-producao-2026-12-13.json. Repetir scripts/sql/auditoria-catalogo-somente-leitura.sql antes de release. Não é baseline executável nem backup.

## Diferenças que bloqueiam ativação
- Produção: 36 tabelas públicas, todas com RLS; nenhuma com privilégios anônimos pesquisados. Nenhuma função SECURITY DEFINER pública executável por anon/authenticated. Cinco funções definer privadas e três políticas de storage exigem revisão de escopo. Contagens não demonstram isolamento efetivo.
- Exportador candidato: 48 tabelas, 32 existentes, 16 ausentes: notas_fiscais, itens_nota_fiscal, conversoes_embalagem_fiscal, receitas_racao, versoes_receita_racao, ingredientes_receita_racao, fabricacoes_racao, ingredientes_fabricacao_racao, custeios_fabricacao_racao, itens_custeio_fabricacao_racao, saldos_fabricacao_racao, estornos_fabricacao_racao, itens_estorno_fabricacao_racao, estornos_consumo_suplemento, pagamentos_transacao, estornos_pagamento. Tabelas públicas fora do exportador: documentos, fazenda_membros, fazendas, registros_ia.
- 42 versões remotas, 11 arquivos locais, 1 coincidência por versão, não equivalência de conteúdo. Nunca reaplicar histórico indiscriminadamente.
- Advisor: proteção de senhas vazadas desativada. https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection. Verificar disponibilidade no plano antes de alterar.

## Gates
1. Obter baseline DDL sanitizada em ambiente autorizado: estrutura, funções, triggers, RLS, grants, FKs, extensões, storage policies. Excluir segredos e dados de usuários; reconciliar histórico por conteúdo.
2. Reproduzir em banco isolado, aplicar candidatos na ordem de dependência e validar todas as tabelas reais do esquema. Duas contas sintéticas distintas e acesso anônimo.
3. Verificar plano e retenção dos backups gerenciados; banco não inclui bytes de storage. Validar recuperação separada de autenticação, objetos, configuração e segredos, sem registrar segredos no GitHub.
4. Conferir ambiente de homologação, nomes das variáveis, versão anterior, estratégia de retorno e compatibilidade das migrações. Rollback de deploy não desfaz migração.
5. Repetir testes autenticados, IA com foto/voz e offline no dispositivo. Não usar dados reais na homologação.

Estado bloqueado. Não aplicar migrações ou ativar flags antes de completar gates.

## Ensaio complementar sem tabelas vazias simuladas
A ordem candidata é fiscal/recebimento/conversões → receitas → fabricação → custeio → distribuição → proteção/estornos → conciliação → exportação. Dependências já existentes na fixture mensal não são recriadas. Novo script complementar carrega DDL original dos 15 módulos ausentes, incluindo catálogos, histórico e revisões; usa RPCs de fabricação/custeio/consumo/estorno com dados fictícios. Adaptador do marcador estornado_em é exclusivo da fixture e não é migração. A exportação exige 48 definições reais e compara registros de fabricação/consumo/estornos. Ainda não equivale a baseline de produção: tabelas de base são sintéticas, privilégios de leitura auxiliares e validação completa do histórico remoto permanecem pendentes. Não aplicar os scripts na produção.

## Recuperação relacional do manifesto completo
49177564798 integralmente aprovado: 48 definições de tabelas sem stubs, dados de fabricação e consumo, bloqueios de acesso. Novo ensaio reconstrói todas as 48 tabelas exportadas em namespace temporário, incluindo checks, índices únicos e FKs internas; preserva dados e testa rejeição de vínculo inválido. Identidade da fazenda fornecida pela fixture, vínculos externos reportados e excluídos. Não restaura contas Auth, objetos storage, segredos, políticas ou funções por este caminho lógico. A recuperação integral de infraestrutura continua bloqueada. Novo teste ainda precisa passar na CI.

## Recuperação física ampliada
49184942666 aprovado: 48 tabelas restauradas, 45 com dados, 874 registros e 98 FKs internas, sem vínculos externos excluídos, alteração órfã rejeitada. Novo ensaio mantém explicitamente apenas a fixture descartável ampliada após a recuperação lógica, faz pg_dump e pg_restore em banco novo, compara hashes de dados e DDL/ACL/RLS, e exportações v2 antes/depois. Reenvios idempotentes de nota, parcelas, estornos financeiros, fabricação e consumo são confirmados com COMMIT e comparação posterior dos dados, não apenas rollback. Teste não restaura projeto Supabase/Auth/storage reais; não representa plano de recuperação integral da infraestrutura. CI pendente. Nenhuma alteração em produção.

## Recuperação ampliada aprovada
49188088711: 57 tabelas físicas recuperadas com dados e esquema idênticos, replays confirmados com commit. Pré-migração de produção somente leitura aprovada nos indicadores pesquisados; veja docs/preflight-migracao-v3.md. A ausência de ambiente Supabase separado e baseline completa mantém a publicação bloqueada.
