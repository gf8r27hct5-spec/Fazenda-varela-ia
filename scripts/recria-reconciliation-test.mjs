import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import ts from 'typescript';
const source=await readFile(new URL('../src/lib/recria-reconciliation.ts',import.meta.url),'utf8');
const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;
const {reconcileFeed,allocateShared,historicalAnimalDays,individualMargin,auditedDailyWeights,splitCropExpense,allocateHistoricalCosts}=await import('data:text/javascript;base64,'+Buffer.from(js).toString('base64'));
assert.deepEqual(reconcileFeed([{id:'p',cents:1000000}],[{transactionId:'p'}],[{id:'c',cents:300000}],true),{purchaseCashCents:1000000,consumedCostCents:300000});
assert.equal(reconcileFeed([{id:'p',cents:100}],[],[],true),null);
assert.equal(reconcileFeed([],[],[{id:'c',cents:null}],true),null);
assert.deepEqual(allocateShared(100,[{id:'a',weight:1},{id:'b',weight:2}]),[{id:'b',cents:67},{id:'a',cents:33}]);
assert.equal(allocateShared(100,[{id:'a',weight:0}]),null);
const rows=[{animalId:'a',lotId:'x',startDay:0,endDay:5},{animalId:'a',lotId:'y',startDay:5,endDay:10}];
assert.deepEqual(historicalAnimalDays(rows,2,8,true),[{id:'x',weight:3},{id:'y',weight:3}]);
assert.equal(historicalAnimalDays([...rows,{...rows[0]}],2,8,true),null);
assert.equal(historicalAnimalDays(rows,2,8,false),null);
assert.equal(individualMargin({purchase:300000,revenue:468000,direct:0,allocated:40000,confirmed:true}).marginCents,128000);
assert.equal(individualMargin({purchase:null,revenue:468000,direct:0,allocated:40000,confirmed:true}),null);
const events=[{animalId:'a',lotId:'x',status:'ativo',at:'2026-12-01T03:00:00Z',initial:true},{animalId:'a',lotId:'y',status:'ativo',at:'2026-12-03T03:00:00Z',initial:false},{animalId:'a',lotId:'y',status:'vendido',at:'2026-12-04T03:00:00Z',initial:false}];
assert.deepEqual(auditedDailyWeights(events,['a'],'2026-12-01','2026-12-04'),[{id:'x',weight:2},{id:'y',weight:1}]);
assert.equal(auditedDailyWeights(events,['a'],'2026-11-30','2026-12-04'),null);
assert.equal(auditedDailyWeights(events,['a','b'],'2026-12-01','2026-12-04'),null);
assert.deepEqual(splitCropExpense(100000,[60000],false),{crop:60000,remaining:40000});
assert.deepEqual(splitCropExpense(100000,[30000,70000],false),{crop:100000,remaining:0});
assert.equal(splitCropExpense(100000,[100001],false),null);
assert.equal(splitCropExpense(100000,[60000],true),null);
assert.deepEqual(splitCropExpense(100000,[],true),{crop:0,remaining:0});
console.log('RECRIA_RECONCILIATION: PASS (18 assertions)');


// Integrated in-memory lifecycle fixture. No Supabase connection or real records.
const load=async(path)=>{
 const code=await readFile(new URL(path,import.meta.url),'utf8');
 return import('data:text/javascript;base64,'+Buffer.from(ts.transpileModule(code,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText).toString('base64'));
};
const {closedCohortMargin}=await load('../src/lib/recria-economics.ts');
const {financialPeriod}=await load('../src/lib/recria-period.ts');
const herd=[{id:'fixture-a',purchase:3000,revenue:4680,entryWeight:300,exitWeight:390},{id:'fixture-b',purchase:3000,revenue:4680,entryWeight:300,exitWeight:390}];
const residence=[{animalId:'fixture-a',lotId:'x',startDay:0,endDay:45},{animalId:'fixture-a',lotId:'y',startDay:45,endDay:90},{animalId:'fixture-b',lotId:'x',startDay:0,endDay:90}];
const historical=historicalAnimalDays(residence,0,90,true);
assert.deepEqual(historical,[{id:'x',weight:135},{id:'y',weight:45}]);
const sharedAllocation=allocateShared(20000,historical);
assert.deepEqual(sharedAllocation,[{id:'x',cents:15000},{id:'y',cents:5000}]);
const xHeads=allocateShared(15000,[{id:'fixture-a',weight:45},{id:'fixture-b',weight:90}]);
assert.equal(xHeads.find(x=>x.id==='fixture-a').cents+5000,10000);
assert.equal(xHeads.find(x=>x.id==='fixture-b').cents,10000);
const feed=reconcileFeed([{id:'stock-purchase',cents:100000}],[{transactionId:'stock-purchase'}],[{id:'supp-x',cents:15000},{id:'supp-y',cents:5000}],true);
assert.equal(feed.consumedCostCents,20000);
assert.equal(feed.purchaseCashCents,100000);
const crop=splitCropExpense(60000,[60000],false);
assert.deepEqual(crop,{crop:60000,remaining:0});
const forageConsumed=20000; // independently valued fixture; not a second purchase
const directHealth=10000,directLabor=10000;
const operating=feed.consumedCostCents+forageConsumed+directHealth+directLabor+sharedAllocation.reduce((n,r)=>n+r.cents,0);
assert.equal(operating,80000);
const finBase={data_competencia:'2026-12-01',status:'pago',data_pagamento:'2026-12-01',tipo:'despesa'};
const fin=financialPeriod([{...finBase,id:'stock-purchase',valor:1000,destino_custo_venda:'venda'},{...finBase,id:'crop-production',valor:600,destino_custo_venda:'venda'},{...finBase,id:'health',valor:100,destino_custo_venda:'venda'},{...finBase,id:'labor',valor:100,destino_custo_venda:'venda'},{...finBase,id:'shared',valor:200,destino_custo_venda:'venda'},{...finBase,id:'investment',valor:500,destino_custo_venda:'investimento'}],'2026-12-01','2027-01-01');
assert.equal(fin.expenses,250000);
assert.equal(fin.selected,200000);
assert.equal(fin.review,0);
const result=closedCohortMargin({animals:herd,selectedCosts:operating/100,directSaleCosts:0,unresolvedCosts:0,reconciled:true});
assert.equal(result.cost,6800);assert.equal(result.revenue,9360);assert.equal(result.margin,2560);
assert.equal(result.marginPerHead,1280);assert.equal(result.gain,180);
assert.ok(Math.abs(result.operatingPerKgGain-800/180)<1e-9);
assert.ok(Math.abs(result.returnPct-2560/6800*100)<1e-9);
assert.ok(Math.abs(result.breakEvenLiveKg-6800/780)<1e-9);
assert.equal(closedCohortMargin({animals:herd,selectedCosts:operating/100,directSaleCosts:0,unresolvedCosts:1,reconciled:true}),null);
assert.equal(closedCohortMargin({animals:herd,selectedCosts:null,directSaleCosts:0,unresolvedCosts:0,reconciled:true}),null);
console.log('RECRIA_LIFECYCLE_FIXTURE: PASS');

const histFixture=[
 {animalId:'a',lotId:'x',status:'ativo',at:'2026-12-01T03:00:00Z',initial:true},
 {animalId:'a',lotId:'y',status:'ativo',at:'2026-12-03T03:00:00Z',initial:false},
 {animalId:'b',lotId:'x',status:'ativo',at:'2026-12-01T03:00:00Z',initial:true},
];
const costFixture=[
 {id:'shared',day:'2026-12-01',cents:400,lotId:null,animalId:null,basis:'period'},
 {id:'lot-feed',day:'2026-12-03',cents:201,lotId:'y',animalId:null,basis:'day'},
 {id:'vet',day:'2026-12-02',cents:100,lotId:'x',animalId:'a',basis:'day'},
 {id:'lot-x',day:'2026-12-04',cents:300,lotId:'x',animalId:null,basis:'period'},
];
const alloc=allocateHistoricalCosts(histFixture,['a','b'],costFixture,'2026-12-01','2026-12-04');
assert.equal(alloc.totalCents,1001);
assert.deepEqual(alloc.rows,[{animalId:'a',cents:601,animalDays:4,perDayCents:150.25},{animalId:'b',cents:400,animalDays:4,perDayCents:100}]);
assert.equal(allocateHistoricalCosts(histFixture,['a','b'],costFixture,'2026-11-30','2026-12-04'),null);
assert.equal(allocateHistoricalCosts(histFixture,['a','b'],[{...costFixture[2],lotId:'y'}],'2026-12-01','2026-12-04'),null);
assert.equal(allocateHistoricalCosts(histFixture,['a','b'],[{...costFixture[0],cents:null}],'2026-12-01','2026-12-04'),null);
assert.equal(allocateHistoricalCosts(histFixture,['a','b'],[costFixture[0],costFixture[0]],'2026-12-01','2026-12-04'),null);
assert.equal(allocateHistoricalCosts(histFixture,['a','b'],[],'2026-12-01','2026-12-04'),null);
assert.equal(allocateHistoricalCosts(histFixture,['a','b'],[{...costFixture[0],day:'2026-02-30'}],'2026-12-01','2026-12-04'),null);
console.log('RECRIA_HISTORICAL_INDIVIDUAL: PASS (8 assertions)');


const {closingMetrics,latestClosings,summarizeClosings,moneyCents}=await load('../src/lib/recria-closing.ts');
const closingBase={saida_id:'sale-a',versao:1,lote_id:'x',data_entrada:'2026-09-02',data_saida:'2026-12-01',peso_entrada:300,peso_final:390,aquisicao:3000,receita:4680,despesas_saida:100,suplemento:100,silagem:100,sanidade:50,mao_obra:50,demais_diretos:0,compartilhados:0};
const cm1=closingMetrics(closingBase);
assert.equal(cm1.total,340000);assert.equal(cm1.profit,128000);assert.equal(cm1.operating,30000);
assert.equal(cm1.days,90);assert.equal(cm1.gmd,1);
assert.ok(Math.abs(cm1.breakEven-3400/390)<1e-9);
assert.ok(Math.abs(cm1.margin-1280/4680*100)<1e-9);
assert.ok(Math.abs(cm1.roi-1280/3400*100)<1e-9);
assert.equal(closingMetrics({...closingBase,silagem:null}),null);
assert.equal(closingMetrics({...closingBase,sanidade:''}),null);
assert.equal(closingMetrics({...closingBase,mao_obra:-1}),null);
assert.equal(closingMetrics({...closingBase,peso_final:null}).gmd,null);
assert.equal(closingMetrics({...closingBase,data_entrada:null}).daily,null);
assert.equal(closingMetrics({...closingBase,receita:0}).margin,null);
assert.equal(moneyCents('0'),0);assert.equal(moneyCents('1e2'),null);
const revised={...closingBase,versao:2,suplemento:110};
const other={...closingBase,saida_id:'sale-b',data_saida:'2026-11-30',lote_id:'y'};
assert.deepEqual(latestClosings([closingBase,revised,other]),[revised,other]);
assert.equal(latestClosings([closingBase,closingBase]),null);
const months=summarizeClosings([closingBase,revised,other],'month');
assert.equal(months.length,2);assert.equal(months[0].profit,127000);
const annual=summarizeClosings([closingBase,revised,other],'year');
assert.equal(annual[0].heads,2);assert.equal(annual[0].profit,255000);
assert.equal(summarizeClosings([closingBase,revised,other],'lot').length,2);
console.log('RECRIA_CONFIRMED_CLOSING: PASS (23 assertions)');

const {referenceCostCategory,referenceCoversCycle}=await load('../src/lib/recria-closing.ts');
assert.equal(referenceCostCategory({categoria:'Sanidade',animal_id:'a'}),'sanidade');
assert.equal(referenceCostCategory({categoria:'Mão de obra'}),'mao_obra');
assert.equal(referenceCostCategory({categoria:'Outros',funcionario_id:'f'}),'mao_obra');
assert.equal(referenceCostCategory({categoria:'Ração',lote_id:'x'}),null);
assert.equal(referenceCostCategory({categoria:'Insumos'}),null);
assert.equal(referenceCostCategory({categoria:'Energia'}),'compartilhados');
assert.equal(referenceCostCategory({categoria:'Transporte',animal_id:'a'}),'demais_diretos');
const refCost={animalId:'a',amounts:{sanidade:1000},start:'2026-09-02',end:'2026-12-01',historicalFrom:'2026-09-02T03:00:00Z',review:false};
const sourceAnimal={data_entrada:'2026-09-02'},sourceExit={data_saida:'2026-12-01'};
assert.equal(referenceCoversCycle(refCost,sourceAnimal,sourceExit),true);
assert.equal(referenceCoversCycle({...refCost,review:true},sourceAnimal,sourceExit),false);
assert.equal(referenceCoversCycle({...refCost,start:'2026-10-01'},sourceAnimal,sourceExit),false);
assert.equal(referenceCoversCycle({...refCost,historicalFrom:'2026-09-03T03:00:00Z'},sourceAnimal,sourceExit),false);
assert.equal(referenceCoversCycle({...refCost,end:'2026-11-30'},sourceAnimal,sourceExit),false);
assert.equal(referenceCoversCycle(refCost,{data_entrada:null},sourceExit),false);
console.log('RECRIA_CLOSING_REFERENCES: PASS (13 assertions)');


 // Render the actual closing component with isolated fixture data, no database or login.
 const React=await import('react');
 const {renderToStaticMarkup}=await import('react-dom/server');
 const {createRequire}=await import('node:module');
 const requireNode=createRequire(import.meta.url);
 const closingLib=await load('../src/lib/recria-closing.ts');
 const jsx=await readFile(new URL('../src/components/recria-closing.tsx',import.meta.url),'utf8');
 const compiled=ts.transpileModule(jsx,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText;
 const compModule={exports:{}};
 const fakeCard=({title,children})=>React.createElement('section',null,title,children);
 const fakeStat=({label,value})=>React.createElement('div',null,label,': ',value);
 const deps={
  '@/components/app-shell':{Card:fakeCard,Stat:fakeStat},
  '@/lib/farm':{money:v=>v==null?'—':Number(v).toFixed(2),number:(v,d=0)=>v==null?'—':Number(v).toFixed(d),date:v=>v},
  '@/lib/recria-closing':closingLib,
  '@/app/painel/custo-animal/actions':{saveRecriaClosing:()=>{}}
 };
 new Function('require','exports','module',compiled)(name=>deps[name]??requireNode(name),compModule.exports,compModule);
 const view=compModule.exports.RecriaClosing;
 const salesFixture=[{id:'sale-a',animal_id:'a',lote_id:'x',tipo:'venda',data_saida:'2026-12-01',valor_venda:4680,frete:100,outras_despesas:0}];
 const animalsFixture=[{id:'a',identificacao:'QA brinco',data_entrada:'2026-09-02',valor_compra:3000}];
 const baseProps={canConfirm:true,exits:salesFixture,animals:animalsFixture,lots:[{id:'x',nome:'QA lote'}],rows:[]};
 const render=props=>renderToStaticMarkup(React.createElement(view,props));
 const noSales=render({...baseProps,exits:[]});
 assert.ok(noSales.includes('Nenhuma venda, abate ou morte registrada'));
 const blank=render(baseProps);
 assert.ok(blank.includes('QA brinco')&&blank.includes('Confirmar fechamento'));
 for(const name of ['suplemento','silagem','sanidade','mao_obra','demais_diretos','compartilhados'])assert.ok(blank.includes('name="'+name+'"'));
 const partialRef=render({...baseProps,references:[{...refCost,review:true}]});
 assert.ok(partialRef.includes('sem preenchimento automático'));
 const fullRef=render({...baseProps,references:[refCost]});
 assert.ok(fullRef.includes('Período e histórico abrangem o ciclo'));
 assert.ok(fullRef.includes('name="sanidade"')&&fullRef.includes('value="10.00"'));
 const closedHTML=render({...baseProps,rows:[{...closingBase,id:'r1',justificativa:'QA primeira revisão'},{...revised,id:'r2',justificativa:'QA revisão atual'}]});
 assert.ok(closedHTML.includes('Conferido v2')&&closedHTML.includes('1270.00')&&closedHTML.includes('Rentabilidade anual conferida')&&closedHTML.includes('Revisões anteriores'));
 assert.ok(render({...baseProps,animals:[{...animalsFixture[0],valor_compra:null}]}).includes('Ficha ou saída com valor ausente'));
 const readOnly=render({...baseProps,canConfirm:false});
 assert.ok(readOnly.includes('Consulta somente leitura')&&!readOnly.includes('name="confirmacao"')&&!readOnly.includes('Confirmar fechamento'));
 assert.ok(render({...baseProps,canConfirm:false,rows:[{...closingBase,id:'r1',justificativa:'QA primeira revisão'}]}).includes('Conferido v1'));
 console.log('RECRIA_CLOSING_COMPONENT: PASS (including owner-only UI)');


const {feedRecoveryDecision}=await load('../src/lib/recria-reconciliation.ts');
assert.equal(feedRecoveryDecision(['venda']),'include');
assert.equal(feedRecoveryDecision(['venda','venda']),'include');
assert.equal(feedRecoveryDecision(['fora_venda','outra_receita']),'exclude');
assert.equal(feedRecoveryDecision(['venda','fora_venda']),'review');
assert.equal(feedRecoveryDecision(['revisar']),'review');
assert.equal(feedRecoveryDecision(['venda',null]),'review');
assert.equal(feedRecoveryDecision([]),'review');
assert.equal(feedRecoveryDecision(['investimento']),'review');
console.log('RECRIA_FEED_RECOVERY: PASS (8 assertions)');


const {forageMovementCosts,recoverableForageCosts}=await load('../src/lib/silo-capacity.ts');
const silageEntry=(id,kg,unitCost)=>({id,tipo:'colheita',kg,unitCost,lot:'',day:'2026-11-30',destination:'revisar'});
const silageOut=(id,kg,destination)=>({id,tipo:'fornecimento',kg,unitCost:null,lot:'x',day:'2026-12-01',destination});
const siloA=[silageEntry('a-in',1000,0.2),silageOut('a-out',100,'venda')];
const siloB=[silageEntry('b-in',1000,0.5),silageOut('b-out',200,'fora_venda')];
const supplyExpected=[siloA[1],siloB[1]];
const supplyValued=[forageMovementCosts(siloA),forageMovementCosts(siloB)];
assert.equal(supplyValued[0][0].cost,20);assert.equal(supplyValued[1][0].cost,100);
assert.deepEqual(recoverableForageCosts(supplyExpected,supplyValued),{pending:0,rows:[{lot:'x',day:'2026-12-01',kg:100,cost:20}]});
assert.deepEqual(recoverableForageCosts(supplyExpected,[supplyValued[0],null]),{pending:0,rows:[{lot:'x',day:'2026-12-01',kg:100,cost:20}]});
assert.equal(recoverableForageCosts(supplyExpected,[null,supplyValued[1]]).pending,1);
assert.equal(recoverableForageCosts(supplyExpected,[null,supplyValued[1]]).rows[0].cost,null);
assert.equal(recoverableForageCosts([{...siloA[1],destination:'revisar'},siloB[1]],supplyValued).pending,1);
assert.equal(recoverableForageCosts([siloA[1],siloA[1]],supplyValued),null);
assert.equal(recoverableForageCosts(supplyExpected,[supplyValued[0],supplyValued[0]]),null);
assert.equal(recoverableForageCosts([{...siloA[1],kg:99},siloB[1]],supplyValued).rows[0].cost,null);
assert.equal(forageMovementCosts([silageEntry('u-in',100,null),silageOut('u-out',100,'venda')])[0].cost,null);
const restarted=forageMovementCosts([silageEntry('u-in',100,null),silageOut('u-out',100,'fora_venda'),{...silageEntry('new-in',200,0.4),day:'2026-12-01'},silageOut('new-out',50,'venda')]);
assert.equal(restarted[1].cost,20);
assert.equal(forageMovementCosts([silageEntry('in',100,0.2),silageOut('out',101,'venda')]),null);
assert.equal(forageMovementCosts([silageEntry('in',100,0.2),silageOut('out',50,'venda'),silageOut('out',20,'venda')]),null);
assert.equal(forageMovementCosts([silageEntry('in',100,0.2),{...silageOut('out',50,'venda'),day:'2026-02-30'}]),null);
console.log('RECRIA_MIXED_FORAGE_RECOVERY: PASS (15 assertions)');


const {customCostPeriod}=await load('../src/lib/animal-cost.ts');
assert.deepEqual(customCostPeriod('2026-12-08','2026-09-02','2026-12-01'),{start:'2026-09-02',end:'2026-12-01',days:91});
assert.equal(customCostPeriod('2026-12-08','2026-02-30','2026-12-01'),null);
assert.equal(customCostPeriod('2026-12-08','2026-12-01','2026-11-30'),null);
assert.equal(customCostPeriod('2026-12-08','2026-12-01','2026-12-09'),null);
assert.equal(customCostPeriod('2026-12-08','2025-01-01','2026-12-01'),null);
assert.equal(referenceCoversCycle({...refCost,start:'2026-09-01'},sourceAnimal,sourceExit),false);
assert.equal(referenceCoversCycle({...refCost,end:'2026-12-02'},sourceAnimal,sourceExit),false);
console.log('RECRIA_EXACT_CYCLE: PASS (7 assertions)');

const dailyFeed={id:'feed-check',day:'2026-12-02',cents:200,lotId:'x',animalId:null,basis:'day',expectedHeads:2};
assert.equal(allocateHistoricalCosts(histFixture,['a','b'],[dailyFeed],'2026-12-01','2026-12-04').totalCents,200);
assert.equal(allocateHistoricalCosts(histFixture,['a','b'],[{...dailyFeed,expectedHeads:1}],'2026-12-01','2026-12-04'),null);
assert.equal(allocateHistoricalCosts(histFixture,['a','b'],[{...dailyFeed,expectedHeads:null}],'2026-12-01','2026-12-04'),null);
assert.equal(allocateHistoricalCosts(histFixture,['a','b'],[{...dailyFeed,expectedHeads:0}],'2026-12-01','2026-12-04'),null);
assert.equal(allocateHistoricalCosts(histFixture,['a','b'],[{...dailyFeed,basis:'period'}],'2026-12-01','2026-12-04'),null);
console.log('RECRIA_FEED_HEADCOUNT: PASS (5 assertions)');
const swapHistory=[...histFixture,{animalId:'a',lotId:'y',status:'ativo',at:'2026-12-02T15:00:00Z',initial:false},{animalId:'b',lotId:'z',status:'ativo',at:'2026-12-02T16:00:00Z',initial:false}];
assert.equal(allocateHistoricalCosts(swapHistory,['a','b'],[dailyFeed],'2026-12-01','2026-12-04'),null);
assert.equal(allocateHistoricalCosts(swapHistory,['a','b'],[{...dailyFeed,day:'2026-12-01'}],'2026-12-01','2026-12-04').totalCents,200);
const swapSameCount=[...histFixture,{animalId:'c',lotId:'y',status:'ativo',at:'2026-12-01T03:00:00Z',initial:true},{animalId:'a',lotId:'y',status:'ativo',at:'2026-12-02T15:00:00Z',initial:false},{animalId:'c',lotId:'x',status:'ativo',at:'2026-12-02T15:00:00Z',initial:false}];
assert.equal(allocateHistoricalCosts(swapSameCount,['a','b','c'],[dailyFeed],'2026-12-01','2026-12-04'),null);
const noop=[...histFixture,{animalId:'a',lotId:'x',status:'ativo',at:'2026-12-02T15:00:00Z',initial:false}];
assert.equal(allocateHistoricalCosts(noop,['a','b'],[dailyFeed],'2026-12-01','2026-12-04').totalCents,200);
assert.equal(allocateHistoricalCosts(histFixture,['a','b'],[{...dailyFeed,day:'2026-12-03',expectedHeads:1,lotId:'y'}],'2026-12-01','2026-12-04').totalCents,200);
assert.equal(allocateHistoricalCosts([...histFixture,{animalId:'c',lotId:'z',status:'ativo',at:'2026-12-02T15:00:00Z',initial:false}],['a','b','c'],[dailyFeed],'2026-12-01','2026-12-04').totalCents,200);
console.log('RECRIA_INTRADAY_FEED: PASS (6 assertions)');


 // Exercise actual report integration, including source-specific silage and headcount validation.
 const reportSource=await readFile(new URL('../src/components/cost-reconciliation-preview.tsx',import.meta.url),'utf8');
 const reportJS=ts.transpileModule(reportSource,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText;
 const reportModule={exports:{}};
 let captured;
 const reportDeps={...deps,'@/components/recria-closing':{RecriaClosing:props=>{captured=props;return React.createElement('div',null,'QA closing');}},'@/lib/silo-capacity':await load('../src/lib/silo-capacity.ts'),'@/lib/recria-reconciliation':await load('../src/lib/recria-reconciliation.ts')};
 const costReferenceSource=await readFile(new URL('../src/lib/cost-reference-data.ts',import.meta.url),'utf8');
 const costReferenceJS=ts.transpileModule(costReferenceSource,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const costReferenceModule={exports:{}};
 new Function('require','exports','module',costReferenceJS)(name=>reportDeps[name]??requireNode(name),costReferenceModule.exports,costReferenceModule);
 reportDeps['@/lib/cost-reference-data']=costReferenceModule.exports;
 new Function('require','exports','module',reportJS)(name=>reportDeps[name]??requireNode(name),reportModule.exports,reportModule);
 const report=reportModule.exports.CostReconciliationPreview;
 const reportProps={lots:[{id:'x',nome:'QA corte',sistema:'corte'}],animals:[{id:'a',identificacao:'QA A',lote_id:'x',sistema:'corte',status:'ativo'},{id:'b',identificacao:'QA B',lote_id:'x',sistema:'corte',status:'ativo'}],transactions:[],movements:[],consumption:[],history:['a','b'].map(id=>({animal_id:id,lote_novo:'x',status_novo:'ativo',registrado_em:'2026-12-01T03:00:00Z',origem:'marco_inicial'})),silage:[{id:'a-in',silo_id:'a',colheita_id:'harvest-a',tipo:'colheita',data_movimento:'2026-11-30',criado_em:'2026-11-30T12:00:00Z',quantidade_kg:1000},{id:'b-in',silo_id:'b',colheita_id:'harvest-b',tipo:'colheita',data_movimento:'2026-11-30',criado_em:'2026-11-30T12:00:00Z',quantidade_kg:1000},{id:'a-out',silo_id:'a',lote_id:'x',tipo:'fornecimento',data_movimento:'2026-12-01',criado_em:'2026-12-01T12:00:00Z',quantidade_kg:100,destino_custo_venda:'venda'},{id:'b-out',silo_id:'b',lote_id:'x',tipo:'fornecimento',data_movimento:'2026-12-01',criado_em:'2026-12-01T12:00:00Z',quantidade_kg:200,destino_custo_venda:'fora_venda'}],harvests:[{id:'harvest-a',safra_id:'crop-a',quantidade_kg:1000},{id:'harvest-b',safra_id:'crop-b',quantidade_kg:1000}],forageCosts:[{safra_id:'crop-a',valor_atribuido:200},{safra_id:'crop-b',valor_atribuido:500}],silageHeads:[{lote_id:'x',data_trato:'2026-12-01',cabecas:2}],start:'2026-12-01',end:'2026-12-01',exits:[],closingRows:[]};
 const renderReport=props=>{captured=undefined;renderToStaticMarkup(React.createElement(report,props));assert.ok(captured);return captured.references;};
 const refs=renderReport(reportProps);
 assert.deepEqual(refs,costReferenceModule.exports.buildCostReferences(reportProps,reportProps.start,reportProps.end).references);
 assert.equal(refs.length,2);assert.equal(refs.reduce((sum,r)=>sum+r.amounts.silagem,0),2000);assert.ok(refs.every(r=>!r.review&&r.amounts.silagem===1000));
 assert.deepEqual(renderReport({...reportProps,silageHeads:[]}),[]);
 assert.deepEqual(renderReport({...reportProps,silageHeads:[{...reportProps.silageHeads[0],cabecas:1}]}),[]);
 const reviewRefs=renderReport({...reportProps,consumption:[{id:'pending',lote_id:'x',data_consumo:'2026-12-01',cabecas:2,custo_total:10,destino_custo_venda:'revisar'}]});
 assert.ok(reviewRefs.length===2&&reviewRefs.every(r=>r.review));
 const supplementRefs=renderReport({...reportProps,consumption:[{id:'selected',lote_id:'x',data_consumo:'2026-12-01',cabecas:2,custo_total:30,destino_custo_venda:'venda'},{id:'excluded',lote_id:'x',data_consumo:'2026-12-01',cabecas:2,custo_total:70,destino_custo_venda:'fora_venda'}]});
 assert.ok(supplementRefs.every(r=>r.amounts.suplemento===1500&&r.amounts.silagem===1000&&!r.review));
 console.log('RECRIA_REPORT_INTEGRATION: PASS (7 assertions)');

const {resolveFeedRevisions}=await load('../src/lib/feed-destination.ts');
const originalFeed=[{id:'feed',destino_custo_venda:'revisar',quantidade_kg:100,custo_total:200}];
const revision1={id:'rev1',consumo_id:'feed',versao:1,versao_anterior:0,destino_anterior:'revisar',destino_novo:'venda'};
const revision2={id:'rev2',consumo_id:'feed',versao:2,versao_anterior:1,destino_anterior:'venda',destino_novo:'fora_venda'};
assert.equal(resolveFeedRevisions(originalFeed,[],'consumo')[0].destino_versao,0);
assert.equal(resolveFeedRevisions(originalFeed,[revision1],'consumo')[0].destino_custo_venda,'venda');
const latestFeed=resolveFeedRevisions(originalFeed,[revision2,revision1],'consumo')[0];
assert.equal(latestFeed.destino_custo_venda,'fora_venda');assert.equal(latestFeed.destino_original,'revisar');
assert.equal(latestFeed.quantidade_kg,100);assert.equal(latestFeed.custo_total,200);
assert.equal(originalFeed[0].destino_custo_venda,'revisar');
assert.equal(resolveFeedRevisions(originalFeed,[revision2],'consumo')[0].destino_versao,null);
assert.equal(resolveFeedRevisions(originalFeed,[revision1,revision1],'consumo')[0].destino_custo_venda,'revisar');
assert.equal(resolveFeedRevisions(originalFeed,[revision1],'movimento')[0].destino_versao,0);
assert.equal(resolveFeedRevisions(originalFeed,[{...revision1,consumo_id:null,movimento_id:'feed'}],'movimento')[0].destino_custo_venda,'venda');
console.log('RECRIA_FEED_REVISION: PASS (11 assertions)');
