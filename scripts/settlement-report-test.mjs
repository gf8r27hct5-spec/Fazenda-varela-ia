import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import ts from 'typescript';
async function load(name){const source=await readFile(new URL('../src/lib/'+name+'.ts',import.meta.url),'utf8');const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;return import('data:text/javascript;base64,'+Buffer.from(js).toString('base64'));}
const {settlementProjection}=await load('settlement-projection');
const {settlementReport}=await load('settlement-report');
const tx=[{id:'a',tipo:'despesa',valor:5000,status:'pendente',data_competencia:'2026-11-10',data_pagamento:null,data_vencimento:'2026-12-20',centro_custo_id:'corte'},{id:'b',tipo:'receita',valor:8000,status:'pendente',data_competencia:'2026-12-01',data_pagamento:null,data_vencimento:'2026-12-22',centro_custo_id:'corte'},{id:'c',tipo:'despesa',valor:300,status:'pago',data_competencia:'2026-12-02',data_pagamento:'2026-12-02',centro_custo_id:'leite'},{id:'d',tipo:'despesa',valor:100,status:'pago',data_competencia:'2026-12-02',data_pagamento:null},{id:'e',tipo:'despesa',valor:50,status:'cancelado',data_competencia:'2026-12-02'}];
const parts=[{id:'p1',transacao_id:'a',valor:2000,data_pagamento:'2026-11-30'},{id:'p2',transacao_id:'a',valor:3000,data_pagamento:'2026-12-05'},{id:'p3',transacao_id:'b',valor:4000,data_pagamento:'2026-12-03'}];
const reversals=[{id:'r1',pagamento_id:'p1',data_estorno:'2026-12-06'}];
const ledger=settlementProjection(tx,parts,reversals);
const dec=settlementReport(ledger,'2026-12-01','2026-12-31');
assert.equal(dec.revenue,800000);assert.equal(dec.expense,40000);assert.equal(dec.result,760000);assert.equal(dec.cashIn,400000);assert.equal(dec.cashOut,130000);assert.equal(dec.cashNet,270000);assert.equal(dec.grossPayments,330000);assert.equal(dec.reversedPayments,200000);assert.equal(dec.payable,200000);assert.equal(dec.receivable,400000);assert.equal(dec.duePayable,200000);assert.equal(dec.dueReceivable,400000);assert.equal(dec.undated,1);
const nov=settlementReport(ledger,'2026-11-01','2026-11-30');assert.equal(nov.expense,500000);assert.equal(nov.cashOut,200000);assert.equal(nov.duePayable,0);
const corte=settlementReport(ledger,'2026-12-01','2026-12-31','corte');assert.equal(corte.cashOut,100000);assert.equal(corte.payable,200000);
const leite=settlementReport(ledger,'2026-12-01','2026-12-31','leite');assert.equal(leite.cashOut,30000);assert.equal(leite.payable,0);
const unknown=settlementReport(ledger,'2026-12-01','2026-12-31','sem-centro',['corte','leite']);assert.equal(unknown.expense,10000);assert.equal(unknown.undated,1);
assert.throws(()=>settlementReport(ledger,'2026-12-31','2026-12-01'));
console.log('SETTLEMENT_REPORT_QA: PASS (23 assertions)');

const empty=settlementReport(settlementProjection([],[]),'2026-12-01','2026-12-31');assert.equal(empty.reversedPayments,0);assert.equal(empty.reversedReceipts,0);assert.equal(empty.cashNet,0);
console.log('SETTLEMENT_ZERO_QA PASS');
