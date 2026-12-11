// Seven synthetic business days. Executes production calculation functions, not database writes.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import ts from 'typescript';
async function load(name){const source=await readFile(new URL('../src/lib/'+name+'.ts',import.meta.url),'utf8');const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;return import('data:text/javascript;base64,'+Buffer.from(js).toString('base64'));}
const {financialPeriod}=await load('recria-period');
const {reconcileFeed,allocateShared,historicalAnimalDays,individualMargin,splitCropExpense}=await load('recria-reconciliation');
const {closedCohortMargin}=await load('recria-economics');
const {purchaseScenario}=await load('purchase-simulator');
const {settlementProjection}=await load('settlement-projection');
const {settlementReport}=await load('settlement-report');
const dates=Array.from({length:7},(_,i)=>'2026-12-0'+(i+1));
const tx=(id,day,kind,value,destination,extra={})=>({id,data_competencia:day,data_pagamento:day,status:'pago',tipo:kind,valor:value,destino_custo_venda:destination,...extra});
const entries=[
 tx('purchase',dates[0],'despesa',6000,'venda',{aquisicao_animal:true,centro_custo_id:'corte'}),
 tx('feed-stock',dates[0],'despesa',200,'venda',{centro_custo_id:'corte'}),
 tx('medicine',dates[1],'despesa',24,'venda',{centro_custo_id:'corte'}),
 tx('labor',dates[6],'despesa',70,'venda',{centro_custo_id:'corte'}),
 tx('forage-production',dates[2],'despesa',100,'venda',{centro_custo_id:'corte'}),
 tx('improvement',dates[3],'despesa',100,'investimento',{centro_custo_id:'geral'}),
 tx('sale-freight',dates[6],'despesa',30,'venda',{origem:'saida',centro_custo_id:'corte'}),
 tx('sale',dates[6],'receita',7368,'venda',{centro_custo_id:'corte'}),
 ...dates.map((d,i)=>tx('milk-'+i,d,'receita',37.5,'outra_receita',{centro_custo_id:'leite'}))
];
const feed=dates.map((d,i)=>({id:'consumption-'+i,cents:800}));
const financial=financialPeriod(entries,dates[0],'2026-12-08');
assert.equal(financial.revenue,763050);assert.equal(financial.expenses,652400);assert.equal(financial.balance,110650);
assert.equal(financial.selected,39400);assert.equal(financial.review,0);assert.equal(financial.invalid,0);
for(let i=0;i<7;i++){const until=i===6?'2026-12-08':dates[i+1];const daily=financialPeriod(entries,dates[0],until);assert.equal(daily.invalid,0);assert.equal(daily.revenue,(i+1)*3750+(i===6?736800:0));}
const cost=reconcileFeed([{id:'feed-stock',cents:20000}],[{transactionId:'feed-stock'}],feed,true);
assert.deepEqual(cost,{purchaseCashCents:20000,consumedCostCents:5600});
assert.equal(reconcileFeed([{id:'feed-stock',cents:20000}],[],feed,true),null);
assert.deepEqual(splitCropExpense(10000,[10000],false),{crop:10000,remaining:0});
const animals=['a','b'].map(id=>({id,purchase:3000,revenue:3684,entryWeight:300,exitWeight:307}));
const residence=[{animalId:'a',lotId:'x',startDay:0,endDay:3},{animalId:'a',lotId:'y',startDay:3,endDay:7},{animalId:'b',lotId:'x',startDay:0,endDay:7}];
const headDays=historicalAnimalDays(residence,0,7,true);
assert.deepEqual(headDays,[{id:'x',weight:10},{id:'y',weight:4}]);
assert.equal(allocateShared(7000,headDays).reduce((s,r)=>s+r.cents,0),7000);
const operating=56+24+70+14;
const closed=closedCohortMargin({animals,selectedCosts:operating,directSaleCosts:30,unresolvedCosts:0,reconciled:true});
assert.equal(closed.cost,6194);assert.equal(closed.margin,1174);assert.equal(closed.gain,14);assert.equal(closed.marginPerHead,587);
assert.equal(individualMargin({purchase:300000,revenue:368400,direct:1500,allocated:8200,confirmed:true}).marginCents,58700);
assert.equal(closedCohortMargin({animals,selectedCosts:null,directSaleCosts:30,unresolvedCosts:1,reconciled:false}),null);
const forecast=purchaseScenario({heads:2,weight:300,buyPrice:10,buyMode:'kg',days:7,gmd:1,saleMode:'kg',salePrice:12,yieldPct:51,sellingPct:0,lossPct:0,concentratePct:0,concentratePrice:2,silageKg:1,silagePrice:1,pastureDay:4,laborMonth:300,otherMonth:0,fixedHeads:2,healthHead:12,freightIn:0,freightOut:30,otherCycle:0,annualCapitalPct:0,targetReturn:10});
assert.equal(forecast.endWeight,307);assert.equal(forecast.profit,1174);
const pending=entries.map(x=>x.id==='feed-stock'?{...x,status:'pendente',data_pagamento:null,data_vencimento:'2026-12-20'}:x);
// Prototype ledger verification, not evidence that installment features are enabled in production.
const report=settlementReport(settlementProjection(pending,[]),dates[0],dates[6]);
assert.equal(report.result,110650);assert.equal(report.cashNet,130650);assert.equal(report.payable,20000);
assert.equal(settlementReport(settlementProjection(pending,[]),dates[0],dates[6],'leite').revenue,26250);
assert.equal(financialPeriod([...entries,entries[0]],dates[0],'2026-12-08').invalid,1);
console.log('WEEKLY_OPERATIONS_QA: PASS (7 days, 15 entries, 7 feed records, 2 animals, measured weights, cost allocation, cash vs accrual, milk vs beef, missing/duplicate evidence; synthetic in-memory only)');
