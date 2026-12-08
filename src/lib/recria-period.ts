type Row=Record<string,unknown>;
export function financialPeriod(rows:Row[],start:string,end:string){
 let revenue=0,expenses=0,selected=0,review=0,missingPayment=0,invalid=0;
 const seen=new Set<unknown>();
 for(const r of rows){if(r.status==='cancelado')continue;const d=String(r.data_competencia??'');if(d<start||d>=end)continue;
 const n=r.valor==null?NaN:Math.round(Number(r.valor)*100);
 if(!r.id||seen.has(r.id)||!Number.isSafeInteger(n)||n<0||!['receita','despesa'].includes(String(r.tipo))){invalid++;continue;}seen.add(r.id);
 if(r.status==='pago'&&!r.data_pagamento)missingPayment++;
 if(r.tipo==='receita'){revenue+=n;continue;}expenses+=n;
 if(r.aquisicao_animal||r.origem==='saida')continue;
 if(r.destino_custo_venda==='venda')selected+=n;
 else if(!['outra_receita','investimento','fora_venda'].includes(String(r.destino_custo_venda)))review+=n;
 }
 return {revenue,expenses,selected,review,missingPayment,invalid,balance:revenue-expenses};
}
