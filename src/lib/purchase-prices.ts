type Row=Record<string,unknown>;
const str=(v:unknown)=>typeof v==='string'?v.trim():'';
const norm=(v:string)=>v.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\s+/g,' ');
const round=(v:number,d=4)=>Number(v.toFixed(d));
export function purchasePriceHistory(stock:Row[],moves:Row[],transactions:Row[]){
 const byTx=new Map(transactions.map(t=>[t.id,t]));
 const byItem=new Map(stock.map(s=>[s.id,s]));
 const seen=new Set<unknown>(),records:{id:string;itemId:string;item:string;unit:string;date:string;supplier:string;quantity:number;value:number;unitPrice:number}[]=[];
 for(const m of moves){
  if(m.tipo!=='entrada'||!m.transacao_id||seen.has(m.transacao_id))continue;
  const t=byTx.get(m.transacao_id),s=byItem.get(m.estoque_id);
  if(!t||!s||!['pago','pendente'].includes(str(t.status))||t.tipo!=='despesa'||t.origem!=='foto')continue;
  const q=Number(m.quantidade),v=Number(m.valor_total),day=str(t.data_competencia),unit=str(s.unidade);
  if(!Number.isFinite(q)||q<=0||!Number.isFinite(v)||v<=0||!/^\d{4}-\d{2}-\d{2}$/.test(day)||!unit)continue;
  seen.add(m.transacao_id);
  records.push({id:str(m.id),itemId:str(s.id),item:str(s.nome),unit,date:day,supplier:str(t.fornecedor_cliente)||'Fornecedor não informado',quantity:q,value:v,unitPrice:round(v/q)});
 }
 const groups=new Map<string,typeof records>();
 for(const r of records){const group=groups.get(r.itemId)||[];group.push(r);groups.set(r.itemId,group);}
 return [...groups.values()].map(group=>{
  group.sort((a,b)=>b.date.localeCompare(a.date)||b.id.localeCompare(a.id));
  const total=group.reduce((n,r)=>n+r.value,0),qty=group.reduce((n,r)=>n+r.quantity,0);
  const latestDate=group[0].date,latest=group.filter(r=>r.date===latestDate),previousDate=group.find(r=>r.date<latestDate)?.date||null,previous=group.filter(r=>r.date===previousDate);
  const weighted=(g:typeof records)=>g.length?round(g.reduce((n,r)=>n+r.value,0)/g.reduce((n,r)=>n+r.quantity,0)):null;
  const latestPrice=weighted(latest),previousPrice=weighted(previous);
  const suppliers=new Map<string,typeof records>();
  for(const r of group){const key=norm(r.supplier);suppliers.set(key,[...(suppliers.get(key)||[]),r]);}
  return {itemId:group[0].itemId,item:group[0].item,unit:group[0].unit,count:group.length,quantity:round(qty,3),value:round(total,2),weightedPrice:round(total/qty),latestDate,latestPrice,previousDate,previousPrice,changePct:latestPrice!==null&&previousPrice!==null&&previousPrice>0?round((latestPrice/previousPrice-1)*100,2):null,suppliers:[...suppliers.values()].map(g=>({name:g[0].supplier,count:g.length,quantity:round(g.reduce((n,r)=>n+r.quantity,0),3),weightedPrice:weighted(g),lastDate:g[0].date})).sort((a,b)=>(a.weightedPrice??Infinity)-(b.weightedPrice??Infinity)),recent:group.slice(0,10)};
 }).sort((a,b)=>a.item.localeCompare(b.item,'pt-BR'));
}
