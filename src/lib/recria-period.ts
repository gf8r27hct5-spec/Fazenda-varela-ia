type Row=Record<string,unknown>;
function validDay(v:unknown):v is string{
 if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v))return false;
 const t=Date.parse(v+'T00:00:00Z');
 return Number.isFinite(t)&&new Date(t).toISOString().slice(0,10)===v;
}
function amountCents(v:unknown){
 if(typeof v!=='number'&&(typeof v!=='string'||!/^\d+(\.\d{1,2})?$/.test(v.trim())))return null;
 const value=Number(v),n=Math.round(value*100);
 return Number.isFinite(value)&&value>=0&&Number.isSafeInteger(n)&&Math.abs(value*100-n)<0.000001?n:null;
}
export function financialPeriod(rows:Row[],start:string,end:string){
 let revenue=0,expenses=0,selected=0,review=0,missingPayment=0,invalid=0;
 const seen=new Set<string>();
 if(!validDay(start)||!validDay(end)||start>=end)return {revenue,expenses,selected,review,missingPayment,invalid:1,balance:0};
 for(const r of rows){
 if(r.status==='cancelado')continue;
 if(!validDay(r.data_competencia)){invalid++;continue;}
 if(r.data_competencia<start||r.data_competencia>=end)continue;
 const n=amountCents(r.valor);
 if(typeof r.id!=='string'||!r.id.trim()||seen.has(r.id)||n===null||!['receita','despesa'].includes(String(r.tipo))){invalid++;continue;}seen.add(r.id);
 if(r.status==='pago'&&!validDay(r.data_pagamento))missingPayment++;
 if(r.tipo==='receita'){revenue+=n;continue;}expenses+=n;
 if(r.aquisicao_animal||r.origem==='saida')continue;
 if(r.destino_custo_venda==='venda')selected+=n;
 else if(!['outra_receita','investimento','fora_venda'].includes(String(r.destino_custo_venda)))review+=n;
 }
 if(![revenue,expenses,selected,review,revenue-expenses].every(Number.isSafeInteger))invalid++;
 return {revenue,expenses,selected,review,missingPayment,invalid,balance:revenue-expenses};
}
