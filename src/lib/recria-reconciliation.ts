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
