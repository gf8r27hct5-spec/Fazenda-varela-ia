export function siloCapacity(length:number|null,width:number|null,height:number|null,volume:number|null,density:number|null){
 const valid=(v:number|null)=>v===null||Number.isFinite(v)&&v>0;
 if(![length,width,height,volume,density].every(valid)||density!==null&&density>1500)return null;
 const m3=volume??(length!==null&&width!==null&&height!==null?length*width*height:null);
 return {volume:m3,kg:m3===null||density===null?null:m3*density};
}
export function siloBalance(rows:{tipo:string;quantidade_kg:unknown}[]){
 let incoming=0,feed=0,loss=0;
 for(const r of rows){const kg=Number(r.quantidade_kg);if(!Number.isFinite(kg)||kg<=0)return null; if(r.tipo==='saldo_inicial'||r.tipo==='colheita')incoming+=kg;else if(r.tipo==='fornecimento')feed+=kg;else if(r.tipo==='perda')loss+=kg;else return null;}
 return {incoming,feed,loss,balance:incoming-feed-loss};
}

export function siloAutonomy(balance:number,heads:number,kgPerHead:number){if(!Number.isFinite(balance)||balance<0||!Number.isSafeInteger(heads)||heads<=0||!Number.isFinite(kgPerHead)||kgPerHead<=0)return null;const daily=heads*kgPerHead;if(!Number.isFinite(daily)||daily<=0)return null;const days=balance/daily;return Number.isFinite(days)?{daily,days,fullDays:Math.floor(days)}:null;}

export function dailySiloSupply(rows:{tipo:unknown;lote_id:unknown;data_movimento:unknown;quantidade_kg:unknown}[]){const groups=new Map<string,{lot:string;day:string;kg:number}>();for(const r of rows){if(r.tipo!=='fornecimento')continue;const lot=String(r.lote_id??''),day=String(r.data_movimento??''),kg=Number(r.quantidade_kg);if(!lot||!/^\d{4}-\d{2}-\d{2}$/.test(day)||!Number.isFinite(kg)||kg<=0)return null;const key=JSON.stringify([lot,day]);const prev=groups.get(key);const total=(prev?.kg??0)+kg;if(!Number.isFinite(total))return null;groups.set(key,{lot,day,kg:total});}return [...groups.values()].sort((a,b)=>b.day.localeCompare(a.day)||a.lot.localeCompare(b.lot));}

export function supplyPerHead(kg:number,heads:number){return Number.isFinite(kg)&&kg>=0&&Number.isSafeInteger(heads)&&heads>0?kg/heads:null;}

export function forageCost(cost:number,harvestKg:number,lossPercent:number,kgPerHead:number,heads:number){if(![cost,harvestKg,lossPercent,kgPerHead,heads].every(Number.isFinite)||cost<0||harvestKg<=0||lossPercent<0||lossPercent>=100||kgPerHead<0||!Number.isSafeInteger(heads)||heads<=0)return null;const usableKg=harvestKg*(1-lossPercent/100),unitCost=cost/usableKg,headDaily=unitCost*kgPerHead,lotDaily=headDaily*heads;return [usableKg,unitCost,headDaily,lotDaily].every(Number.isFinite)?{usableKg,unitCost,headDaily,lotDaily}:null;}

export function weightedForageValue(entries:{kg:number;unitCost:number|null}[]){let kg=0,value=0;for(const e of entries){if(!Number.isFinite(e.kg)||e.kg<=0||e.unitCost===null||!Number.isFinite(e.unitCost)||e.unitCost<0)return null;kg+=e.kg;value+=e.kg*e.unitCost;}return kg>0&&Number.isFinite(kg)&&Number.isFinite(value)?{kg,value,unitCost:value/kg}:null;}

// Replay in recorded order; unknown acquisition costs invalidate the valuation until a new fully costed stock cycle.
export function movingForageValue(rows:{tipo:string;kg:number;unitCost:number|null}[]){let kg=0,value=0,feedCost=0,lossCost=0;for(const r of rows){if(!Number.isFinite(r.kg)||r.kg<=0)return null;if(r.tipo==='colheita'||r.tipo==='saldo_inicial'){if(r.unitCost===null||!Number.isFinite(r.unitCost)||r.unitCost<0)return null;kg+=r.kg;value+=r.kg*r.unitCost;}else if(r.tipo==='fornecimento'||r.tipo==='perda'){if(kg<=0||r.kg>kg+1e-7)return null;const removed=Math.min(r.kg,kg),cost=removed*value/kg;if(r.tipo==='fornecimento')feedCost+=cost;else lossCost+=cost;kg-=removed;value-=cost;if(kg<1e-7){kg=0;value=0;}}else return null;if(![kg,value,feedCost,lossCost].every(Number.isFinite))return null;}return {kg,value,unitCost:kg>0?value/kg:null,feedCost,lossCost};}

export function forageLotCosts(rows:{tipo:string;kg:number;unitCost:number|null;lot:string;day:string}[]){let kg=0,value=0;const totals=new Map<string,{lot:string;day:string;kg:number;cost:number}>();for(const r of rows){if(!Number.isFinite(r.kg)||r.kg<=0)return null;if(r.tipo==='colheita'||r.tipo==='saldo_inicial'){if(r.unitCost===null||!Number.isFinite(r.unitCost)||r.unitCost<0)return null;kg+=r.kg;value+=r.kg*r.unitCost;}else if(r.tipo==='fornecimento'||r.tipo==='perda'){if(kg<=0||r.kg>kg+1e-7)return null;const removed=Math.min(kg,r.kg),cost=removed*value/kg;if(r.tipo==='fornecimento'){if(!r.lot||!r.day)return null;const key=JSON.stringify([r.lot,r.day]),prev=totals.get(key);totals.set(key,{lot:r.lot,day:r.day,kg:(prev?.kg??0)+removed,cost:(prev?.cost??0)+cost});}kg-=removed;value-=cost;if(kg<1e-7){kg=0;value=0;}}else return null;if(!Number.isFinite(kg)||!Number.isFinite(value))return null;}return [...totals.values()];}

export function consolidateForageCosts(supply:{lot:string;day:string;kg:number}[],sources:({lot:string;day:string;kg:number;cost:number}[]|null)[]){const sums=new Map<string,{kg:number;cost:number}>();for(const source of sources){if(source===null)continue;for(const x of source){if(!Number.isFinite(x.kg)||x.kg<=0||!Number.isFinite(x.cost)||x.cost<0)return null;const key=JSON.stringify([x.lot,x.day]),old=sums.get(key);sums.set(key,{kg:(old?.kg??0)+x.kg,cost:(old?.cost??0)+x.cost});}}return supply.map(x=>{const s=sums.get(JSON.stringify([x.lot,x.day]));return {...x,cost:s&&Math.abs(s.kg-x.kg)<1e-6&&Number.isFinite(s.cost)?s.cost:null};});}

export function dailyDietCost(forage:number|null, supplements:{cost:number|null;heads:number}[],heads:number|null){const valid=(n:number|null):n is number=>n!==null&&Number.isFinite(n)&&n>=0;const supplementCost=supplements.length&&supplements.every(s=>valid(s.cost))?supplements.reduce((a,s)=>a+s.cost!,0):null;const total=valid(forage)&&valid(supplementCost)?forage+supplementCost:null;const consistent=heads!==null&&Number.isSafeInteger(heads)&&heads>0&&supplements.every(s=>s.heads===heads);return {supplementCost,total,perHead:consistent&&total!==null?total/heads!:null,consistent};}

export function recentForageDemand(rows:{day:string;kg:number}[],end:string,days:number){if(!Number.isSafeInteger(days)||days<1||days>90||!/^\d{4}-\d{2}-\d{2}$/.test(end))return null;const t=Date.parse(end+'T00:00:00Z');if(!Number.isFinite(t)||new Date(t).toISOString().slice(0,10)!==end)return null;const daily=new Map<string,number>();for(const r of rows){if(!Number.isFinite(r.kg)||r.kg<=0)return null;daily.set(r.day,(daily.get(r.day)??0)+r.kg);}let total=0,covered=0;for(let i=0;i<days;i++){const key=new Date(t-i*86400000).toISOString().slice(0,10),kg=daily.get(key);if(kg!==undefined){covered++;total+=kg;}}return {covered,days,total,average:covered===days&&Number.isFinite(total)?total/days:null};}
export function forageStockForecast(balance:number,daily:number|null,asOf:string){if(!Number.isFinite(balance)||balance<0||daily===null||!Number.isFinite(daily)||daily<=0||!/^\d{4}-\d{2}-\d{2}$/.test(asOf))return null;const t=Date.parse(asOf+'T00:00:00Z'),days=balance/daily;if(!Number.isFinite(t)||new Date(t).toISOString().slice(0,10)!==asOf||!Number.isFinite(days)||days>36500)return null;return {days,fullDays:Math.floor(days),firstShortDay:new Date(t+(Math.floor(days)+1)*86400000).toISOString().slice(0,10)};}

export function forageReserve(balance:number,daily:number,leadDays:number,safetyDays:number,cycleDays:number){if(![balance,daily,leadDays,safetyDays,cycleDays].every(Number.isFinite)||balance<0||daily<=0||![leadDays,safetyDays,cycleDays].every(n=>Number.isSafeInteger(n)&&n>=0)||cycleDays<1)return null;const safetyKg=daily*safetyDays,reorderKg=daily*(leadDays+safetyDays),targetKg=daily*(leadDays+safetyDays+cycleDays),requiredKg=Math.max(0,targetKg-balance);if(![safetyKg,reorderKg,targetKg,requiredKg].every(Number.isFinite))return null;return {safetyKg,reorderKg,targetKg,requiredKg,orderNow:balance<=reorderKg,shortBeforeDelivery:balance<daily*leadDays};}

export function feedingEconomics(v:{heads:number;weight:number;gmd:number;days:number;dailyFeed:number;purchase:number;other:number;saleKg:number}){if(!Object.values(v).every(Number.isFinite)||!Number.isSafeInteger(v.heads)||v.heads<=0||v.weight<=0||v.gmd<=0||!Number.isSafeInteger(v.days)||v.days<=0||[v.dailyFeed,v.purchase,v.other,v.saleKg].some(n=>n<0))return null;const gain=v.gmd*v.days,finalWeight=v.weight+gain,feed=v.dailyFeed*v.days,total=v.purchase+feed+v.other,revenue=finalWeight*v.saleKg,margin=revenue-total;const result={gain,finalWeight,feed,total,revenue,margin,lotMargin:margin*v.heads,costGain:v.dailyFeed/v.gmd,breakEven:total/finalWeight,returnPct:total>0?100*margin/total:null};return Object.values(result).every(n=>n===null||Number.isFinite(n))?result:null;}

export function harvestUnitCost(harvests:{kg:number}[],costs:number[]){if(!harvests.length||!costs.length||harvests.some(h=>!Number.isFinite(h.kg)||h.kg<=0)||costs.some(c=>!Number.isFinite(c)||c<0))return null;const kg=harvests.reduce((a,h)=>a+h.kg,0),cost=costs.reduce((a,c)=>a+c,0);return Number.isFinite(kg)&&Number.isFinite(cost)?cost/kg:null;}
export function forageLossMetrics(balance:{incoming:number;feed:number;loss:number;balance:number},lossCost:number|null){if(!Object.values(balance).every(n=>Number.isFinite(n)&&n>=0)||balance.incoming<=0||Math.abs(balance.incoming-balance.feed-balance.loss-balance.balance)>1e-6)return null;return {lossPct:100*balance.loss/balance.incoming,lossKg:balance.loss,lossCost:lossCost!==null&&Number.isFinite(lossCost)&&lossCost>=0?lossCost:null};}

export function simulateSiloTransfer(origin:{kg:number;value:number},destination:{kg:number;value:number},quantity:number){if(![origin.kg,origin.value,destination.kg,destination.value,quantity].every(Number.isFinite)||origin.kg<=0||origin.value<0||destination.kg<0||destination.value<0||(destination.kg===0&&destination.value!==0)||quantity<=0||quantity>origin.kg)return null;const cost=quantity/origin.kg*origin.value;const result={origin:{kg:origin.kg-quantity,value:origin.value-cost},destination:{kg:destination.kg+quantity,value:destination.value+cost},cost};return Object.values(result.origin).concat(Object.values(result.destination),cost).every(Number.isFinite)?result:null;}

export function previewLatestMovementReversal(rows:{id:string;tipo:string;quantidade_kg:unknown}[],target:string,reversed:string[],reason:string){if(!target||reason.trim().length<5||reason.trim().length>1000||reversed.includes(target)||new Set(rows.map(r=>r.id)).size!==rows.length)return null;const active=rows.filter(r=>!reversed.includes(r.id));if(active.at(-1)?.id!==target)return null;const before=siloBalance(active),after=siloBalance(active.slice(0,-1));if(!before||!after||before.balance<0||after.balance<0)return null;return {target,before:before.balance,after:after.balance,delta:after.balance-before.balance,reason:reason.trim()};}

export function periodFeedingCost(rows:{lot:string;day:string;cost:number|null}[],lot:string,start:string,end:string){const parse=(d:string)=>{const t=Date.parse(d+'T00:00:00Z');return Number.isFinite(t)&&new Date(t).toISOString().slice(0,10)===d?t:NaN;};const a=parse(start),b=parse(end),days=(b-a)/86400000;if(!lot||!Number.isSafeInteger(days)||days<1||days>366)return null;const selected=rows.filter(r=>r.lot===lot&&r.day>=start&&r.day<end),seen=new Set<string>();let known=0,total=0;for(const r of selected){if(!Number.isFinite(parse(r.day))||seen.has(r.day))return null;seen.add(r.day);if(r.cost!==null&&Number.isFinite(r.cost)&&r.cost>=0){known++;total+=r.cost;}}return Number.isFinite(total)?{days,registeredDays:seen.size,knownDays:known,knownSubtotal:total,total:known===days?total:null}:null;}

/** Replays every withdrawal, including nonrecoverable ones, at its own silo's moving cost.
 * Keep the source ID and destination before aggregating by lot/day.
 * An unknown opening cost stays unknown until all that inventory is exhausted.
 */
export function forageMovementCosts(rows:{id:string;tipo:string;kg:number;unitCost:number|null;lot:string;day:string;destination:unknown}[]){
 let kg=0,value:number|null=0;const seen=new Set<string>();
 const supplies:{id:string;lot:string;day:string;kg:number;cost:number|null;destination:unknown}[]=[];
 for(const r of rows){
  if(!r.id||seen.has(r.id)||!Number.isFinite(r.kg)||r.kg<=0)return null;seen.add(r.id);
  const t=Date.parse(r.day+'T00:00:00Z');if(!Number.isFinite(t)||new Date(t).toISOString().slice(0,10)!==r.day)return null;
  if(r.tipo==='colheita'||r.tipo==='saldo_inicial'){
   if(r.unitCost!==null&&(!Number.isFinite(r.unitCost)||r.unitCost<0))return null;
   value=value===null||r.unitCost===null?null:value+r.kg*r.unitCost;kg+=r.kg;
  }else if(r.tipo==='fornecimento'||r.tipo==='perda'){
   if(kg<=0||r.kg>kg+1e-7)return null;const removed=Math.min(kg,r.kg),cost=value===null?null:removed*value/kg;
   if(r.tipo==='fornecimento'){if(!r.lot)return null;supplies.push({id:r.id,lot:r.lot,day:r.day,kg:removed,cost,destination:r.destination});}
   kg-=removed;if(value!==null&&cost!==null)value-=cost;
   if(kg<1e-7){kg=0;value=0;}
  }else return null;
  if(!Number.isFinite(kg)||(value!==null&&!Number.isFinite(value)))return null;
 }
 return supplies;
}
/** Aggregate explicitly recoverable movements only; reconcile selected IDs against the physical ledger. */
export function recoverableForageCosts(expected:{id:string;lot:string;day:string;kg:number;destination:unknown}[],valued:ReturnType<typeof forageMovementCosts>[]){
 const all=valued.flatMap(v=>v??[]),seen=new Set<string>(),groups=new Map<string,{lot:string;day:string;kg:number;cost:number|null}>();
 if(new Set(all.map(x=>x.id)).size!==all.length)return null;
 let pending=0;
 for(const e of expected){
  if(!e.id||seen.has(e.id)||!e.lot||!Number.isFinite(e.kg)||e.kg<=0)return null;seen.add(e.id);
  if(e.destination==='fora_venda'||e.destination==='outra_receita')continue;
  if(e.destination!=='venda'){pending++;continue;}
  const match=all.find(x=>x.id===e.id),cost=match&&match.lot===e.lot&&match.day===e.day&&match.destination===e.destination&&Math.abs(match.kg-e.kg)<1e-6?match.cost:null;
  if(cost===null||!Number.isFinite(cost)||cost<0)pending++;
  const key=JSON.stringify([e.lot,e.day]),old=groups.get(key);
  const nextCost=cost===null||old?.cost===null?null:(old?.cost??0)+cost;
  if(nextCost!==null&&!Number.isFinite(nextCost))return null;
  groups.set(key,{lot:e.lot,day:e.day,kg:(old?.kg??0)+e.kg,cost:nextCost});
 }
 return {pending,rows:[...groups.values()]};
}
