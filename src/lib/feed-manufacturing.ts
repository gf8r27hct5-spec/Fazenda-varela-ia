import type {NutritionStock} from './nutrition-stock';
import type {RecipeIngredient} from './feed-recipe';
export type ProductionFields={id:string;version:string;destination:string;planned:string;produced:string;day:string;notes:string;confirmed:string};
const uuid=(s:string)=>/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);
const mass=(s:string)=>/^\d{1,6}(?:\.\d{1,3})?$/.test(s.trim())?Number(s):NaN;
export function productionInput(f:ProductionFields,today:string){
 const planned=mass(f.planned),produced=mass(f.produced),notes=f.notes.trim();
 if(!uuid(f.id)||!uuid(f.version)||!uuid(f.destination)||f.confirmed!=='sim'||f.day!==today||!Number.isFinite(planned)||!Number.isFinite(produced)||planned<.001||planned>100000||produced<.001||produced>planned||notes.length>500||produced<planned&&notes.length<5)return null;
 return {id:f.id,version:f.version,destination:f.destination,planned,produced,day:f.day,notes};
}
const grams=(kg:number)=>{const g=Math.round(kg*1000);return Number.isSafeInteger(g)&&g>0&&Math.abs(kg*1000-g)<1e-6?g:null};
export function manufacturingEstimate(items:RecipeIngredient[],recipeWeight:number,stocks:NutritionStock[],planned:number,produced:number,destination:string){
 const w=grams(recipeWeight),p=grams(planned),y=grams(produced);
 if(w===null||p===null||y===null||p>100000000||y>p||!items.length||items.length>30||new Set(items.map(i=>i.estoque_id)).size!==items.length)return null;
 const q=items.map(i=>grams(i.quantidade_kg));
 if(q.some(x=>x===null)||q.reduce<number>((s,x)=>s+(x??0),0)!==w)return null;
 const lines=items.map((i,index)=>{
  const g=BigInt(q[index]!)*BigInt(p),den=BigInt(w),exact=g%den===BigInt(0);
  const required=Number(g)/Number(den)/1000,stock=stocks.find(s=>s.id===i.estoque_id);
  const price=stock?.priceKg??null;
  // Display only an estimate; the locked database recalculates monetary precision.
  const cost=price!==null&&Number.isFinite(price)&&price>0?Math.round((required*price+Number.EPSILON)*100)/100:null;
  return {id:i.estoque_id,name:stock?.name||'Ingrediente indisponível',required,available:stock?.balanceKg??null,missing:stock?Math.max(0,required-stock.balanceKg):null,exact,cost};
 });
 const total=lines.some(i=>i.cost===null)?null:lines.reduce((s,i)=>s+i.cost!,0);
 const valid=!!destination&&!items.some(i=>i.estoque_id===destination)&&lines.every(i=>i.exact&&i.required>=.001&&i.missing!==null&&i.missing<1e-9&&i.cost!==null)&&total!==null&&total>0;
 return {lines,total,costKg:total===null?null:total/produced,loss:(p-y)/1000,lossPct:100*(p-y)/p,valid};
}
