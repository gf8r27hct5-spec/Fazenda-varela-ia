import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import ts from 'typescript';
const src=await readFile(new URL('../src/lib/receipt-vision.ts',import.meta.url),'utf8');
const js=ts.transpileModule(src,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;
const {normalizeReceipt}=await import('data:text/javascript;base64,'+Buffer.from(js).toString('base64'));
const draft={total:252,subtotal_impresso:280,desconto_geral_impresso:28,itens:[{valor:126,quantidade:2,preco_unitario_bruto_impresso:140,total_bruto_impresso:280}],alertas:[]};
assert.equal(normalizeReceipt(draft).itens[0].valor,252);
assert.match(normalizeReceipt(draft).alertas.join(' '),/recalculados/);
assert.equal(draft.itens[0].valor,126);
for(const patch of [{subtotal_impresso:null},{desconto_geral_impresso:null},{total:250},{itens:[{...draft.itens[0],preco_unitario_bruto_impresso:100}]}]){
 const r=normalizeReceipt({...draft,...patch});assert.equal(r.itens[0].valor,126);assert.match(r.alertas.join(' '),/não coincide/);
}
const multi=normalizeReceipt({total:10,subtotal_impresso:12,desconto_geral_impresso:2,itens:[{valor:4,total_bruto_impresso:4},{valor:4,total_bruto_impresso:4},{valor:4,total_bruto_impresso:4}],alertas:[]});
assert.deepEqual(multi.itens.map(i=>i.valor),[3.34,3.33,3.33]);
const mismatch=normalizeReceipt({total:100,subtotal_impresso:100,desconto_geral_impresso:0,itens:[{valor:20,total_bruto_impresso:20},{valor:60,total_bruto_impresso:60}],alertas:[]});
assert.deepEqual(mismatch.itens.map(i=>i.valor),[20,60]);assert.match(mismatch.alertas.join(' '),/não coincide/);
console.log('RECEIPT_PRINTED_AMOUNTS_QA: PASS (unit confusion, missing evidence, inconsistent quantities, cent conservation)');
