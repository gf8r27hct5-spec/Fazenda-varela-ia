type Row=Record<string,unknown>;
export const costFields=['suplemento','silagem','sanidade','mao_obra','demais_diretos','compartilhados'] as const;
export const costLabels=['Suplementos consumidos','Silagem consumida','Sanidade e medicamentos','Mão de obra atribuída','Demais despesas diretas','Parcela de despesas compartilhadas'] as const;
export function moneyCents(v:unknown):number|null{
 if(typeof v!=='number'&&(typeof v!=='string'||!/^\d+(\.\d{1,2})?$/.test(v.trim())))return null;
 const n=Number(v),c=Math.round(n*100);
 return Number.isFinite(n)&&n>=0&&Number.isSafeInteger(c)&&Math.abs(n*100-c)<0.000001?c:null;
}
function day(v:unknown){if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v))return null;const n=Date.parse(v+'T00:00:00Z');return Number.isFinite(n)&&new Date(n).toISOString().slice(0,10)===v?n/86400000:null;}
function weight(v:unknown){if(typeof v!=='number'&&(typeof v!=='string'||!v.trim()))return null;const n=Number(v);return Number.isFinite(n)&&n>0?n:null;}
export function closingMetrics(row:Row){
 const purchase=moneyCents(row.aquisicao),revenue=moneyCents(row.receita),sale=moneyCents(row.despesas_saida),values=costFields.map(k=>moneyCents(row[k]));
 if(purchase===null||revenue===null||sale===null||values.some(v=>v===null))return null;
 const operating=values.reduce<number>((a,b)=>a+(b??0),0),total=purchase+sale+operating,profit=revenue-total;
 if(![operating,total,profit].every(Number.isSafeInteger))return null;
 const a=day(row.data_entrada),b=day(row.data_saida),days=a!==null&&b!==null&&b>=a?b-a:null;
 const w0=weight(row.peso_entrada),w1=weight(row.peso_final),gain=w0!==null&&w1!==null?w1-w0:null;
 return {purchase,revenue,sale,operating,total,profit,days,gain,margin:revenue>0?profit/revenue*100:null,roi:total>0?profit/total*100:null,gmd:gain!==null&&days!==null&&days>0?gain/days:null,daily:days!==null&&days>0?operating/100/days:null,perKg:gain!==null&&gain>0?operating/100/gain:null,breakEven:w1!==null?total/100/w1:null};
}
export function latestClosings(rows:Row[]){
 const result=new Map<string,Row>();const seen=new Set<string>();
 for(const r of rows){if(typeof r.saida_id!=='string'||!r.saida_id||!Number.isSafeInteger(Number(r.versao))||Number(r.versao)<1||!closingMetrics(r)||day(r.data_saida)===null)return null;
 const key=JSON.stringify([r.saida_id,r.versao]);if(seen.has(key))return null;seen.add(key);
 const old=result.get(r.saida_id);if(!old||Number(r.versao)>Number(old.versao))result.set(r.saida_id,r);}
 return [...result.values()];
}
export function summarizeClosings(rows:Row[],key:'month'|'year'|'lot'){
 const latest=latestClosings(rows);if(!latest)return null;const result=new Map<string,{key:string;heads:number;revenue:number;cost:number;profit:number}>();
 for(const row of latest){const m=closingMetrics(row)!;const id=key==='lot'?String(row.lote_id??'sem_lote'):String(row.data_saida).slice(0,key==='month'?7:4);const old=result.get(id)??{key:id,heads:0,revenue:0,cost:0,profit:0};
 const next={key:id,heads:old.heads+1,revenue:old.revenue+m.revenue,cost:old.cost+m.total,profit:old.profit+m.profit};if(!Object.values(next).slice(1).every(Number.isSafeInteger))return null;result.set(id,next);}
 return [...result.values()].sort((a,b)=>b.key.localeCompare(a.key)).map(r=>({...r,margin:r.revenue>0?r.profit/r.revenue*100:null,roi:r.cost>0?r.profit/r.cost*100:null}));
}

export type CostField=typeof costFields[number];
export type ClosingReference={animalId:string;amounts:Partial<Record<CostField,number|null>>;start:string;end:string;historicalFrom:string|null;review:boolean};
export function referenceCostCategory(row:Row):CostField|null{
 const name=String(row.categoria??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
 // Unlinked inputs can be inventory purchases: never propose them as consumed costs.
 if(/estoque|suplement|silagem|racao|concentrado|proteinado|insumo|milho|farelo|soja/.test(name))return null;
 if(row.funcionario_id||row.folha_tipo||/mao de obra|salario|folha|encargo|funcionario|vaqueiro/.test(name))return 'mao_obra';
 if(/sanidade|medicamento|vacina|vermifug|veterin/.test(name))return 'sanidade';
 return row.animal_id||row.lote_id?'demais_diretos':'compartilhados';
}
export function referenceCoversCycle(ref:ClosingReference,animal:Row,exit:Row){
 const entry=day(animal.data_entrada),last=day(exit.data_saida),start=day(ref.start),end=day(ref.end);
 return !ref.review&&entry!==null&&last!==null&&start!==null&&end!==null&&last>=entry&&start===entry&&end===last&&ref.historicalFrom!==null&&Number.isFinite(Date.parse(ref.historicalFrom))&&Date.parse(ref.historicalFrom)<=entry*86400000+10800000;
}
