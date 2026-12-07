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
