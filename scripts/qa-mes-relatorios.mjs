// Real persisted snapshots from disposable SQL; exercise actual report and alert functions.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
async function load(name){const source=readFileSync(new URL('../src/lib/'+name+'.ts',import.meta.url),'utf8');return import('data:text/javascript;base64,'+Buffer.from(ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText).toString('base64'));}
const {settlementProjection}=await load('settlement-projection'),{settlementReport}=await load('settlement-report'),{healthAlerts}=await load('corte');
const {financialDueAlerts}=await load('finance-due-alerts'),{forecastObligations}=await load('finance-planning'),{financeFacts}=await load('finance-insights');
const line=readFileSync(process.argv[2],'utf8').split('\n').find(x=>x.startsWith('MONTH_SNAPSHOTS='));
assert.ok(line,'No persisted SQL snapshots');const days=JSON.parse(line.slice('MONTH_SNAPSHOTS='.length));assert.equal(days.length,30);
const start=new Date(Date.parse(days[0].dia+'T12:00:00Z')-86400000).toISOString().slice(0,10);
for(const [i,s] of days.entries()){
 const ledger=settlementProjection(s.entries,s.payments,s.reversals),r=settlementReport(ledger,start,s.dia);
 const ai=financeFacts(ledger.competence,s.centers??[],s.dia,start,s.dia,ledger);
 assert.equal(Math.round(ai.caixa.pagamentos*100),r.cashOut);assert.equal(Math.round(ai.caixa.recebimentos*100),r.cashIn);assert.equal(Math.round(ai.caixa.movimento_liquido*100),r.cashNet);assert.equal(Math.round(ai.compromissos.a_pagar*100),r.payable);assert.equal(Math.round(ai.compromissos.a_receber*100),r.receivable);assert.equal(Math.round(ai.caixa.estornos_pagamentos*100),r.reversedPayments);assert.equal(Math.round(ai.resultado_registrado*100),r.result);
 const note=ledger.open.find(x=>x.fornecedor_cliente==='Fornecedor mensal QA');
 const expected=i<10?4000:i<15?2500:i===15?0:i===16?2500:0;
 assert.equal(note?.valor??0,expected,'Saldo da nota dia '+(i+1));
 const fiscal=ledger.competence.find(x=>x.fornecedor_cliente==='Fornecedor mensal QA');
 const remainingById=new Map(ledger.open.map(x=>[String(x.id),Math.round(Number(x.valor)*100)]));
 if(fiscal){assert.equal(remainingById.get(String(fiscal.id))??0,expected*100);assert.equal(Number(fiscal.valor),4000);}

 if(fiscal){const due=financialDueAlerts(ledger.open,s.dia).find(x=>x.id===fiscal.id);if(expected&&String(fiscal.data_vencimento)<=new Date(Date.parse(s.dia+'T12:00:00Z')+7*86400000).toISOString().slice(0,10))assert.equal(due?.cents,expected*100);else assert.equal(due,undefined);const single=ledger.open.filter(x=>x.id===fiscal.id);const prediction=forecastObligations(single,String(fiscal.data_vencimento).slice(0,7),1);assert.equal(prediction[0]?.pay,expected*100);}
 assert.equal(r.reversedPayments,i>=16?250000:0);
 const alerts=healthAlerts(s.health,s.dia);
 assert.equal(alerts.withdrawal.length,i>=5&&i<=12?40:0,'Carência dia '+(i+1));
 assert.equal(alerts.ongoing.length,i>=5&&i<=7?40:0);
 assert.equal(alerts.next.length,i>=8&&i<=15?40:0);
 assert.equal(alerts.overdue.length,i>15?40:0);
 if(i===29){assert.equal(r.revenue,16477500);assert.equal(r.expense,14960000);assert.equal(r.result,1517500);assert.equal(r.cashNet,-14282500);assert.equal(r.payable,40000);assert.equal(r.receivable,15840000);assert.equal(r.grossPayments,15170000);assert.equal(r.reversedPayments,250000);}
}
console.log('MONTH_REPORT_HEALTH_QA PASS 30 persisted snapshots, actual settlement report, gross/net cash and sanitary alert dates');

const sample={id:'test',animal_id:'a',tipo:'medicamento',produto:'QA',data_manejo:'2026-11-01',carencia_dias:7};
assert.equal(healthAlerts([sample],'2026-11-20').withdrawal.length,1);assert.equal(healthAlerts([{...sample,data_fim_carencia:'2026-11-05'}],'2026-11-20').withdrawal.length,1);assert.equal(healthAlerts([{...sample,data_fim_carencia:'2026-11-08'}],'2026-11-08').withdrawal.length,1);assert.equal(healthAlerts([{...sample,data_fim_carencia:'2026-11-08'}],'2026-11-09').withdrawal.length,0);assert.equal(healthAlerts([sample],'2026-10-31').withdrawal.length,0);
console.log('HEALTH_WITHDRAWAL_QA PASS missing, inconsistent, inclusive, expired and future dates');
