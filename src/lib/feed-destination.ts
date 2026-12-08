type Row=Record<string,unknown>;
export const feedDestinations=['revisar','venda','fora_venda','outra_receita'] as const;
export type FeedDestination=typeof feedDestinations[number];
export const feedLabels:Record<FeedDestination,string>={revisar:'A revisar',venda:'Recuperar na venda',fora_venda:'Fora da venda',outra_receita:'Coberto por outra atividade'};
export function feedDestination(v:unknown):FeedDestination{return feedDestinations.includes(v as FeedDestination)?v as FeedDestination:'revisar';}
export function resolveFeedRevisions(rows:Row[],revisions:Row[],kind:'consumo'|'movimento'){
 const key=kind==='consumo'?'consumo_id':'movimento_id',grouped=new Map<unknown,Row[]>();
 for(const r of revisions){if(r[key]==null)continue;const list=grouped.get(r[key])??[];list.push(r);grouped.set(r[key],list);}
 return rows.map(row=>{
  const history=[...(grouped.get(row.id)??[])].sort((a,b)=>Number(a.versao)-Number(b.versao));
  let current=feedDestination(row.destino_custo_venda),valid=true,version=0;
  for(const r of history){
   if(Number(r.versao)!==version+1||Number(r.versao_anterior)!==version||r.destino_anterior!==current||!feedDestinations.includes(r.destino_novo as FeedDestination)||r.destino_novo===current){valid=false;break;}
   current=feedDestination(r.destino_novo);version++;
  }
  return {...row,destino_original:feedDestination(row.destino_custo_venda),destino_custo_venda:valid?current:'revisar',destino_versao:valid?version:null,destino_historico:history};
 });
}
