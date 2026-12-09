import {fiscalSearch,type fiscalHistory} from './fiscal-history';
type History=ReturnType<typeof fiscalHistory>;
type Unit='kg'|'L'|'un';
type RecordPrice={noteId:string;itemId:string;date:string;supplier:string;quantity:number;cents:number;price:number};
const round=(n:number,d=4)=>Number(n.toFixed(d));
// Only unambiguous metric units. Do not infer package contents from a description.
export function comparableQuantity(unit:string,quantity:number):{unit:Unit;quantity:number}|null{
 const u=fiscalSearch(unit);
 const map:Record<string,[Unit,number]>={kg:['kg',1],quilo:['kg',1],quilos:['kg',1],quilograma:['kg',1],quilogramas:['kg',1],g:['kg',0.001],grama:['kg',0.001],gramas:['kg',0.001],l:['L',1],litro:['L',1],litros:['L',1],ml:['L',0.001],mililitro:['L',0.001],mililitros:['L',0.001],un:['un',1],und:['un',1],unidade:['un',1],unidades:['un',1]};
 const found=Object.hasOwn(map,u)?map[u]:null;
 if(!found||!Number.isFinite(quantity)||quantity<=0)return null;
 const q=quantity*found[1];return Number.isFinite(q)&&q>=0.000000001&&q<=1_000_000_000?{unit:found[0],quantity:q}:null;
}
const sum=(records:RecordPrice[])=>records.reduce((s,r)=>s+r.cents,0);
const qty=(records:RecordPrice[])=>records.reduce((s,r)=>s+r.quantity,0);
const weighted=(records:RecordPrice[])=>records.length?sum(records)/100/qty(records):null;
export function fiscalPurchasePrices(history:History,productFilter=''){
 const groups=new Map<string,{name:string;unit:Unit;records:RecordPrice[]}>();
 const itemCounts=new Map<string,number>(),noteCounts=new Map<string,number>();
 for(const n of history){noteCounts.set(n.id,(noteCounts.get(n.id)||0)+1);for(const i of n.items)itemCounts.set(i.id,(itemCounts.get(i.id)||0)+1)}
 const term=fiscalSearch(productFilter);let excluded=0,included=0;
 for(const n of history){
  for(const i of n.items){
   if(term&&!fiscalSearch(i.description).includes(term))continue;
   const name=fiscalSearch(i.description),c=i.quantity===null?null:comparableQuantity(i.unit,i.quantity);
   if(!n.id||noteCounts.get(n.id)!==1||!i.id||itemCounts.get(i.id)!==1||!['pago','pendente','parcial'].includes(n.status)||!['pago','pendente'].includes(i.status)||!name||!c||i.originalCents===null||!Number.isSafeInteger(i.originalCents)||i.originalCents<=0){excluded++;continue}
   const key=JSON.stringify([name,c.unit]),g=groups.get(key)||{name:i.description,unit:c.unit,records:[]};
   g.records.push({noteId:n.id,itemId:i.id,date:n.emission,supplier:n.supplier.trim(),quantity:c.quantity,cents:i.originalCents,price:i.originalCents/100/c.quantity});groups.set(key,g);included++;
  }
 }
 const products=[...groups.entries()].map(([key,g])=>{
  const records=g.records.sort((a,b)=>b.date.localeCompare(a.date)||a.noteId.localeCompare(b.noteId)||a.itemId.localeCompare(b.itemId));
  const latestDate=records[0].date,latest=records.filter(r=>r.date===latestDate),previousDate=records.find(r=>r.date<latestDate)?.date||null,previous=records.filter(r=>r.date===previousDate);
  const last=weighted(latest)!,prior=weighted(previous),suppliers=new Map<string,RecordPrice[]>();
  for(const r of records){const supplier=fiscalSearch(r.supplier);if(!supplier)continue;const list=suppliers.get(supplier)||[];list.push(r);suppliers.set(supplier,list)}
  const supplierStats=[...suppliers.values()].map(list=>({name:list[0].supplier,documents:new Set(list.map(r=>r.noteId)).size,quantity:qty(list),average:weighted(list)!,lastDate:list[0].date,lowest:Math.min(...list.map(r=>r.price))})).sort((a,b)=>a.average-b.average||a.name.localeCompare(b.name,'pt-BR'));
  return {key,name:g.name,unit:g.unit,documents:new Set(records.map(r=>r.noteId)).size,lines:records.length,totalCents:sum(records),quantity:qty(records),average:weighted(records)!,latestDate,latestPrice:last,previousDate,previousPrice:prior,changePct:prior===null||prior<=0?null:round((last/prior-1)*100,2),lowest:Math.min(...records.map(r=>r.price)),suppliers:supplierStats,recent:records.slice(0,10)};
 }).sort((a,b)=>a.name.localeCompare(b.name,'pt-BR')||a.unit.localeCompare(b.unit));
 return {products,included,excluded};
}
