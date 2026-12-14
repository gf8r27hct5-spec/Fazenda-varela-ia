# Pré-migração V3 — 13/12/2026

## Evidências verificadas
- CI 49188088711 integralmente aprovada: 57 tabelas físicas restauradas, dados e esquema idênticos, incluindo ACL/RLS; reenvios confirmados com commit sem duplicidades. Exportação lógica 48 tabelas, 874 registros, 98 FKs internas. Ambiente sintético, não recuperação de produção.
- Supabase conectado: um projeto ativo, nenhuma branch de desenvolvimento listada. Não criar recursos pagos automaticamente.
- Consulta somente leitura scripts/sql/preflight-v3-somente-leitura.sql executada na produção. Zero grupos duplicados de partos, zero grupos duplicados de recebimento de estoque, zero estoque positivo sem custo, zero pendências com data de pagamento, zero quitados sem data, zero pagamento anterior à competência, zero consumos antigos, zero constraints não validadas. Índices únicos compostos (fazenda_id,id) presentes nas nove tabelas examinadas.
- A inspeção de catálogo confirma os nomes nota_identidade_formato, consumos_suplementacao_fazenda_id_lote_id_estoque_id_data_c_key, movimentacoes_estoque_estoque_id_fkey e movimentacoes_estoque_lote_id_fkey, usados pelos candidatos. Nenhum dado foi corrigido ou excluído.

## Ordem candidata de revisão (não é pacote executável)
1. Base sanitizada da produção, preservar histórico, grants e políticas. Reconciliar 42 migrações registradas e 11 arquivos locais; conferir funções, defaults, índices e privilégios por coluna.
2. Fiscal: central fiscal, recebimento fiscal, conversões de embalagem. Revisar proteção de estoque e compatibilidade dos escritores antigos antes de ativar. A central altera a restrição de identidade fiscal; manter origem e histórico.
3. Receitas, fabricação, custeio, distribuição. Estorno de fabricação antes de estorno de consumo; manter snapshots históricos nulos onde não há evidência. Proteção de estoque, metadados e ajuste de inventário exigem homologação conjunta e revisão dos gatilhos, não executar scripts isoladamente. Ajustes de inventário criam tabela adicional que não consta do manifesto de backup de 48 tabelas: resolver cobertura antes de ativar, ou manter recurso desligado.
4. Parcelas, estornos financeiros, ações de parcela, conferência e exportação; manter caixa separado de competência. Revisar todos os escritores legados e a compatibilidade durante transição.
5. Offline: pesagem, leite, despesa, consumo (após estorno), silagem, nota (após fiscal), revisão de duplicidade e IA. Confirmar privacidade dos recibos internos, versão do esquema e proteção contra replay. Carência e parto único precisam de teste em baseline completa.
6. Backup v2 por último; não habilitar antes das 48 tabelas e grants/RLS reais. Validar recursos excluídos do manifesto, incluindo Auth, storage e logs/recibos privados.

## Bloqueios e critérios de parada
- Nenhuma branch de homologação Supabase identificada. Usar PostgreSQL descartável para baseline sanitizada; teste autenticado integrado exige ambiente Supabase isolado, sem apontar candidatos ao projeto real. Não usar credenciais de produção para ensaio de gravação.
- Repetir preflight imediatamente antes de migração aprovada; divergência requer revisão, nunca limpeza automática. Zero ocorrências hoje não prova todas as invariantes.
- Preservar versão anterior e backup recuperável; congelar escritas, validar RLS/ACL, recontar registros por tabela, confirmar versão das migrações, verificar plano de retorno. Rollback de Vercel não reverte SQL.
- Não aplicar migrações, alterar configuração, criar projeto ou ativar flags com esta documentação. A recuperação de infraestrutura, publicação e autenticação real permanecem bloqueadas.

## Cobertura do ajuste de inventário
O candidato v2 ainda não foi publicado. Manifesto ampliado de 48 para 49 tabelas com ajustes_inventario_estoque; exige instalar seu DDL antes da exportação, após proteção de estoque. Versão v1 publicada permanece intacta. Arquivos experimentais v2 de 48 tabelas deixam de ser aceitos pelo verificador candidato, intencionalmente para evitar recuperação incompleta. Ensaio acrescenta ajuste 70→69 kg a R$2/kg, vinculado ao movimento sem despesa; testa replay e preservação dos registros após pg_restore. Nova CI pendente. A baseline de produção e ambiente Supabase isolado continuam bloqueios.

CI 49196954545 aprovada para 49 tabelas e 58 físicas. Gate autenticado preparado em docs/homologacao-v3-isolada.md; não executado, requer ambiente separado.

## Evidência atualizada — 14/12/2026

A execução 49287064769, commit bcda2bbdc172b5d0e5f15307b87051ca291a0f73, foi aprovada nos três jobs. No catálogo capturado em PostgreSQL 17: 26 candidatos em conjunto, ACL/RLS verificadas, nenhuma função SECURITY DEFINER pública executável pelos papéis de aplicação, 61 tabelas restauradas com dados e DDL idênticos, duas exportações lógicas de 49 tabelas e seis reenvios offline confirmados com commit sem mudanças de dados. A fixture mensal independente também aprovou recuperação física de 58 tabelas.

O manifesto scripts/sql/v3-candidate-manifest.json fixa a ordem e o hash Git de cada um dos 26 arquivos ensaiados. O verificador scripts/qa-v3-candidate-manifest.py bloqueia divergências de ordem ou conteúdo antes da homologação. Manifesto exclusivamente QA: não é autorização para aplicar em produção, não resolve reconciliação do histórico remoto e não substitui nova inspeção somente leitura.

Ainda bloqueados: homologação Auth/Data API real em projeto isolado, IA foto/voz com provedor real, dispositivos físicos, recuperação de Auth/storage/configuração/segredos, reconciliação do histórico remoto, migração e publicação. Não utilizar produção como ambiente de ensaio. Nenhuma contratação de infraestrutura autorizada.
