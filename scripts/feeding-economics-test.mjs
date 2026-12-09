import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
const modules={};
for(const [name,path] of [['./supplement-performance','../src/lib/supplement-performance.ts'],['economics','../src/lib/feeding-economics.ts']]){
 const js=ts.transpileModule(readFileSync(new URL(path,import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,m={exports:{}};
 new Function('exports','require','module',js)(m.exports,n=>{if(!modules[n])throw Error('Unexpected import '+n);return modules[n]},m);modules[name]=m.exports;
}
const {feedingEconomics:f,planCovers}=modules.economics;
const start='2026-12-01',end='2026-12-11',farm='A',plans=[{id:'p1',lote_id:'l1',fazenda_id:farm,inicio:start,dias:30},{id:'p2',lote_id:'l2',fazenda_id:farm,inicio:start,dias:30}];
const w=plans.flatMap((p,i)=>Array.from({length:2},(_,j)=>[{fazenda_id:farm,lote_id:p.lote_id,animal_id:p.lote_id+j,data_pesagem:start,peso_kg:300},{fazenda_id:farm,lote_id:p.lote_id,animal_id:p.lote_id+j,data_pesagem:end,peso_kg:300+(i===0?8:10)}]).flat());
const c=plans.flatMap((p,i)=>Array.from({length:10},(_,j)=>({id:p.id+j,fazenda_id:farm,lote_id:p.lote_id,plano_id:p.id,estoque_id:'s'+i,data_consumo:'2026-12-'+String(j+1).padStart(2,'0'),quantidade_kg:3,cabecas:2,custo_total:i===0?4:6})));
const other={...c[0],id:'extra',plano_id:'other',estoque_id:'mineral',custo_total:2,quantidade_kg:.2};
const calc=(p=plans,weights=w,cons=[...c,other],confirmed=true,price=12)=>f(farm,start,end,p,weights,cons,confirmed,price);
let count=0;const check=fn=>{fn();count++},close=(a,b)=>assert.ok(Math.abs(a-b)<1e-8);
const r=calc();check(()=>assert.equal(r.comparable,true));check(()=>close(r.a.measured.gmd,.8));check(()=>close(r.b.measured.gmd,1));check(()=>assert.equal(r.a.allCost,42));check(()=>assert.equal(r.b.allCost,60));check(()=>close(r.a.perHeadDay,2.1));check(()=>close(r.b.perKgGain,3));check(()=>close(r.deltaGmd,.2));check(()=>close(r.deltaCost,.9));check(()=>close(r.breakEvenPrice,4.5));check(()=>close(r.difference,1.5));check(()=>close(r.a.contributionPerHeadDay,7.5));
check(()=>assert.equal(calc(plans,w,c,false).comparable,false));check(()=>assert.equal(calc(plans,w,c.slice(1)).comparable,false));check(()=>assert.equal(calc(plans,w.slice(1),c).comparable,false));check(()=>assert.equal(calc(plans,w,[...c,{...other,custo_total:null}]).a.perHeadDay,null));check(()=>assert.equal(calc(plans,w,[...c,{...other,cabecas:1}]).comparable,false));check(()=>assert.equal(calc(plans,w,[...c,{...c[0],id:'duplicate'}]).comparable,false));check(()=>assert.equal(calc(plans,w,[...c,{...other,id:c[0].id}]).comparable,false));check(()=>assert.equal(calc(plans,w,[...c,{...other,fazenda_id:'B'}]).a.allCost,40));check(()=>assert.equal(calc(plans,w,c,true,null).difference,null));check(()=>assert.equal(calc(plans,w,c,true,-1),null));check(()=>assert.equal(calc([plans[0],{...plans[1],lote_id:'l1'}]),null));check(()=>assert.equal(calc([plans[0],{...plans[1],fazenda_id:'B'}]),null));check(()=>assert.equal(calc([plans[0],{...plans[1],dias:2}]),null));
const crossed=w.map(x=>x.lote_id==='l2'&&x.animal_id==='l20'?{...x,animal_id:'l10'}:x);check(()=>assert.equal(calc(plans,crossed,c).overlappingAnimals,1));check(()=>assert.equal(calc(plans,crossed,c).comparable,false));check(()=>assert.equal(calc(plans,w,c.map(x=>x.plano_id==='p2'?{...x,custo_total:1}:x)).breakEvenPrice,null));check(()=>assert.equal(planCovers(plans[0],'2026-12-01','2026-12-31'),true));check(()=>assert.equal(planCovers(plans[0],'2026-12-01','2027-01-01'),false));check(()=>assert.equal(planCovers(plans[0],'2026-02-30',end),false));
console.log('FEEDING_ECONOMICS_QA: PASS ('+count+' assertions)');
