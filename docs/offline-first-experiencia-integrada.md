# V3 — offline integrado à experiência normal (decisão de produto de 16/12/2026)

A homologação física identificou atrito: a tela offline separada bloqueia ao ocultar a página, exigindo uma segunda senha repetidamente; o usuário conseguiu registrar uma pesagem local, mas ainda não há recibo de sincronização no banco de homologação. Não declarar o ciclo completo aprovado.

## Requisito de liberação
O usuário opera nas telas normais, com o mesmo botão Salvar dados, sem abrir uma segunda área offline nem digitar outra senha a cada retorno. Primeira tela prioritária: plano ativo/consumo de suplementação (incluindo painel diário de alimentação), seguida das demais cinco operações já previstas. Não adicionar módulos nem contratar infraestrutura.

## Arquitetura
- Shell de interface compartilhado e versionado, sem armazenar HTML/RSC autenticado ou tokens no Cache Storage. Dados mínimos e planos ativos no IndexedDB, isolados por conta e fazenda, com identificação de atualização e fila de operações durável. Carregar a partir do servidor quando conectado, disponibilizar a última cópia quando desconectado; distinguir saldo confirmado de previsão local.
- Dispositivo pessoal: ativação explícita uma vez durante sessão autenticada. Projetar desbloqueio local usando proteção de dispositivo e, onde disponível, autenticação do aparelho. Acesso conveniente sem senha adicional repetida exige avaliar a proteção efetiva no Safari/PWA e o risco de sessão/dispositivo compartilhado; não guardar senha da conta ou chave de serviço no navegador. Não remover a cifragem ou a proteção de outra conta para contornar o problema. Logout/troca de usuário deve bloquear acesso anterior sem descartar pendências.
- Usar um único fluxo de gravação por operação, inclusive online: validar e persistir localmente antes da transmissão, UUID estável, mesma RPC idempotente e confirmação do servidor. Nunca usar server action online como fallback após resposta perdida; pode duplicar baixa de estoque. Exibir estado salvo localmente, enviando, confirmado, conflito, sessão expirada. Retentar com backoff ao voltar conexão, abrir/reabrir app ou clicar sincronizar; usar conectividade real além de navigator.onLine. Não prometer execução em segundo plano com Safari fechado.
- Consumo de suplemento: preservar lote, insumo, plano, data, gramas, cabeças, classificação e confirmação da retirada. Reutilizar regras atuais de estoque e deduplicação; nunca confirmar baixa no servidor antes do recibo. Nota fiscal deve preservar revisão/consentimento de envio; estornos e exclusões fora da fila até homologação específica.
- Migração compatível com a cópia cifrada anterior: desbloquear/importar uma única vez se necessário, preservar IDs, conteúdo, conflitos e histórico. Não apagar armazenamento, nem fazer novo download que substitua rascunhos pendentes. A sessão normal online e a propriedade validada no servidor continuam obrigatórias para transmitir.

## Critérios de aceite em homologação
1. Autenticar uma vez e ativar dispositivo pessoal; carregar plano/lote/estoque fictício no fluxo normal.
2. Ativar modo avião no iPhone; retornar à mesma tela sem nova senha e salvar consumo com confirmação de armazenamento local.
3. Fechar/reabrir e confirmar persistência e isolamento; a interface informa o estado da última cópia.
4. Reconectar com app aberto; receber confirmação automática, consultar baixa exata de estoque e um único lançamento no Supabase. Repetir após resposta perdida e após sessão expirada; nenhum lançamento duplicado.
5. Conflito real de estoque/data/lote e outra conta devem preservar pendência, sem exposição de dados ou baixa incorreta.
6. Validar as outras operações já contempladas (pesagem, leite, despesa, silagem, nota revisada) e caminhos de saída/recuperação do aparelho. WebKit simulado não substitui iPhone físico.
7. Não promover produção até validação autenticada, backup recuperável, migração controlada e aceite do usuário.

A implementação anterior permanece em homologação como referência de segurança e mecanismo de recuperação de pendências. Este documento muda o critério de experiência de uso; não representa código integrado pronto nem liberação de produção.
