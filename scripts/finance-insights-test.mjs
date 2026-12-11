import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import ts from 'typescript';
const source=await readFile(new URL('../src/lib/finance-insights.ts',import.meta.url),'utf8');
const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;
const {financeFacts}=await import('data:text/javascript;base64,'+Buffer.from(js).toString('base64'));
const rows=[
 {tipo:'despesa',valor:252,status:'pendente',data_competencia:'2026-12-05',data_vencimento:'2027-01-04',centro_custo_id:'c',categoria:'Nutrição',fornecedor_cliente:'Teste'},
 {tipo:'despesa',valor:210,status:'pago',data_competencia:'2026-12-05',data_pagamento:'2026-12-05',centro_custo_id:'l',categoria:'Nutrição',fornecedor_cliente:'Teste'},
 {tipo:'receita',valor:600,status:'pago',data_competencia:'2026-12-05',data_pagamento:'2026-12-06',centro_custo_id:'l'},
 {tipo:'despesa',valor:100,status:'pago',data_competencia:'2026-11-04',data_pagamento:'2026-12-02'},
 {tipo:'despesa',valor:1000,status:'cancelado',data_competencia:'2026-12-05'},
 {tipo:'despesa',valor:2200,status:'pendente',data_competencia:'2027-01-01',data_vencimento:'2027-01-31'},
 {tipo:'despesa',valor:100,status:'pendente',data_competencia:'2026-11-03',data_vencimento:'2026-11-30'},
 {tipo:'despesa',valor:50,status:'pendente',data_competencia:'2026-12-06',data_vencimento:'2026-12-12'}
];
const f=financeFacts(rows,[{id:'c',nome:'Corte'},{id:'l',nome:'Leite'}],'2026-12-06',null,null);
assert.equal(f.despesas,512);
assert.equal(f.receitas,600);
assert.equal(f.resultado_registrado,88);
assert.equal(f.caixa.pagamentos,310);
assert.equal(f.compromissos.a_pagar,2602);
assert.equal(f.compromissos.vencidos,100);
assert.equal(f.compromissos.proximos_7_dias,50);
assert.equal(f.compromissos.a_pagar_proximo_mes,2452);
assert.equal(f.despesas_por_centro.find(c=>c.nome==='Corte').valor,252);
assert.equal(f.despesas_por_fornecedor.find(c=>c.nome==='Teste').valor,462);
assert.equal(f.comparacao_mes_ate_hoje.variacao_percentual,156);
assert.equal(financeFacts(rows,[],'2026-12-06','2027-01-01','2027-01-31').despesas,2200);
console.log('FINANCE_INSIGHTS_TEST: PASS (12 assertions)');

assert.equal(f.comparacao_mes_ate_hoje.diferenca_reais,312);
assert.equal(f.comparacao_mes_ate_hoje.lancamentos_atual,3);
assert.equal(f.comparacao_mes_ate_hoje.lancamentos_anterior,2);
assert.equal(financeFacts([],[],'2026-03-31',null,null).comparacao_mes_ate_hoje.fim_anterior,'2026-02-28');
