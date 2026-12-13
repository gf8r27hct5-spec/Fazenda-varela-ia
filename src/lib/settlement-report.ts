// Reports consume the canonical projection, never raw parcel totals plus original transactions.
type Row=Record<string,unknown>;
export type Ledger={competence:Row[];cash:Row[];open:Row[];undated:number};
const cents=(v:unknown)=>{const n=Number(v),c=Math.round(n*100);if(!Number.isFinite(n)||!Number.isSafeInteger(c)||Math.abs(c/100-n)>1e-7)throw Error('Valor inválido');return c;};
const sum=(rows:Row[],kind:string)=>rows.filter(r=>r.tipo===kind).reduce((n,r)=>n+cents(r.valor),0);
export function settlementReport(ledger:Ledger,start:string,end:string,center='geral',knownCenters:string[]=[]){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(start)||!/^\d{4}-\d{2}-\d{2}$/.test(end)||start>end)throw Error('Período inválido');
 const matches=(r:Row)=>center==='geral'||(center==='sem-centro'?!knownCenters.includes(String(r.centro_custo_id||'')):r.centro_custo_id===center);
 const inPeriod=(v:unknown)=>typeof v==='string'&&v>=start&&v<=end;
 const competence=ledger.competence.filter(r=>matches(r)&&inPeriod(r.data_competencia));
 const cash=ledger.cash.filter(r=>matches(r)&&inPeriod(r.data_pagamento));
 const open=ledger.open.filter(matches);
 const due=open.filter(r=>inPeriod(r.data_vencimento));
 const grossCash=cash.filter(r=>r.estorno!==true),reverseCash=cash.filter(r=>r.estorno===true);
 const revenue=sum(competence,'receita'),expense=sum(competence,'despesa'),cashIn=sum(cash,'receita'),cashOut=sum(cash,'despesa');
 return {revenue,expense,result:revenue-expense,cashIn,cashOut,cashNet:cashIn-cashOut,grossReceipts:sum(grossCash,'receita'),grossPayments:sum(grossCash,'despesa'),reversedReceipts:Math.abs(sum(reverseCash,'receita')),reversedPayments:Math.abs(sum(reverseCash,'despesa')),payable:sum(open,'despesa'),receivable:sum(open,'receita'),duePayable:sum(due,'despesa'),dueReceivable:sum(due,'receita'),undated:ledger.competence.filter(r=>matches(r)&&r.status==='pago'&&!r.data_pagamento).length};
}
