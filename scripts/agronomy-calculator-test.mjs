import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import ts from 'typescript';
const js=ts.transpileModule(readFileSync(new URL('../src/lib/agronomy-calculator.ts',import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;
const {lime,soilStock,fertilizer,pastureTargets,nutrientProduct,productBudget,classifyMehlich}=await import('data:text/javascript;base64,'+Buffer.from(js).toString('base64'));
assert.equal(lime({ha:13,ctc:4,vAtual:20,vAlvo:50,prnt:80}).tHa,1.5);
assert.equal(lime({ha:13,ctc:4,vAtual:20,vAlvo:50,prnt:80}).totalT,19.5);
assert.equal(lime({ha:13,ctc:4,vAtual:60,vAlvo:50,prnt:80}).tHa,0);
assert.equal(lime({ha:13,ctc:4,vAtual:20,vAlvo:50,prnt:0}),null);
assert.equal(soilStock({ha:13,atual:5,alvo:10,unidade:'mg/dm3',profundidadeCm:20}).kKgHa,10);
assert.ok(Math.abs(soilStock({ha:13,atual:5,alvo:10,unidade:'mg/dm3',profundidadeCm:20}).k2oKgHa-12.05)<1e-9);
assert.equal(soilStock({ha:1,atual:0,alvo:1,unidade:'cmolc/dm3',profundidadeCm:20}).kKgHa,782);
const f=fertilizer({ha:13,n:100,p:60,k:100,formulaKgHa:200,formulaN:4,formulaP:30,formulaK:10,ureiaN:46,fosfatoP:18,kclK:60});assert.equal(f.produtos[1].kgHa,200);assert.equal(f.produtos[2].kgHa,0);assert.ok(Math.abs(f.produtos[3].kgHa-133.3333333)<1e-6);
assert.equal(pastureTargets({fase:'manutencao',nivel:'alto',classeP:'alta',classeK:'baixa',argila:20,nIntensivo:null}).N,null);
assert.equal(pastureTargets({fase:'manutencao',nivel:'alto',classeP:'alta',classeK:'baixa',argila:20,nIntensivo:null}).K2O,200);
assert.equal(pastureTargets({fase:'formacao',nivel:'medio',classeP:'baixa',classeK:'media',argila:20,nIntensivo:null}).P2O5,70);
console.log('AGRONOMY_CALCULATOR_QA: PASS (lime, K units, NPK credit and regional table cases)');

const u=nutrientProduct({ha:10,nutriente:'N',metaKgHa:90,creditoKgHa:0,teorPct:45,priceKg:3,bagKg:50,firstPct:60});
assert.equal(u.kgHa,200);assert.equal(u.totalKg,2000);assert.equal(u.bags,40);assert.equal(u.cost,6000);assert.equal(u.firstKg,1200);assert.equal(u.secondKg,800);
const k=nutrientProduct({ha:13,nutriente:'K2O',metaKgHa:100,creditoKgHa:40,teorPct:60,priceKg:null,bagKg:50,firstPct:50});assert.equal(k.kgHa,100);assert.equal(k.bags,26);assert.equal(k.cost,null);
const p=nutrientProduct({ha:1,nutriente:'P2O5',metaKgHa:50,creditoKgHa:30,teorPct:20,priceKg:2,bagKg:60,firstPct:50});assert.equal(p.totalKg,100);assert.equal(p.bags,2);assert.equal(p.purchaseCost,240);assert.equal(p.leftoverKg,20);
assert.equal(productBudget({ha:1,kgHa:0,priceKg:null,bagKg:50,firstPct:60}).bags,0);
assert.equal(productBudget({ha:1,kgHa:10,priceKg:-2,bagKg:50,firstPct:60}),null);
assert.equal(productBudget({ha:1,kgHa:10,priceKg:2,bagKg:0,firstPct:60}),null);
console.log('FERTILIZER_BUDGET_QA: PASS (N/P/K, credits, bags, split, missing prices and invalid input)');

assert.deepEqual(classifyMehlich({p:5,k:40,argila:40,pMethod:'Mehlich-1',kMethod:'Mehlich 1'}),{P:'baixa',K:'baixa'});assert.deepEqual(classifyMehlich({p:12,k:61,argila:10,pMethod:'Mehlich 1',kMethod:'Mehlich 1'}),{P:'media',K:'alta'});assert.equal(classifyMehlich({p:12,k:61,argila:10,pMethod:'Resina',kMethod:'Mehlich 1'}),null);assert.equal(classifyMehlich({p:10.5,k:40.5,argila:10,pMethod:'Mehlich 1',kMethod:'Mehlich 1'}).P,null);console.log('SOIL_CLASS_QA: PASS');
