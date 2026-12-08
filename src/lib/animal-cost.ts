type Row=Record<string,unknown>;
export type CostScope='geral'|'corte'|'leite';
const norm=(v:unknown)=>String(v??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase();
export function costPeriod(today:string,period:string){const end=new Date(today+'T12:00:00Z'),start=new Date(end);if(period==='mes')start.setUTCDate(1);else start.setUTCDate(start.getUTCDate()-(period==='90'?89:period==='365'?364:period==='180'?179:29));return {start:start.toISOString().slice(0,10),end:today,days:Math.round((end.getTime()-start.getTime())/86400000)+1};}
export function animalCostSnapshot(animals:Row[],entries:Row[],centers:Row[],period:{start:string;end:string;days:number},scope:CostScope,mode:'competencia'|'caixa',destination:'todos'|'venda'='todos'){
 const active=animals.filter(a=>a.status==='ativo'),beef=active.filter(a=>a.sistema!=='leite').length,dairy=active.filter(a=>a.sistema==='leite').length,heads=destination==='venda'?beef:scope==='corte'?beef:scope==='leite'?dairy:active.length;
 const centerMap=new Map(centers.map(c=>[c.id,norm(c.nome)]));
 const activity=(r:Row)=>{const name=centerMap.get(r.centro_custo_id)||'';return /^(gado de )?corte$|^recria$|^pecuaria de corte$/.test(name)?'corte':/^(gado de )?leite$|^atividade leiteira$|^pecuaria leiteira$/.test(name)?'leite':'geral';};
 const dateKey=mode==='caixa'?'data_pagamento':'data_competencia';
 const eligible=entries.filter(r=>r.tipo==='despesa'&&['pago','pendente'].includes(String(r.status))&&(mode!=='caixa'||r.status==='pago')&&typeof r[dateKey]==='string'&&String(r[dateKey])>=period.start&&String(r[dateKey])<=period.end&&Number.isFinite(Number(r.valor))&&Number(r.valor)>=0);
 const selected=eligible.filter(r=>destination==='venda'?r.destino_custo_venda==='venda'&&!r.aquisicao_animal&&r.origem!=='saida':scope==='geral'||activity(r)===scope);
 const sum=(rows:Row[])=>rows.reduce((n,r)=>n+Math.round(Number(r.valor)*100),0)/100;
 const total=sum(selected),shared=sum(eligible.filter(r=>activity(r)==='geral'));
 const categories=new Map<string,number>();for(const r of selected){const k=String(r.categoria||'Outros');categories.set(k,(categories.get(k)||0)+Math.round(Number(r.valor)*100));}
 const perHead=selected.length&&heads>0?total/heads:null;
 return {heads,beef,dairy,records:selected.length,total,shared,perHead,perDay:perHead!==null&&period.days>0?perHead/period.days:null,monthlyEquivalent:perHead!==null&&period.days>0?perHead/period.days*30:null,categories:[...categories].map(([name,cents])=>({name,value:cents/100,perHead:heads?cents/100/heads:null,share:total>0?cents/100/total*100:0})).sort((a,b)=>b.value-a.value),missingPaymentDates:entries.filter(r=>r.tipo==='despesa'&&r.status==='pago'&&!r.data_pagamento).length};
}

export function customCostPeriod(today:string,start:unknown,end:unknown){
 const parse=(v:unknown)=>{if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v))return NaN;const n=Date.parse(v+'T00:00:00Z');return Number.isFinite(n)&&new Date(n).toISOString().slice(0,10)===v?n:NaN;};
 const a=parse(start),b=parse(end),t=parse(today),days=(b-a)/86400000+1;
 return typeof start==='string'&&typeof end==='string'&&Number.isFinite(t)&&b<=t&&Number.isSafeInteger(days)&&days>=1&&days<=366?{start,end,days}:null;
}
