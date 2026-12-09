export const overheadCategories={energia:'Energia',mao_obra:'Mão de obra',combustivel:'Combustível',manutencao:'Manutenção',depreciacao:'Depreciação',outros:'Outros'} as const;
export type OverheadCategory=keyof typeof overheadCategories;
export type ExpenseOption={id:string;name:string;date:string;value:number;remaining:number};
export type OverheadLine={categoria:string;origem:string;transacao_id:string;valor:string;descricao:string};
export type OverheadItem={categoria:OverheadCategory;origem:'financeiro'|'estimativa';transacao_id:string|null;valor:number;descricao:string};
const uuid=(s:string)=>/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);
const decimal=(s:string,d:number,max:number)=>{if(!new RegExp('^\\d{1,9}(?:\\.\\d{1,'+d+'})?$').test(s.trim()))return null;const n=Number(s);return n>0&&n<=max?n:null};
const validDay=(s:string)=>{if(!/^\d{4}-\d{2}-\d{2}$/.test(s))return false;const d=new Date(s+'T00:00:00Z');return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===s};
export function overheadInput(f:{id:string;batch:string;price:string;reference:string;day:string;confirmed:string},lines:OverheadLine[],today:string){
 if(!uuid(f.id)||!uuid(f.batch)||f.confirmed!=='sim'||lines.length>20)return null;
 const price=f.price.trim()?decimal(f.price,4,100000):null,reference=f.reference.trim();
 if(f.price.trim()?(price===null||reference.length<5||reference.length>300||!validDay(f.day)||f.day>today):!!reference||!!f.day)return null;
 const seen=new Set<string>(),items:OverheadItem[]=[];
 for(const row of lines){
  const {categoria,origem}=row,tid=row.transacao_id.trim().toLowerCase(),value=decimal(row.valor,2,100000000),desc=row.descricao.trim();
  if(!Object.prototype.hasOwnProperty.call(overheadCategories,categoria)||!['financeiro','estimativa'].includes(origem)||value===null||desc.length<5||desc.length>300)return null;
  if(origem==='financeiro'?(!uuid(tid)||categoria==='depreciacao'):!!tid)return null;
  const key=origem==='financeiro'?tid:'estimativa:'+categoria;
  if(seen.has(key))return null;seen.add(key);
  items.push({categoria:categoria as OverheadCategory,origem:origem as OverheadItem['origem'],transacao_id:tid||null,valor:value,descricao:desc});
 }
 return {id:f.id,batch:f.batch,price,reference:reference||null,day:f.day||null,items};
}
export function overheadEstimate(ingredients:number,kg:number,items:OverheadItem[],price:number|null){
 if(!Number.isFinite(ingredients)||ingredients<=0||!Number.isFinite(kg)||kg<=0||items.some(i=>!Number.isFinite(i.valor)||i.valor<=0)||price!==null&&(!Number.isFinite(price)||price<=0))return null;
 const financial=items.filter(i=>i.origem==='financeiro').reduce((s,i)=>s+Math.round(i.valor*100),0)/100;
 const estimates=items.filter(i=>i.origem==='estimativa').reduce((s,i)=>s+Math.round(i.valor*100),0)/100;
 const total=Math.round(ingredients*100+financial*100+estimates*100)/100,alternative=price===null?null:Math.round(price*kg*100)/100;
 return {financial,estimates,total,perKg:total/kg,alternative,saving:alternative===null?null:Math.round((alternative-total)*100)/100};
}
export function expenseOptions(rows:{id:string;descricao:string;data_competencia:string;valor:number|string}[],allocations:{transacao_id:string;valor:number|string}[],linked:string[]):ExpenseOption[]{
 const sums=new Map<string,number>(),excluded=new Set(linked),seen=new Set<string>(),bad=new Set<string>();
 for(const a of allocations){const v=Number(a.valor);if(!Number.isFinite(v)||v<=0){bad.add(a.transacao_id);continue}sums.set(a.transacao_id,(sums.get(a.transacao_id)||0)+Math.round(v*100))}
 const result:ExpenseOption[]=[];
 for(const r of rows){if(seen.has(r.id)){bad.add(r.id);continue}seen.add(r.id);const value=Number(r.valor),remaining=Math.round(value*100)-(sums.get(r.id)||0);if(uuid(r.id)&&!excluded.has(r.id)&&Number.isFinite(value)&&value>0&&remaining>0)result.push({id:r.id,name:r.descricao,date:r.data_competencia,value,remaining:remaining/100})}
 return result.filter(r=>!bad.has(r.id));
}
