type Row=Record<string,unknown>;
const str=(v:unknown)=>typeof v==='string'?v.trim():'';
export const fiscalSearch=(v:unknown)=>str(v).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\s+/g,' ');
const numeric=(v:unknown)=>typeof v==='number'||typeof v==='string'&&v.trim()!==''?Number(v):NaN;
const validCents=(v:unknown)=>{const n=numeric(v);return Number.isSafeInteger(n)&&n>=0?n:null};
const day=(v:unknown)=>{const s=str(v);if(!/^\d{4}-\d{2}-\d{2}$/.test(s))return '';const d=new Date(s+'T12:00:00Z');return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===s?s:''};
export type FiscalHistoryFilter={start:string;end:string;supplier:string;product:string;reference:string;origin:string;status:string};
export function fiscalHistoryFilters(input:Row):FiscalHistoryFilter{
 const start=day(input.inicio),end=day(input.fim);
 if((input.inicio&&!start)||(input.fim&&!end)||(start&&end&&start>end))throw Error('Período inválido.');
 const origin=str(input.origem),status=str(input.situacao);
 return {start,end,supplier:fiscalSearch(input.fornecedor).slice(0,180),product:fiscalSearch(input.produto).slice(0,180),reference:fiscalSearch(input.referencia).slice(0,80),origin:['foto','xml','offline','sem_chave'].includes(origin)?origin:'',status:['pago','pendente','parcial','cancelado','divergente'].includes(status)?status:''};
}
export type FiscalStatus='pago'|'pendente'|'parcial'|'cancelado'|'divergente';
export const fiscalStatusLabels:Record<FiscalStatus,string>={pago:'Pago',pendente:'Pendente',parcial:'Parcialmente pago',cancelado:'Cancelado',divergente:'Revisar vínculos'};
export function fiscalHistory(farmId:string,headers:Row[],lines:Row[],transactions:Row[],filter:FiscalHistoryFilter){
 const tx=new Map<string,Row>(),byNote=new Map<string,Row[]>();
 for(const t of transactions)if(t.fazenda_id===farmId)tx.set(str(t.id),t);
 for(const i of lines)if(i.fazenda_id===farmId){const id=str(i.nota_id),group=byNote.get(id)||[];group.push(i);byNote.set(id,group)}
 const results=[];
 for(const h of headers){
  if(h.fazenda_id!==farmId)continue;
  const id=str(h.id),emission=day(h.data_emissao),supplier=str(h.fornecedor),number=str(h.numero_documento),key=str(h.chave_fiscal),origin=str(h.origem);
  if(!id||!emission||filter.start&&emission<filter.start||filter.end&&emission>filter.end||filter.supplier&&!fiscalSearch(supplier).includes(filter.supplier)||filter.reference&&!fiscalSearch(key+' '+number).includes(filter.reference)||filter.origin==='sem_chave'&&key||filter.origin&&filter.origin!=='sem_chave'&&filter.origin!==origin)continue;
  const group=(byNote.get(id)||[]).sort((a,b)=>Number(a.ordem)-Number(b.ordem));
  if(filter.product&&!group.some(i=>fiscalSearch(i.descricao).includes(filter.product)))continue;
  const total=validCents(h.total_centavos);let original=0,paid=0,pending=0,canceled=0,invalid=total===null||!group.length;
  const seen=new Set<string>(),nextDue:string[]=[];
  const items=group.map(i=>{
   const cents=validCents(i.valor_centavos),tid=str(i.transacao_id),t=tx.get(tid),quantity=numeric(i.quantidade),unit=str(i.unidade);
   if(cents===null||cents===0)invalid=true;else original+=cents;
   const current=t?numeric(t.valor):NaN,currentCents=Number.isFinite(current)?Math.round(current*100):null,status=str(t?.status),due=day(t?.data_vencimento);
   const matched=!!t&&!!tid&&!seen.has(tid)&&t.tipo==='despesa'&&currentCents===cents&&['pago','pendente','cancelado'].includes(status);
   seen.add(tid);
   if(!matched)invalid=true;
   else if(status==='pago'){paid+=cents!;if(!day(t?.data_pagamento))invalid=true;}
   else if(status==='pendente'){pending+=cents!;if(due)nextDue.push(due);}
   else canceled+=cents!;
   return {id:str(i.id),description:str(i.descricao),category:str(i.categoria),quantity:Number.isFinite(quantity)&&quantity>0?quantity:null,unit,originalCents:cents,unitPrice:cents!==null&&Number.isFinite(quantity)&&quantity>0&&unit?cents/100/quantity:null,status:matched?status:'divergente',due,paid:day(t?.data_pagamento),destination:str(i.destino_original)};
  });
  if(original!==total||paid+pending+canceled!==total)invalid=true;
  // Original document value is not changed by payments or canceled entries.
  const status:FiscalStatus=invalid?'divergente':canceled===total?'cancelado':canceled>0?'divergente':paid===total?'pago':pending===total?'pendente':'parcial';
  if(filter.status&&status!==filter.status)continue;
  results.push({id,supplier,number,key,origin,emission,totalCents:total,status,paidCents:invalid?null:paid,pendingCents:invalid?null:pending,canceledCents:invalid?null:canceled,nextDue:nextDue.sort()[0]||'',items});
 }
 return results.sort((a,b)=>b.emission.localeCompare(a.emission)||a.id.localeCompare(b.id));
}
export function fiscalHistoryTotals(rows:ReturnType<typeof fiscalHistory>){
 return {count:rows.length,originalCents:rows.reduce((s,r)=>s+(r.totalCents||0),0),paidCents:rows.reduce((s,r)=>s+(r.paidCents||0),0),pendingCents:rows.reduce((s,r)=>s+(r.pendingCents||0),0),canceledCents:rows.reduce((s,r)=>s+(r.canceledCents||0),0),unreconciled:rows.filter(r=>r.status==='divergente').length};
}
