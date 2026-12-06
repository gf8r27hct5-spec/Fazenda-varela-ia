import {createHash} from 'node:crypto';
const canonical=(s:string)=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
export function receiptIdentity(supplier:string,date:string,document:unknown){
 if(typeof document!=='string'||document.length>80)return null;
 const name=canonical(supplier),number=canonical(document);
 if(!name||!number||!/[0-9]/.test(number))return null;
 return createHash('sha256').update(JSON.stringify([name,date,number])).digest('hex');
}
export function similarReceipt(rows:{fornecedor_cliente?:string|null;observacoes?:string|null;valor:unknown}[],supplier:string,totalCents:number){
 const groups=new Map<string,number>();
 for(const row of rows){
  if(canonical(row.fornecedor_cliente||'')!==canonical(supplier))continue;
  const group=row.observacoes?.match(/^Nota ([a-f0-9]{16})(?: \||$)/)?.[1];
  if(group)groups.set(group,(groups.get(group)||0)+Math.round(Number(row.valor)*100));
 }
 return [...groups.values()].some(v=>v===totalCents);
}
