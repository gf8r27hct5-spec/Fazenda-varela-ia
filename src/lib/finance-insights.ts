type Row=Record<string,unknown>;
const text=(v:unknown)=>String(v??'');
const cents=(v:unknown)=>{const n=Math.round(Number(v)*100);return Number.isSafeInteger(n)&&n>=0?n:0;};
const sum=(rows:Row[])=>rows.reduce((n,r)=>n+cents(r.valor),0)/100;
const monthShift=(day:string,n:number)=>{const d=new Date(day.slice(0,7)+'-01T12:00:00Z');d.setUTCMonth(d.getUTCMonth()+n);return d.toISOString().slice(0,7)};
const by=(rows:Row[],key:(r:Row)=>string)=>{const groups=new Map<string,Row[]>();for(const r of rows){const k=key(r);const a=groups.get(k)||[];a.push(r);groups.set(k,a);}return [...groups].map(([nome,items])=>({nome,valor:sum(items),lancamentos:items.length})).sort((a,b)=>b.valor-a.valor);};
export function financeFacts(entries:Row[],centers:Row[],today:string,from:string|null,to:string|null){
 const all=entries.filter(r=>r.status!=='cancelado'),month=today.slice(0,7),next=monthShift(today,1),previous=monthShift(today,-1);
 const start=from|| (to?null:month+'-01'),end=to||(from?null:today);
 const inRange=(v:unknown)=>typeof v==='string'&&(!start||v>=start)&&(!end||v<=end);
 const period=all.filter(r=>inRange(r.data_competencia)),expenses=period.filter(r=>r.tipo==='despesa'),income=period.filter(r=>r.tipo==='receita');
 const settled=all.filter(r=>r.status==='pago'&&inRange(r.data_pagamento)),pending=all.filter(r=>r.status==='pendente'),pay=pending.filter(r=>r.tipo==='despesa'),receive=pending.filter(r=>r.tipo==='receita');
 const centerName=(r:Row)=>text(centers.find(c=>c.id===r.centro_custo_id)?.nome)||'Sem centro identificado';
 const prior=all.filter(r=>r.tipo==='despesa'&&text(r.data_competencia).startsWith(previous));
 const current=all.filter(r=>r.tipo==='despesa'&&text(r.data_competencia).startsWith(month)&&text(r.data_competencia)<=today);
 const priorComparable=prior.filter(r=>text(r.data_competencia).slice(8,10)<=today.slice(8,10));
 const priorLastDay=new Date(Date.UTC(Number(previous.slice(0,4)),Number(previous.slice(5,7)),0)).getUTCDate();
 const priorEnd=previous+'-'+String(Math.min(Number(today.slice(8,10)),priorLastDay)).padStart(2,'0');
 const upcoming=Array.from({length:12},(_,i)=>{const m=monthShift(today,i);return {mes:m,a_pagar:sum(pay.filter(r=>text(r.data_vencimento).startsWith(m))),a_receber:sum(receive.filter(r=>text(r.data_vencimento).startsWith(m)))};});
 const past=pay.filter(r=>r.data_vencimento&&text(r.data_vencimento)<today);
 const dueSoon=new Date(today+'T12:00:00Z');dueSoon.setUTCDate(dueSoon.getUTCDate()+7);const limit=dueSoon.toISOString().slice(0,10);
 const soon=pay.filter(r=>r.data_vencimento&&text(r.data_vencimento)>=today&&text(r.data_vencimento)<=limit);
 const category=by(expenses,r=>text(r.categoria)||'Outros');
 const details=period.slice().sort((a,b)=>text(b.data_competencia).localeCompare(text(a.data_competencia))).slice(0,100).map(r=>({tipo:r.tipo,descricao:r.descricao,categoria:r.categoria,centro:centerName(r),valor:cents(r.valor)/100,competencia:r.data_competencia,vencimento:r.data_vencimento,pagamento:r.data_pagamento,status:r.status}));
 return {periodo:{inicio:start,fim:end},quantidade_lancamentos:period.length,receitas:sum(income),despesas:sum(expenses),resultado_registrado:(Math.round(sum(income)*100)-Math.round(sum(expenses)*100))/100,caixa:{recebimentos:sum(settled.filter(r=>r.tipo==='receita')),pagamentos:sum(settled.filter(r=>r.tipo==='despesa')),quitados_sem_data_em_todo_historico:all.filter(r=>r.status==='pago'&&!r.data_pagamento).length},despesas_por_categoria:category,despesas_por_centro:by(expenses,centerName),despesas_por_fornecedor:by(expenses,r=>text(r.fornecedor_cliente).trim()||'Não informado'),comparacao_mes_ate_hoje:{mes_atual:month,mes_anterior:previous,despesas_atual:sum(current),despesas_anterior_mes_completo:sum(prior),despesas_anterior_mesmo_dia:sum(priorComparable),inicio_atual:month+'-01',fim_atual:today,inicio_anterior:previous+'-01',fim_anterior:priorEnd,lancamentos_atual:current.length,lancamentos_anterior:priorComparable.length,diferenca_reais:(Math.round(sum(current)*100)-Math.round(sum(priorComparable)*100))/100,variacao_percentual:sum(priorComparable)>0?Math.round((sum(current)/sum(priorComparable)-1)*10000)/100:null},compromissos:{a_pagar:sum(pay),a_receber:sum(receive),vencidos:sum(past),vencem_ate:limit,proximos_7_dias:sum(soon),sem_vencimento:sum(pay.filter(r=>!r.data_vencimento)),a_pagar_proximo_mes:sum(pay.filter(r=>text(r.data_vencimento).startsWith(next))),previsao_12_meses:upcoming},detalhes_recentes:details,detalhes_limitados:period.length>details.length,observacao:'Totais de todos os registros não cancelados. Competência e caixa são diferentes. Não representa saldo bancário, lucro contábil nem garantia de completude dos registros. Compromissos são de todos os períodos.'};
}
