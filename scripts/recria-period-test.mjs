import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import ts from 'typescript';
const src=await readFile(new URL('../src/lib/recria-period.ts',import.meta.url),'utf8');
const {financialPeriod}=await import('data:text/javascript;base64,'+Buffer.from(ts.transpileModule(src,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText).toString('base64'));
const base={data_competencia:'2026-12-01',status:'pago',tipo:'despesa',valor:400,destino_custo_venda:'venda'};
const rows=[{...base,id:'a'},{...base,id:'b',valor:20,destino_custo_venda:'revisar'},{...base,id:'c',tipo:'receita',valor:4680},{...base,id:'d',valor:3000,aquisicao_animal:true},{...base,id:'e',status:'cancelado'},{...base,id:'f',data_competencia:'2027-01-01'}];
const s=financialPeriod(rows,'2026-12-01','2027-01-01');
assert.deepEqual(s,{revenue:468000,expenses:342000,selected:40000,review:2000,missingPayment:4,invalid:0,balance:126000});
assert.equal(financialPeriod([...rows,rows[0]],'2026-12-01','2027-01-01').invalid,1);
assert.equal(financialPeriod([{...base,id:'x',valor:null}],'2026-12-01','2027-01-01').invalid,1);
console.log('RECRIA_PERIOD: PASS');

// Invalid input must block totals rather than becoming zero or silently vanishing.
for(const valor of ['', ' ', false, [], '1e3', '12.345', -0.001, Infinity]){
 assert.equal(financialPeriod([{...base,id:'bad',valor}],'2026-12-01','2027-01-01').invalid,1);
}
for(const data_competencia of [null,'','2026-02-30','2026-12-01T00:00:00Z']){
 assert.equal(financialPeriod([{...base,id:'bad',data_competencia}],'2026-12-01','2027-01-01').invalid,1);
}
assert.equal(financialPeriod([{...base,id:'valid',valor:'12.30',data_pagamento:'2026-12-02'}],'2026-12-01','2027-01-01').selected,1230);
assert.equal(financialPeriod([{...base,id:'valid',data_pagamento:'2026-02-30'}],'2026-12-01','2027-01-01').missingPayment,1);
assert.equal(financialPeriod([], '2027-01-01','2026-12-01').invalid,1);
assert.equal(financialPeriod([{...base,id:'large1',valor:50000000000000},{...base,id:'large2',valor:50000000000000}],'2026-12-01','2027-01-01').invalid,1);
console.log('RECRIA_PERIOD_VALIDATION: PASS (16 additional cases)');
