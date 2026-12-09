import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
const compile=p=>ts.transpileModule(readFileSync(new URL(p,import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const modules={};for(const [name,path] of [['./fiscal-history','../src/lib/fiscal-history.ts'],['prices','../src/lib/fiscal-purchase-prices.ts']]){const m={exports:{}};new Function('exports','require','module',compile(path))(m.exports,n=>{if(!modules[n])throw Error('unexpected import');return modules[n]},m);modules[name]=m.exports}
const {fiscalPurchasePrices:calc,comparableQuantity:q}=modules.prices;
const line=(id,description,unit,quantity,originalCents,status='pago')=>({id,description,unit,quantity,originalCents,status});
const note=(id,emission,supplier,items,status='pago')=>({id,emission,supplier,items,status});
const notes=[
 note('a','2026-12-01','Loja A',[line('i1','Milho','KG',100,17000),line('i2','Soja','kg',20,8000)]),
 note('b','2026-12-05','Loja B',[line('i3','MILHO','kg',200,38000),line('i4','Milho','saco',4,38000),line('i5','Milho','g',100000,18000)]),
 note('c','2026-12-05','Loja A',[line('i6','Milho','kg',100,17000),line('i7','Milho especial','kg',10,3000),line('i8','Milho','L',10,3000)]),
 note('d','2026-12-06','Loja A',[line('i9','Milho','kg',100,9000,'cancelado')],'cancelado'),
 note('e','2026-12-06','Loja C',[line('i10','Milho','kg',100,5000)],'divergente'),
 note('f','2026-12-06','Loja C',[line('i11','Milho','kg',null,5000)]),
 note('g','2026-12-06','Loja C',[line('i12','Milho','kg',100,5000,'divergente')],'parcial')
];
let count=0;const check=f=>{f();count++};const result=calc(notes),p=result.products.find(p=>p.name.toLowerCase()==='milho'&&p.unit==='kg');
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-9);
check(()=>assert.equal(p.documents,3));check(()=>assert.equal(p.lines,4));check(()=>assert.equal(p.quantity,500));check(()=>assert.equal(p.totalCents,90000));check(()=>close(p.average,1.8));check(()=>close(p.latestPrice,1.825));check(()=>close(p.previousPrice,1.7));check(()=>assert.equal(p.changePct,7.35));check(()=>close(p.lowest,1.7));check(()=>assert.equal(p.latestDate,'2026-12-05'));check(()=>assert.equal(p.suppliers[0].name,'Loja A'));check(()=>close(p.suppliers[0].average,1.7));check(()=>close(p.suppliers[1].average,560/300));check(()=>assert.equal(p.suppliers[0].documents,2));check(()=>assert.equal(result.products.length,4));check(()=>assert.equal(result.included,7));check(()=>assert.equal(result.excluded,5));check(()=>assert.equal(calc(notes,'soja').products.length,1));check(()=>assert.equal(calc(notes,'soja').included,1));check(()=>assert.equal(calc(notes,'soja').excluded,0));check(()=>assert.equal(calc(notes,'milho especial').products.length,1));check(()=>assert.equal(calc([notes[0],notes[0]]).included,0));check(()=>assert.equal(calc([note('x','2026-12-01','A',[line('dup','Milho','kg',1,100),line('dup','Milho','kg',1,100)])]).included,0));check(()=>assert.deepEqual(q('g',1000),{unit:'kg',quantity:1}));check(()=>assert.deepEqual(q('ml',500),{unit:'L',quantity:0.5}));check(()=>assert.equal(q('saco',10),null));check(()=>assert.equal(q('caixa',10),null));check(()=>assert.equal(q('kg',0),null));check(()=>assert.equal(q('constructor',10),null));check(()=>assert.equal(calc([note('z','2026-12-01','',[line('z1','Milho','kg',1,100)])]).products[0].suppliers.length,0));check(()=>assert.equal(calc([notes[0]]).products[0].changePct,null));
console.log('FISCAL_PURCHASE_PRICES_QA: PASS ('+count+' assertions)');
