import {supplementPlan,type DoseUnit} from './supplement-plan';
type Row=Record<string,unknown>;
const s=(v:unknown)=>typeof v==='string'?v:'';
const n=(v:unknown)=>typeof v==='number'||typeof v==='string'&&v.trim()!==''?Number(v):NaN;
const valid=(v:number,min:number,max:number)=>Number.isFinite(v)&&v>=min&&v<=max;
const day=(v:string)=>/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+'T00:00:00Z'))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;
const snapshot=(p:Row)=>p.produto_snapshot&&typeof p.produto_snapshot==='object'?p.produto_snapshot as Row:{};
const cents=(v:unknown)=>{const x=n(v);return valid(x,0,100000000000)&&Number.isSafeInteger(Math.round(x*100))?Math.round(x*100):null};
export function feedingDashboard(farm:string,today:string,lots:Row[],plans:Row[],consumptions:Row[],stocks:Row[]){
 if(!day(today))return null;
 const month=today.slice(0,7)+'-01',lotMap=new Map<string,Row>(),stockMap=new Map<string,Row>();
 for(const l of lots)if(l.fazenda_id===farm)lotMap.set(s(l.id),l);
 for(const e of stocks)if(e.fazenda_id===farm)stockMap.set(s(e.id),e);
 const active=new Map<string,Row[]>(),warnings:string[]=[];
 for(const p of plans){
  if(p.fazenda_id!==farm)continue;
  const start=s(p.inicio),days=n(p.dias),lot=s(p.lote_id),product=snapshot(p),stock=s(product.estoque_id);
  if(!day(start)||!Number.isInteger(days)||!valid(days,1,3650)){warnings.push('Plano com período inválido');continue}
  const delta=(Date.parse(today)-Date.parse(start))/86400000;
  if(delta<0||delta>=days||lotMap.get(lot)?.ativo!==true)continue;
  const key=JSON.stringify([lot,stock?'estoque:'+stock:'produto:'+s(p.suplemento_id)]);
  const group=active.get(key)||[];group.push(p);active.set(key,group);
 }
 const demand=new Map<string,{kg:number;uncertain:boolean;lots:Set<string>}>();
 const rows=[...active.values()].map(group=>{
  const p=group[0],product=snapshot(p),stock=s(product.estoque_id),lot=s(p.lote_id),name=s(product.nome)||'Suplemento',heads=n(p.cabecas);
  const projection=group.length===1?supplementPlan({heads,weight:p.peso_referencia==null?null:n(p.peso_referencia),days:n(p.dias),dose:n(product.dose),unit:s(product.unidade_dose) as DoseUnit,bagKg:null,bagPrice:null,gmd:null,otherDaily:null}):null;
  if(stock){const d=demand.get(stock)||{kg:0,uncertain:false,lots:new Set<string>()};d.lots.add(lot);if(projection)d.kg+=projection.lotDailyKg;else d.uncertain=true;demand.set(stock,d);}
  return {lot,stock,name,planIds:group.map(x=>s(x.id)),planned:projection?.lotDailyKg??null,plannedHeads:projection?heads:null,plannedPerHead:projection?.kg??null,overlap:group.length>1};
 });
 const unique=new Set<string>(),actual:Row[]=[];
 for(const c of consumptions){
  if(c.fazenda_id!==farm)continue;
  const d=s(c.data_consumo);
  if(!day(d)||d<month||d>today)continue;
  if(!s(c.id)||unique.has(s(c.id))||!valid(n(c.quantidade_kg),.001,100000000)||!Number.isInteger(n(c.cabecas))||!valid(n(c.cabecas),1,100000))return null;
  unique.add(s(c.id));actual.push(c);
 }
 const summarize=(list:Row[])=>({records:list.length,kg:list.reduce((a,c)=>a+n(c.quantidade_kg),0),cost:list.length&&list.every(c=>cents(c.custo_total)!==null)?list.reduce((a,c)=>a+cents(c.custo_total)!,0)/100:null,missingCost:list.filter(c=>cents(c.custo_total)===null).length});
 const daily=actual.filter(c=>c.data_consumo===today),matched=new Set<string>();
 const comparisons=rows.map(r=>{
  const records=daily.filter(c=>c.lote_id===r.lot&&r.planIds.includes(s(c.plano_id))&&c.estoque_id===r.stock);
  for(const c of records)matched.add(s(c.id));
  const actual=records.length===1?n(records[0].quantidade_kg):null,heads=records.length===1?n(records[0].cabecas):null;
  return {...r,actual,heads,actualPerHead:actual!==null&&heads!==null?actual/heads:null,cost:records.length===1?summarize(records).cost:null,delta:actual!==null&&r.planned!==null?actual-r.planned:null};
 });
 const unplanned=daily.filter(c=>!matched.has(s(c.id))).map(c=>({lot:s(c.lote_id),stock:s(c.estoque_id),name:s(stockMap.get(s(c.estoque_id))?.nome)||'Insumo',kg:n(c.quantidade_kg),heads:n(c.cabecas),cost:summarize([c]).cost}));
 const inventory=[...demand.entries()].map(([id,d])=>{
  const e=stockMap.get(id),balance=e?.ativo===true&&s(e.unidade).trim().toLowerCase()==='kg'&&valid(n(e.quantidade_atual),0,100000000)?n(e.quantidade_atual):null;
  const currentCost=balance!==null&&balance>0&&valid(n(e?.custo_medio),.000001,100000)?n(e?.custo_medio):null;
  const rate=!d.uncertain&&d.kg>0?d.kg:null;
  return {id,name:s(e?.nome)||'Estoque indisponível',lots:d.lots.size,balance,rate,days:balance!==null&&rate!==null?balance/rate:null,shortage7:balance!==null&&rate!==null?Math.max(0,rate*7-balance):null,projection30:rate!==null&&currentCost!==null?rate*30*currentCost:null,uncertain:d.uncertain};
 });
 const lotIds=new Set([...lotMap.values()].filter(l=>l.ativo===true).map(l=>s(l.id)));
 for(const c of actual)lotIds.add(s(c.lote_id));
 const byLot=[...lotIds].map(id=>({id,name:s(lotMap.get(id)?.nome)||'Lote não identificado',system:s(lotMap.get(id)?.sistema),active:lotMap.get(id)?.ativo===true,today:summarize(daily.filter(c=>c.lote_id===id)),month:summarize(actual.filter(c=>c.lote_id===id)),comparisons:comparisons.filter(c=>c.lot===id),unplanned:unplanned.filter(c=>c.lot===id)})).sort((a,b)=>a.name.localeCompare(b.name,'pt-BR'));
 return {today:summarize(daily),month:summarize(actual),byLot,inventory,warnings,unlinkedPlans:comparisons.filter(c=>!c.stock).length,missingRecords:comparisons.filter(c=>c.actual===null).length};
}
