// Shared ledger projection. Not yet wired to the production screens.
type Row=Record<string,unknown>;
const cents=(value:unknown)=>{const n=Number(value);const c=Math.round(n*100);if(!Number.isFinite(n)||!Number.isSafeInteger(c)||c<0||Math.abs(c/100-n)>1e-7)throw Error('Valor financeiro inválido');return c;};
const validDate=(v:unknown):v is string=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+'T12:00:00Z'))&&new Date(v+'T12:00:00Z').toISOString().slice(0,10)===v;
export function settlementProjection(entries:Row[],payments:Row[],reversals:Row[]=[]){
 const byId=new Map<string,Row>(),groups=new Map<string,Row[]>(),seen=new Set<string>();
 for(const e of entries){const id=String(e.id||'');if(!id||byId.has(id))throw Error('Identidade de lançamento inválida');byId.set(id,e);}
 for(const p of payments){
  const id=String(p.id||''),parent=String(p.transacao_id||'');
  if(!id||seen.has(id)||!byId.has(parent)||!validDate(p.data_pagamento)||cents(p.valor)<=0)throw Error('Parcela inválida ou duplicada');
  seen.add(id);const group=groups.get(parent)||[];group.push(p);groups.set(parent,group);
 }
 const paymentMap=new Map(payments.map(p=>[String(p.id),p])),reversed=new Map<string,Row>(),reverseIds=new Set<string>();
 for(const r of reversals){const id=String(r.id||''),p=paymentMap.get(String(r.pagamento_id||''));if(!id||reverseIds.has(id)||!p||reversed.has(String(p.id))||!validDate(r.data_estorno)||String(r.data_estorno)<String(p.data_pagamento))throw Error('Estorno inválido ou duplicado');reverseIds.add(id);reversed.set(String(p.id),r);}
 const competence:Row[]=[],cash:Row[]=[],open:Row[]=[];let undated=0;
 for(const e of entries){
  const id=String(e.id),parts=groups.get(id)||[],total=cents(e.valor);
  if(e.status==='cancelado'){if(parts.length)throw Error('Lançamento cancelado com parcelas');continue;}
  if(!['pago','pendente'].includes(String(e.status)))throw Error('Situação inválida');
  competence.push(e);
  if(!parts.length){
   if(e.status==='pago'){if(validDate(e.data_pagamento))cash.push(e);else undated++;}
   else open.push(e);
   continue;
  }
  const effective=parts.filter(p=>!reversed.has(String(p.id))),paid=effective.reduce((n,p)=>n+cents(p.valor),0),remaining=total-paid,last=effective.map(p=>String(p.data_pagamento)).sort().at(-1);
  if(remaining<0||remaining===0&&(e.status!=='pago'||e.data_pagamento!==last)||remaining>0&&(e.status!=='pendente'||e.data_pagamento!=null))throw Error('Saldo parcelado incompatível');
  for(const p of parts){cash.push({...e,id:p.id,transacao_id:id,valor:cents(p.valor)/100,status:'pago',data_pagamento:p.data_pagamento,estorno:false});
   const r=reversed.get(String(p.id));if(r)cash.push({...e,id:r.id,transacao_id:id,pagamento_id:p.id,valor:-cents(p.valor)/100,status:'pago',data_pagamento:r.data_estorno,estorno:true});
  }
  if(remaining>0)open.push({...e,valor:remaining/100,valor_original:total/100,valor_quitado:paid/100});
 }
 return {competence,cash,open,undated};
}
