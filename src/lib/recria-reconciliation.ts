// Pure reconciliation helpers. All monetary inputs are integer cents.
const valid=(n:number)=>Number.isSafeInteger(n)&&n>=0;
export function reconcileFeed(purchases:{id:string;cents:number}[],entries:{transactionId:string}[],consumption:{id:string;cents:number|null}[],confirmed:boolean){
 if(!confirmed||new Set(purchases.map(p=>p.id)).size!==purchases.length||new Set(consumption.map(c=>c.id)).size!==consumption.length||new Set(entries.map(e=>e.transactionId)).size!==entries.length||purchases.some(p=>!valid(p.cents))||consumption.some(c=>c.cents===null||!valid(c.cents)))return null;
 const linked=new Set(entries.map(e=>e.transactionId));
 if(purchases.some(p=>!linked.has(p.id)))return null;
 const cash=purchases.reduce((n,p)=>n+p.cents,0),cost=consumption.reduce((n,c)=>n+c.cents!,0);
 return valid(cash)&&valid(cost)?{purchaseCashCents:cash,consumedCostCents:cost}:null;
}
export function allocateShared(cents:number,weights:{id:string;weight:number}[]){
 if(!valid(cents)||!weights.length||new Set(weights.map(w=>w.id)).size!==weights.length||weights.some(w=>!Number.isSafeInteger(w.weight)||w.weight<=0))return null;
 const total=weights.reduce((n,w)=>n+BigInt(w.weight),BigInt(0));
 const rows=weights.map(w=>({id:w.id,cents:Number(BigInt(cents)*BigInt(w.weight)/total),remainder:BigInt(cents)*BigInt(w.weight)%total}));
 rows.sort((a,b)=>a.remainder===b.remainder?a.id.localeCompare(b.id):a.remainder>b.remainder?-1:1);
 let remaining=cents-rows.reduce((n,w)=>n+w.cents,0);for(const row of rows){if(remaining>0){row.cents++;remaining--;}}
 return rows.map(({id,cents})=>({id,cents}));
}
export function historicalAnimalDays(rows:{animalId:string;lotId:string;startDay:number;endDay:number}[],startDay:number,endDay:number,confirmed:boolean){
 if(!confirmed||!Number.isSafeInteger(startDay)||!Number.isSafeInteger(endDay)||endDay<=startDay||rows.some(r=>!Number.isSafeInteger(r.startDay)||!Number.isSafeInteger(r.endDay)||r.endDay<=r.startDay))return null;
 const sorted=[...rows].sort((a,b)=>a.animalId.localeCompare(b.animalId)||a.startDay-b.startDay);
 for(let i=1;i<sorted.length;i++)if(sorted[i].animalId===sorted[i-1].animalId&&sorted[i].startDay<sorted[i-1].endDay)return null;
 const result=new Map<string,number>();for(const r of rows){const days=Math.max(0,Math.min(endDay,r.endDay)-Math.max(startDay,r.startDay));if(days)result.set(r.lotId,(result.get(r.lotId)||0)+days);}
 return [...result].map(([id,weight])=>({id,weight}));
}
export function individualMargin(s:{purchase:number|null;revenue:number|null;direct:number|null;allocated:number|null;confirmed:boolean}){
 const values=[s.purchase,s.revenue,s.direct,s.allocated];if(!s.confirmed||values.some(v=>v===null||!valid(v)))return null;
 const cost=s.purchase!+s.direct!+s.allocated!;if(!valid(cost))return null;
 return {costCents:cost,marginCents:s.revenue!-cost,marginPct:s.revenue!>0?(s.revenue!-cost)/s.revenue!*100:null};
}

 // Whole-day snapshots at local midnight (Belém UTC-03). Partial days are excluded.
export function auditedDailyWeights(events:{animalId:string;lotId:string|null;status:string|null;at:string;initial:boolean}[],animalIds:string[],start:string,end:string){
 const day=86400000, first=Date.parse(start+'T00:00:00-03:00'),last=Date.parse(end+'T00:00:00-03:00');
 if(!Number.isFinite(first)||!Number.isFinite(last)||last<first||last-first>366*day||!animalIds.length||new Set(animalIds).size!==animalIds.length)return null;
 const totals=new Map<string,number>();
 for(const id of animalIds){
 const rows=events.filter(e=>e.animalId===id).map(e=>({...e,t:Date.parse(e.at)})).sort((a,b)=>a.t-b.t);
 if(!rows.length||rows.some((e,i)=>!Number.isFinite(e.t)||(i>0&&e.t===rows[i-1].t))||(rows[0].initial&&rows[0].t>first))return null;
 let i=0;let state:typeof rows[number]|undefined;
 for(let t=first;t<=last;t+=day){
 while(i<rows.length&&rows[i].t<=t)state=rows[i++];
 if(state?.status==='ativo'){if(!state.lotId)return null;totals.set(state.lotId,(totals.get(state.lotId)||0)+1);}
 }
 }
 return [...totals].map(([id,weight])=>({id,weight}));
}

export function splitCropExpense(total:number,assigned:number[],stockLinked:boolean){
 if(!valid(total)||assigned.some(n=>!valid(n)))return null;
 const crop=assigned.reduce((a,b)=>a+b,0);
 if(!valid(crop)||crop>total||(stockLinked&&assigned.length>0))return null;
 return {crop,remaining:stockLinked?0:total-crop};
}

type HistoryEvent={animalId:string;lotId:string|null;status:string|null;at:string;initial:boolean};
type RecordedCost={id:string;day:string;cents:number|null;lotId:string|null;animalId:string|null;basis:'day'|'period';expectedHeads?:number|null};
/** Read-only allocation of known, reconciled cost lines. Missing historical coverage is not zero. */
export function allocateHistoricalCosts(events:HistoryEvent[],animalIds:string[],costs:RecordedCost[],start:string,end:string){
 const parse=(d:string)=>{if(!/^\d{4}-\d{2}-\d{2}$/.test(d))return NaN;const t=Date.parse(d+'T00:00:00Z');return Number.isFinite(t)&&new Date(t).toISOString().slice(0,10)===d?t:NaN;};
 const first=parse(start),last=parse(end),day=86400000;
 if(!Number.isFinite(first)||!Number.isFinite(last)||last<first||last-first>366*day||!animalIds.length||new Set(animalIds).size!==animalIds.length||!costs.length||new Set(costs.map(c=>c.id)).size!==costs.length)return null;
 const known=new Set(animalIds),days=new Map<string,Map<string,string>>(),weights=new Map<string,Map<string,number>>();
 const grouped=new Map<string,HistoryEvent[]>(),changedLots=new Map<string,Set<string>>();
 for(const e of events){if(!known.has(e.animalId))continue;const group=grouped.get(e.animalId)??[];group.push(e);grouped.set(e.animalId,group);}
 for(const id of animalIds){
  const rows=(grouped.get(id)??[]).map(e=>({...e,t:Date.parse(e.at)})).sort((a,b)=>a.t-b.t);
  if(!rows.length||rows.some((e,i)=>!Number.isFinite(e.t)||(i>0&&(e.t===rows[i-1].t||e.initial)))||(rows[0].initial&&rows[0].t>first+10800000))return null;
  // Daily feed records have no feeding timestamp. Same-day membership changes make the recipients ambiguous even if the head count matches.
  for(let j=0;j<rows.length;j++){
   const event=rows[j],local=event.t-10800000,midnight=Math.floor(local/day)*day;
   if(midnight<first||midnight>last||local===midnight)continue;
   const prev=rows[j-1],before=prev?.status==='ativo'?(prev.lotId??''):null,after=event.status==='ativo'?(event.lotId??''):null;
   if(before===after)continue;
   const key=new Date(midnight).toISOString().slice(0,10),changed=changedLots.get(key)??new Set<string>();
   if(before!==null)changed.add(before);if(after!==null)changed.add(after);changedLots.set(key,changed);
  }
  let i=0;let state:typeof rows[number]|undefined;
  for(let t=first;t<=last;t+=day){
   while(i<rows.length&&rows[i].t<=t+10800000)state=rows[i++];
   if(state?.status!=='ativo')continue;
   if(!state.lotId)return null;
   const key=new Date(t).toISOString().slice(0,10),daily=days.get(key)??new Map<string,string>();
   daily.set(id,state.lotId);days.set(key,daily);
   const perLot=weights.get(id)??new Map<string,number>();perLot.set(state.lotId,(perLot.get(state.lotId)??0)+1);weights.set(id,perLot);
  }
 }
 const result=new Map<string,number>();let total=0;
 for(const c of costs){
  if(!c.id||!Number.isFinite(parse(c.day))||c.day<start||c.day>end||c.cents===null||!valid(c.cents)||!['day','period'].includes(c.basis))return null;
  const daily=days.get(c.day);
  let eligible:{id:string;weight:number}[]=[];
  if(c.animalId){
   if(!known.has(c.animalId)||!daily?.has(c.animalId)||(c.lotId&&daily.get(c.animalId)!==c.lotId))return null;
   eligible=[{id:c.animalId,weight:1}];
  }else if(c.basis==='day'){
   eligible=[...(daily??new Map<string,string>())].filter(([,lot])=>!c.lotId||lot===c.lotId).map(([id])=>({id,weight:1}));
  }else{
   eligible=[...weights].map(([id,lots])=>({id,weight:c.lotId?lots.get(c.lotId)??0:[...lots.values()].reduce((n,v)=>n+v,0)})).filter(w=>w.weight>0);
  }
  const changed=changedLots.get(c.day);
  if(c.expectedHeads!==undefined&&changed?.size&&(!c.lotId||changed.has(c.lotId)||changed.has('')))return null;
  if(c.expectedHeads!==undefined&&(c.basis!=='day'||c.expectedHeads===null||!Number.isSafeInteger(c.expectedHeads)||c.expectedHeads<=0||eligible.length!==c.expectedHeads))return null;
  const allocated=allocateShared(c.cents,eligible);if(!allocated)return null;
  total+=c.cents;if(!valid(total))return null;
  for(const a of allocated){const next=(result.get(a.id)??0)+a.cents;if(!valid(next))return null;result.set(a.id,next);}
 }
 return {totalCents:total,rows:[...result].map(([animalId,cents])=>{const animalDays=[...(weights.get(animalId)?.values()??[])].reduce((a,b)=>a+b,0);return {animalId,cents,animalDays,perDayCents:animalDays?cents/animalDays:null};})};
}

/** Only explicitly classified consumption enters recovery; mixed aggregated supplies need review. */
export function feedRecoveryDecision(destinations:unknown[]):'include'|'exclude'|'review'{
 if(!destinations.length||destinations.some(x=>!['venda','fora_venda','outra_receita'].includes(String(x))))return 'review';
 if(destinations.every(x=>x==='venda'))return 'include';
 if(destinations.every(x=>x==='fora_venda'||x==='outra_receita'))return 'exclude';
 return 'review';
}
