import type {NutritionStock} from './nutrition-stock';
export type RecipeIngredient={estoque_id:string;quantidade_kg:number};
export const recipeUuid=(v:string)=>/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
export function recipeIngredients(ids:unknown[],quantities:unknown[]):RecipeIngredient[]|null{
 if(ids.length!==quantities.length||ids.length<1||ids.length>30)return null;
 const seen=new Set<string>(),result:RecipeIngredient[]=[];
 for(let i=0;i<ids.length;i++){
  const id=ids[i],q=quantities[i];
  if(typeof id!=='string'||!recipeUuid(id)||typeof q!=='string'||!/^\d+(?:\.\d{1,3})?$/.test(q.trim()))return null;
  const key=id.toLowerCase(),kg=Number(q);
  if(seen.has(key)||!Number.isFinite(kg)||kg<0.001||kg>100000)return null;
  seen.add(key);result.push({estoque_id:key,quantidade_kg:kg});
 }
 return result;
}
export function recipeInput(fields:{recipe:string;name:string;previous:string;reason:string;confirmed:string},ids:unknown[],quantities:unknown[]){
 const {recipe,name,previous,reason,confirmed}=fields;
 if(confirmed!=='sim'||!/^\d{1,10}$/.test(previous)||Number(previous)>2147483646||reason.trim().length<5||reason.trim().length>500||recipe&&(!recipeUuid(recipe)||Number(previous)<1)||!recipe&&(Number(previous)!==0||!name.trim()||name.trim().length>120))return null;
 const items=recipeIngredients(ids,quantities);
 return items?{recipe:recipe||null,name:recipe?null:name.trim(),previous:Number(previous),reason:reason.trim(),items}:null;
}
export function recipeEstimate(items:RecipeIngredient[],stocks:NutritionStock[]){
 if(!items.length||items.length>30||new Set(items.map(i=>i.estoque_id)).size!==items.length||items.some(i=>!Number.isFinite(i.quantidade_kg)||i.quantidade_kg<0.001||i.quantidade_kg>100000))return null;
 const weight=items.reduce((s,i)=>s+i.quantidade_kg,0);
 const lines=items.map(i=>{const stock=stocks.find(s=>s.id===i.estoque_id),price=stock?.priceKg??null;return {...i,name:stock?.name||'Insumo indisponível',percent:i.quantidade_kg/weight*100,price,available:!!stock,missing:stock?Math.max(0,i.quantidade_kg-stock.balanceKg):null}});
 const total=lines.some(i=>i.price===null)?null:lines.reduce((s,i)=>s+i.quantidade_kg*i.price!,0);
 return {weight,lines,total,priceKg:total===null?null:total/weight,allAvailable:lines.every(i=>i.available)};
}
