// Baseline only: 30 synthetic days, pure production calculation functions.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import ts from 'typescript';
async function load(name){const source=await readFile(new URL('../src/lib/'+name+'.ts',import.meta.url),'utf8');return import('data:text/javascript;base64,'+Buffer.from(ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText).toString('base64'));}
const {financialPeriod}=await load('recria-period');
const {financialDueAlerts}=await load('finance-due-alerts');
const {settlementProjection}=await load('settlement-projection');
const {settlementReport}=await load('settlement-report');
const {paddockStatus}=await load('pasture-status');
const {fertilizer}=await load('agronomy-calculator');
const {soilPotassiumMg}=await load('soil-analysis');
const {silageHarvest}=await load('silage-harvest');
const {siloBalance,dailySiloSupply,dailyDietCost}=await load('silo-capacity');
const {supplementPlan}=await load('supplement-plan');
const {mixProjection}=await load('nutrition-stock');
const {closedCohortMargin}=await load('recria-economics');
const date=i=>new Date(Date.UTC(2026,10,1+i)).toISOString().slice(0,10);
const tx=(id,i,tipo,valor,centro,destino,extra={})=>({id,tipo,valor,centro_custo_id:centro,destino_custo_venda:destino,status:'pago',data_competencia:date(i),data_pagamento:date(i),...extra});
const heads=40,days=30;
const feed=supplementPlan({heads,weight:300,days,dose:.5,unit:'pct',bagKg:50,bagPrice:100,gmd:1,otherDaily:null});
assert.equal(feed.totalKg,1800);assert.equal(feed.periodCost,3600);
assert.equal(mixProjection(1000,2,heads,days,1.5).periodCost,3600);
const fertil=fertilizer({ha:10,n:46,p:30,k:60,formulaKgHa:100,formulaN:0,formulaP:30,formulaK:0,ureiaN:46,fosfatoP:18,kclK:60});
assert.deepEqual(fertil.produtos.map(p=>p.totalKg),[1000,1000,0,1000]);
assert.ok(Math.abs(soilPotassiumMg({analyte:'k',unit:'cmolc/dm³',method:'Mehlich',value:.03,status:'measured'})-11.73)<1e-9);
assert.equal(silageHarvest(10,100000,30,10,20000).usable,90);
const entries=[tx('gado',0,'despesa',120000,'corte','venda',{aquisicao_animal:true}),tx('racao',0,'despesa',4000,'corte','venda',{status:'pendente',data_pagamento:null,data_vencimento:date(15)}),tx('adubo',2,'despesa',3000,'geral','investimento'),tx('funcionario',29,'despesa',2200,'geral','fora_venda'),tx('venda',29,'receita',158400,'corte','venda',{status:'pendente',data_pagamento:null,data_vencimento:date(34)})];
const moves=[{tipo:'saldo_inicial',quantidade_kg:30000}],pastures=[],dailyRows=[];
for(let i=0;i<30;i++){
 const day=date(i),milk=85;entries.push(tx('leite-'+i,i,'receita',milk*2.5,'leite','outra_receita'));
 moves.push({tipo:'fornecimento',quantidade_kg:800,lote_id:'corte',data_movimento:day});
 const diet=dailyDietCost(160,[{cost:120,heads}],heads);assert.equal(diet.total,280);assert.equal(diet.perHead,7);
 dailyRows.push({day,milk,heads,concentrateKg:60,silageKg:800,dietCost:280});
 if(i%2===0){const id='p'+Math.floor(i/2),p={id,area_ha:4,descanso_meta_dias:24,ocupacao_meta_dias:2,ativo:true},h={id:'h'+i,piquete_id:id,lote_id:'corte',entrada:day,saida:date(i+2),cabecas:heads};pastures.push(h);assert.equal(paddockStatus(p,[h],day).status,'ocupado');assert.equal(paddockStatus(p,[h],date(i+3)).remaining,23);}
 const f=financialPeriod(entries,date(0),date(i+1));assert.equal(f.invalid,0);
 const due=financialDueAlerts(entries,day);
 assert.equal(due.some(a=>a.id==='racao'),i>=8);
 if(i>=8)assert.equal(due.find(a=>a.id==='racao').days,15-i);
}
assert.equal(dailyRows.reduce((a,r)=>a+r.milk,0),2550);assert.equal(pastures.length,15);
assert.equal(siloBalance(moves).balance,6000);assert.equal(dailySiloSupply(moves).length,30);
assert.equal(dailyRows.reduce((a,r)=>a+r.dietCost,0),8400);
const f=financialPeriod(entries,date(0),date(30));assert.equal(f.invalid,0);assert.equal(f.revenue,16477500);assert.equal(f.expenses,12920000);assert.equal(f.balance,3557500);
const report=settlementReport(settlementProjection(entries,[]),date(0),date(29));assert.equal(report.payable,400000);assert.equal(report.receivable,15840000);assert.equal(report.result,f.balance);assert.equal(report.cashNet,-11882500);
const a=financialDueAlerts(entries,date(29));assert.equal(a.find(x=>x.id==='venda').days,5);assert.equal(a.find(x=>x.id==='racao').days,-14);
assert.equal(financialDueAlerts([entries[1],entries[1]],date(29)).length,0);assert.equal(financialDueAlerts([{...entries[1],status:'pago'}],date(29)).length,0);assert.equal(financialDueAlerts([{...entries[1],data_vencimento:'2026-11-31'}],date(29)).length,0);
assert.equal(financialPeriod([...entries,entries[0]],date(0),date(30)).invalid,1);
const animals=Array.from({length:40},(_,i)=>({id:'animal-'+i,purchase:3000,revenue:3960,entryWeight:300,exitWeight:330}));
const margin=closedCohortMargin({animals,selectedCosts:8400,directSaleCosts:0,unresolvedCosts:0,reconciled:true});assert.equal(margin.gain,1200);assert.equal(margin.margin,30000);
console.log('MONTHLY_OPERATIONS_BASELINE_QA PASS: 30 days; 40 beef cattle; 2550 L milk; 15 grazing periods; fertilizer; soil; feed; silage; financial alerts, cash/accrual and cohort margin. IN MEMORY ONLY; NOT FULL E2E.');
