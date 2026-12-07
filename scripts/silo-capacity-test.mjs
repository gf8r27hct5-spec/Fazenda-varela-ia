import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import ts from 'typescript';
const src=await readFile(new URL('../src/lib/silo-capacity.ts',import.meta.url),'utf8');
const js=ts.transpileModule(src,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;
const {siloCapacity,siloBalance,siloAutonomy,dailySiloSupply,supplyPerHead,forageCost,weightedForageValue,movingForageValue,forageLotCosts,consolidateForageCosts,dailyDietCost,recentForageDemand,forageStockForecast,forageReserve,feedingEconomics,harvestUnitCost,forageLossMetrics,simulateSiloTransfer,previewLatestMovementReversal,periodFeedingCost}=await import('data:text/javascript;base64,'+Buffer.from(js).toString('base64'));
assert.deepEqual(siloCapacity(30,6,1,null,600),{volume:180,kg:108000});
assert.deepEqual(siloCapacity(null,null,null,100,650),{volume:100,kg:65000});
assert.equal(siloCapacity(30,6,1,null,null).kg,null);
assert.equal(siloCapacity(30,6,null,null,600).volume,null);
assert.equal(siloCapacity(0,6,1,null,600),null);
assert.equal(siloCapacity(30,6,1,null,1600),null);
assert.deepEqual(siloBalance([{tipo:'saldo_inicial',quantidade_kg:10000},{tipo:'colheita',quantidade_kg:20000},{tipo:'fornecimento',quantidade_kg:2000},{tipo:'perda',quantidade_kg:500}]),{incoming:30000,feed:2000,loss:500,balance:27500});
assert.equal(siloBalance([]).balance,0);
assert.equal(siloBalance([{tipo:'perda',quantidade_kg:-2}]),null);
assert.deepEqual(siloAutonomy(60000,100,20),{daily:2000,days:30,fullDays:30});
assert.deepEqual(siloAutonomy(1000,100,20),{daily:2000,days:0.5,fullDays:0});
assert.equal(siloAutonomy(0,100,20).days,0);
assert.equal(siloAutonomy(-1,100,20),null);
assert.equal(siloAutonomy(1000,0,20),null);
assert.equal(siloAutonomy(1000,1.5,20),null);
assert.equal(siloAutonomy(1000,100,0),null);
assert.equal(siloAutonomy(1000,100,Infinity),null);
const feed={tipo:'fornecimento',lote_id:'A',data_movimento:'2026-12-07',quantidade_kg:100};
assert.deepEqual(dailySiloSupply([feed,{...feed,quantidade_kg:50},{...feed,tipo:'perda'}]),[{lot:'A',day:'2026-12-07',kg:150}]);
assert.equal(dailySiloSupply([feed,{...feed,lote_id:'B'}]).length,2);
assert.equal(dailySiloSupply([{...feed,quantidade_kg:-1}]),null);
assert.equal(dailySiloSupply([{...feed,lote_id:null}]),null);
assert.deepEqual(dailySiloSupply([]),[]);
assert.equal(supplyPerHead(1200,80),15);
assert.equal(supplyPerHead(0,80),0);
assert.equal(supplyPerHead(1200,0),null);
assert.equal(supplyPerHead(1200,2.5),null);
assert.equal(supplyPerHead(-1,80),null);
console.log('SILO_CAPACITY_TEST: PASS (27 assertions)');

const fc=forageCost(40000,250000,10,15,200);
assert.equal(fc.usableKg,225000);
assert.ok(Math.abs(fc.lotDaily-533.3333333333334)<1e-8);
assert.equal(forageCost(40000,250000,100,15,200),null);
assert.equal(forageCost(-1,250000,10,15,200),null);
assert.equal(forageCost(0,250000,10,15,200).unitCost,0);
console.log('FORAGE_COST_TEST: PASS (5 assertions)');

assert.deepEqual(weightedForageValue([{kg:60000,unitCost:.2},{kg:40000,unitCost:.3}]),{kg:100000,value:24000,unitCost:.24});
assert.equal(weightedForageValue([{kg:1,unitCost:null}]),null);
assert.equal(weightedForageValue([]),null);
assert.equal(weightedForageValue([{kg:-1,unitCost:1}]),null);
assert.equal(weightedForageValue([{kg:10,unitCost:0}]).value,0);
console.log('WEIGHTED_FORAGE_TEST: PASS (5 assertions)');

const entry={tipo:'colheita',kg:100,unitCost:2},out={tipo:'fornecimento',kg:50,unitCost:null};
assert.deepEqual(movingForageValue([entry,out,{tipo:'colheita',kg:50,unitCost:4}]),{kg:100,value:300,unitCost:3,feedCost:100,lossCost:0});
assert.deepEqual(movingForageValue([entry,{tipo:'perda',kg:100,unitCost:null}]),{kg:0,value:0,unitCost:null,feedCost:0,lossCost:200});
assert.equal(movingForageValue([out]),null);
assert.equal(movingForageValue([{...entry,unitCost:null}]),null);
assert.equal(movingForageValue([entry,{...out,kg:101}]),null);
console.log('MOVING_FORAGE_TEST: PASS (5 assertions)');

const lotEntry={...entry,lot:'',day:'2026-12-01'},lotOut={...out,lot:'A',day:'2026-12-02'};
assert.deepEqual(forageLotCosts([lotEntry,lotOut,lotOut]),[{lot:'A',day:'2026-12-02',kg:100,cost:200}]);
assert.equal(forageLotCosts([lotEntry,{...lotOut,lot:''}]),null);
assert.equal(forageLotCosts([{...lotEntry,unitCost:null},lotOut]),null);
assert.deepEqual(forageLotCosts([lotEntry,{...lotOut,tipo:'perda'}]),[]);
console.log('FORAGE_LOT_COST_TEST: PASS (4 assertions)');

const target=[{lot:'A',day:'2026-12-02',kg:1500}];
const sourceA=[{...target[0],kg:1000,cost:200}],sourceB=[{...target[0],kg:500,cost:150}];
assert.equal(consolidateForageCosts(target,[sourceA,sourceB])[0].cost,350);
assert.equal(consolidateForageCosts(target,[sourceA,null])[0].cost,null);
assert.equal(consolidateForageCosts(target,[sourceA,sourceA])[0].cost,null);
assert.equal(consolidateForageCosts(target,[[{...sourceA[0],cost:-1}]]),null);
console.log('CONSOLIDATED_FORAGE_TEST: PASS (4 assertions)');

assert.deepEqual(dailyDietCost(200,[{cost:100,heads:100}],100),{supplementCost:100,total:300,perHead:3,consistent:true});
assert.equal(dailyDietCost(200,[],100).total,null);
assert.equal(dailyDietCost(200,[{cost:null,heads:100}],100).total,null);
assert.equal(dailyDietCost(200,[{cost:100,heads:99}],100).perHead,null);

assert.equal(recentForageDemand([{day:'2026-12-06',kg:100}], '2026-12-06',2).average,null);
assert.equal(recentForageDemand([{day:'2026-12-06',kg:100},{day:'2026-12-05',kg:200}], '2026-12-06',2).average,150);
assert.equal(recentForageDemand([], '2026-02-30',7),null);
assert.deepEqual(forageStockForecast(3000,1000,'2026-12-07'),{days:3,fullDays:3,firstShortDay:'2026-12-11'});
assert.equal(forageStockForecast(3000,null,'2026-12-07'),null);

assert.deepEqual(forageReserve(60000,3000,20,10,30),{safetyKg:30000,reorderKg:90000,targetKg:180000,requiredKg:120000,orderNow:true,shortBeforeDelivery:false});
assert.equal(forageReserve(59999,3000,20,10,30).shortBeforeDelivery,true);
assert.equal(forageReserve(90001,3000,20,10,30).orderNow,false);
assert.equal(forageReserve(200000,3000,20,10,30).requiredKg,0);
assert.equal(forageReserve(100,0,20,10,30),null);
assert.equal(forageReserve(100,10,1.5,10,30),null);

const econ={heads:100,weight:250,gmd:1,days:100,dailyFeed:5,purchase:2500,other:100,saleKg:12};
assert.equal(feedingEconomics(econ).costGain,5);
assert.equal(feedingEconomics(econ).finalWeight,350);
assert.equal(feedingEconomics(econ).margin,1100);
assert.equal(feedingEconomics(econ).lotMargin,110000);
assert.equal(feedingEconomics({...econ,gmd:0}),null);
assert.equal(feedingEconomics({...econ,days:1.5}),null);
assert.equal(feedingEconomics({...econ,other:-1}),null);

assert.equal(harvestUnitCost([{kg:60000},{kg:40000}],[20000,10000]),.3);
assert.equal(harvestUnitCost([{kg:0}],[100]),null);
assert.equal(harvestUnitCost([{kg:100}],[]),null);
assert.deepEqual(forageLossMetrics({incoming:100,feed:50,loss:10,balance:40},3),{lossPct:10,lossKg:10,lossCost:3});
assert.equal(forageLossMetrics({incoming:100,feed:50,loss:10,balance:30},3),null);

assert.deepEqual(simulateSiloTransfer({kg:100,value:30},{kg:50,value:20},50),{origin:{kg:50,value:15},destination:{kg:100,value:35},cost:15});
assert.equal(simulateSiloTransfer({kg:100,value:30},{kg:0,value:0},101),null);
assert.equal(simulateSiloTransfer({kg:100,value:30},{kg:0,value:1},10),null);

const reversalRows=[{id:'a',tipo:'saldo_inicial',quantidade_kg:100},{id:'b',tipo:'fornecimento',quantidade_kg:20}];
assert.deepEqual(previewLatestMovementReversal(reversalRows,'b',[],'Erro de registro'),{target:'b',before:80,after:100,delta:20,reason:'Erro de registro'});
assert.equal(previewLatestMovementReversal(reversalRows,'a',[],'Erro de registro'),null);
assert.equal(previewLatestMovementReversal(reversalRows,'b',['b'],'Erro de registro'),null);
assert.equal(previewLatestMovementReversal(reversalRows,'b',[],'x'),null);

const periodRows=[{lot:'a',day:'2026-12-01',cost:100},{lot:'a',day:'2026-12-02',cost:120}];
assert.equal(periodFeedingCost(periodRows,'a','2026-12-01','2026-12-03').total,220);
assert.equal(periodFeedingCost(periodRows,'a','2026-12-01','2026-12-04').total,null);
assert.equal(periodFeedingCost([...periodRows,periodRows[0]],'a','2026-12-01','2026-12-03'),null);
assert.equal(periodFeedingCost(periodRows,'a','2026-02-30','2026-12-03'),null);
