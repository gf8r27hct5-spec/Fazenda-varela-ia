# Checklist de publicação — módulo agrícola

Base homologada: 13dca586e6b3938d101ce292327c8f195dcda407. Quatro workflows aprovados: 48844724637 (IA real, PNG/PDF sintéticos), 48844724387 (42 verificações de navegador), 48844724504 (concorrência fiscal), 48844724396 (testes sem credenciais).

## Referência técnica
- Embrapa Pará 2020, capítulo Pastagem cultivada, pp. 385–389, tabelas 3–6: conferência visual dos valores de P e K de formação/manutenção, N de referência e V para intensificação. https://www.infoteca.cnptia.embrapa.br/infoteca/bitstream/doc/1127331/1/LV-RecomendacaoSolo-2020-385-392.pdf
- Capítulo Interpretação dos resultados, p.63, tabelas 1–2: faixas de P por textura, K, método Mehlich 1. https://www.infoteca.cnptia.embrapa.br/infoteca/bitstream/doc/1127238/1/LV-RecomendacaoSolo-2020-63-66.pdf
- A revisão documental não equivale a prescrição de um agrônomo. A classificação fracionária não explícita, classe muito alta e laudo incompatível requerem revisão. O orçamento em duas parcelas é hipotético, não substitui cronograma agronômico.

## Gates
1. CI sem credenciais, compilação, auditoria e concorrência aprovadas no candidato.
2. Homologação autenticada com conta QA, incluindo calagem, NPK, orçamento, troca de metas e revisão de laudo com resposta simulada; três resoluções. Não gravar dados.
3. Verificar integração da IA real na revisão final e estado READY do deploy Vercel. Teste de extração real usa documentos sintéticos; não comprova leitura de qualquer laudo.
4. Confirmar commit, branch de produção, configuração do deploy e rollback. Preservar RLS e flags de módulos não homologados; nenhuma migração ou gravação na fazenda real.
5. Publicar versão aprovada e conferir domínio oficial. Se regressão, retornar à versão anterior. Novas culturas e alterações de schema serão desenvolvidas separadamente.
