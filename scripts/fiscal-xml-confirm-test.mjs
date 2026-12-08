import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
const compile=p=>ts.transpileModule(readFileSync(new URL(p,import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const modules={};
for(const [name,path] of [['./fiscal-key','../src/lib/fiscal-key.ts'],['./sale-cost-classification','../src/lib/sale-cost-classification.ts'],['confirm','../src/lib/fiscal-xml-confirm.ts']]){const m={exports:{}};new Function('exports','require','module',compile(path))(m.exports,n=>{if(!modules[n])throw Error('unexpected import');return modules[n]},m);modules[name]=m.exports}
const {validateXmlConfirmation:validate}=modules.confirm;
const today='2026-12-08';
const b={confirmar:true,documento:{key:'15261212345678000195650010000001231123456781',model:'65',supplier:'Fornecedor QA',number:'123',series:'1',emission:'2026-12-01',totalCents:85000,items:[{number:1,description:'Milho',unit:'kg',quantity:500,grossCents:86000,discountCents:1000,netCents:85000}],installments:[{number:'001',due:'2026-12-31',valueCents:85000}]},classificacoes:[{number:1,categoria:'Ração',centro:'corte',destino:'venda'}],status:'pendente',vencimento:'2026-12-31',pagamento:''};
let count=0;
assert.equal(validate(b,today).items[0].valor_centavos,85000);count++;
assert.equal(validate(b,today).items[0].quantidade,500);count++;
assert.equal(validate(b,today).number,'123-1');count++;
assert.equal(validate({...b,status:'pago',pagamento:'2026-12-02'},today).status,'pago');count++;
for(const mutate of [x=>x.confirmar=false,x=>x.documento.key='PIX',x=>x.documento.model='55',x=>x.documento.number='124',x=>x.documento.series='2',x=>x.documento.emission='2026-11-01',x=>x.documento.emission='2026-12-31',x=>x.documento.totalCents=84999,x=>x.documento.items[0].discountCents=1,x=>x.documento.items[0].quantity=-1,x=>x.classificacoes[0].centro='',x=>x.classificacoes[0].destino='wrong',x=>x.documento.installments.push({...x.documento.installments[0]}),x=>x.documento.installments[0].valueCents=1,x=>x.vencimento='2026-12-30',x=>x.pagamento='2026-12-03',x=>x.vencimento=null,x=>x.documento.items.push({...x.documento.items[0]}),x=>x.status='unknown']){
 const x=structuredClone(b);mutate(x);assert.throws(()=>validate(x,today));count++;
}
console.log('FISCAL_XML_CONFIRM_QA: PASS ('+count+' assertions)');
