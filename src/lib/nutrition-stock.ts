type Row=Record<string,unknown>;
const text=(v:unknown)=>typeof v==='string'?v.trim():'';
const num=(v:unknown)=>typeof v==='number'||typeof v==='string'&&v.trim()!==''?Number(v):NaN;
const massFactor=(unit:unknown)=>['kg','quilo','quilos','quilograma','quilogramas'].includes(text(unit).toLowerCase())?1:['g','grama','gramas'].includes(text(unit).toLowerCase())?0.001:null;
export type NutritionStock={id:string;name:string;balanceKg:number;priceKg:number|null};
export function nutritionStock(farmId:string,rows:Row[]):NutritionStock[]{
 const counts=new Map<string,number>();for(const row of rows)if(row.fazenda_id===farmId)counts.set(text(row.id),(counts.get(text(row.id))||0)+1);
 const result:NutritionStock[]=[];
 for(const row of rows){
  const id=text(row.id),name=text(row.nome),factor=massFactor(row.unidade),balance=num(row.quantidade_atual),average=num(row.custo_medio);
  if(row.fazenda_id!==farmId||row.ativo!==true||!id||counts.get(id)!==1||!name||factor===null||!Number.isFinite(balance)||balance<0||balance>100000000)continue;
  const price=average/factor;
  result.push({id,name,balanceKg:balance*factor,priceKg:balance>0&&Number.isFinite(price)&&price>0&&price<=100000?price:null});
 }
 return result.sort((a,b)=>a.name.localeCompare(b.name,'pt-BR')||a.id.localeCompare(b.id));
}
export function ingredientPrice(stockId:string,manual:number|null,stocks:NutritionStock[]):number|null{
 return stockId?stocks.find(s=>s.id===stockId)?.priceKg??null:manual;
}
export function stockRequirements(items:{stockId:string;kg:number}[],stocks:NutritionStock[],multiplier:number){
 if(!Number.isFinite(multiplier)||multiplier<=0||items.some(i=>!Number.isFinite(i.kg)||i.kg<=0))return null;
 const needs=new Map<string,number>();let unlinkedKg=0;
 for(const item of items){
  const kg=item.kg*multiplier;if(!Number.isFinite(kg))return null;
  if(!item.stockId){unlinkedKg+=kg;continue}
  needs.set(item.stockId,(needs.get(item.stockId)||0)+kg);
 }
 return {unlinkedKg,items:[...needs].map(([id,requiredKg])=>{const s=stocks.find(x=>x.id===id);return {id,name:s?.name||'Insumo indisponível',requiredKg,availableKg:s?.balanceKg??null,missingKg:s?Math.max(0,requiredKg-s.balanceKg):null}})};
}
export function mixProjection(batchKg:number,priceKg:number|null,heads:number,days:number,doseKg:number){
 if(!Number.isFinite(batchKg)||batchKg<=0||!Number.isInteger(heads)||heads<1||heads>100000||!Number.isInteger(days)||days<1||days>3650||!Number.isFinite(doseKg)||doseKg<0.001||doseKg>150||priceKg!==null&&(!Number.isFinite(priceKg)||priceKg<0||priceKg>100000))return null;
 const dailyKg=heads*doseKg,periodKg=dailyKg*days;
 return {dailyKg,periodKg,multiplier:periodKg/batchKg,dailyHeadCost:priceKg===null?null:priceKg*doseKg,lotDailyCost:priceKg===null?null:priceKg*dailyKg,periodCost:priceKg===null?null:priceKg*periodKg};
}
