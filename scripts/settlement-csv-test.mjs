import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
async function load(name){const s=readFileSync(new URL('../src/lib/'+name+'.ts',import.meta.url),'utf8');return import('data:text/javascript;base64,'+Buffer.from(ts.transpileModule(s,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText).toString('base64'));}
const {settlementCsv}=await load('settlement-csv'),{settlementProjection}=await load('settlement-projection');
const entries=[{id:'a',tipo:'despesa',valor:4000,status:'pendente',data_competencia:'2026-11-20',data_pagamento:null,data_vencimento:'2026-12-20',centro_custo_id:'corte',descricao:'=1+1'},{id:'b',tipo:'receita',valor:100,status:'pago',data_competencia:'2026-12-01',data_pagamento:'2026-12-01',centro_custo_id:'leite'}];
const parts=[{id:'p1',transacao_id:'a',valor:1500,data_pagamento:'2026-12-01'},{id:'p2',transacao_id:'a',valor:2500,data_pagamento:'2026-12-02'}],reversals=[{id:'r1',pagamento_id:'p2',data_estorno:'2026-12-03'}];
const ledger=settlementProjection(entries,parts,reversals),centers=[{id:'corte',nome:'Corte'},{id:'leite',nome:'Leite'}];
const cash=settlementCsv(ledger,'caixa','2026-12-01','2026-12-31','corte',centers),rows=cash.split('\r\n');
assert.equal(rows.length,4);assert.ok(rows[1].endsWith('"1500,00"'));assert.ok(rows[2].endsWith('"2500,00"'));assert.ok(rows[3].endsWith('"-2500,00"'));assert.ok(rows[1].includes("\"'=1+1\""));assert.ok(!cash.includes('"4000,00"'));
const open=settlementCsv(ledger,'abertos','2026-12-01','2026-12-31','geral',centers);
assert.equal(open.split('\r\n').length,2);assert.ok(open.endsWith('"4000,00";"1500,00";"2500,00"'));
assert.equal(settlementCsv(ledger,'caixa','2026-12-01','2026-12-31','leite',centers).split('\r\n').length,2);
assert.equal(settlementCsv(ledger,'caixa','2026-11-01','2026-11-30','geral',centers).split('\r\n').length,1);
assert.throws(()=>settlementCsv(ledger,'caixa','2026-12-01','2026-12-31','inexistente',centers));
console.log('SETTLEMENT_CSV_QA PASS separate cash/open bases, negative reversal, residual balance, center/date filters and CSV injection protection');
