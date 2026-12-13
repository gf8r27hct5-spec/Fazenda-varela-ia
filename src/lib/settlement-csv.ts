// Export a single accounting basis at a time. Never combine original and parcel totals.
type Row=Record<string,unknown>;
type Ledger={competence:Row[];cash:Row[];open:Row[]};
const safe=(value:unknown)=>{let s=String(value??'');if(/^[\s\u0000-\u001f]*[=+@-]/.test(s)||/^[\t\r\n]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"';};
function amount(v:unknown){const n=Number(v),c=Math.round(n*100);if(!Number.isFinite(n)||!Number.isSafeInteger(c)||Math.abs(c/100-n)>1e-7)throw Error('Valor inválido');return (c/100).toFixed(2).replace('.',',');}
export function settlementCsv(ledger:Ledger,mode:'caixa'|'abertos',start:string,end:string,center:string,centers:{id:string;nome:string}[]){
 if(!['caixa','abertos'].includes(mode)||!/^\d{4}-\d{2}-\d{2}$/.test(start)||!/^\d{4}-\d{2}-\d{2}$/.test(end)||start>end)throw Error('Critérios inválidos');
 const names=new Map(centers.map(c=>[c.id,c.nome]));
 if(center!=='geral'&&center!=='sem-centro'&&!names.has(center))throw Error('Centro inválido');
 const matches=(r:Row)=>center==='geral'||(center==='sem-centro'?!names.has(String(r.centro_custo_id||'')):r.centro_custo_id===center);
 const header=mode==='caixa'?['Data do movimento','Tipo','Natureza','Descrição','Centro','ID do lançamento','ID do movimento','Valor líquido (R$)']:['Vencimento','Tipo','Descrição','Centro','ID do lançamento','Valor original (R$)','Valor quitado líquido (R$)','Saldo atual (R$)'];
 const rows=(mode==='caixa'?ledger.cash.filter(r=>typeof r.data_pagamento==='string'&&r.data_pagamento>=start&&r.data_pagamento<=end):ledger.open).filter(matches);
 const key=mode==='caixa'?'data_pagamento':'data_vencimento';
 rows.sort((a,b)=>String(a[key]||'9999').localeCompare(String(b[key]||'9999'))||String(a.id).localeCompare(String(b.id)));
 const lines=rows.map(r=>{
 const name=names.get(String(r.centro_custo_id||''))||'Sem centro identificado';
 const fields=mode==='caixa'?[r.data_pagamento,r.tipo,r.estorno===true?'Estorno':r.transacao_id?'Parcela':'Quitação integral',r.descricao,name,r.transacao_id||r.id,r.id,amount(r.valor)]:[r.data_vencimento,r.tipo,r.descricao,name,r.id,amount(r.valor_original??r.valor),amount(r.valor_quitado??0),amount(r.valor)];
 // Numeric values are generated internally, not raw strings. Keep negative reversals numeric in CSV.
 const numeric=mode==='caixa'?7:5;
 return fields.map((v,i)=>i>=numeric?'"'+v+'"':safe(v)).join(';');
 });
 return '\uFEFF'+[header.map(safe).join(';'),...lines].join('\r\n');
}
