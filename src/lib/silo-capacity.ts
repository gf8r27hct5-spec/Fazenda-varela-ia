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
