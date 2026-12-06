type Row=Record<string,unknown>;
export const destinations=['venda','outra_receita','investimento','fora_venda','revisar'] as const;
export function eligibleSaleCost(r:Row){return r.tipo==='despesa'&&r.status!=='cancelado'&&r.origem!=='saida'&&!r.aquisicao_animal;}
export function saleCostSummary(rows:Row[]){
 const totals={venda:0,outra_receita:0,investimento:0,fora_venda:0,revisar:0,diretos:0,geral:0};
 for(const r of rows){if(r.tipo!=='despesa'||r.status==='cancelado')continue;const cents=Math.round(Number(r.valor)*100);if(!Number.isSafeInteger(cents)||cents<0)continue;totals.geral+=cents;if(!eligibleSaleCost(r)){totals.diretos+=cents;continue;}const key=destinations.find(k=>k===r.destino_custo_venda)||'revisar';totals[key]+=cents;}
 return totals;
}

export type SaleDestination=typeof destinations[number];
export const destinationLabels:Record<SaleDestination,string>={venda:'Recuperar na venda do gado',outra_receita:'Coberto por outra receita',investimento:'Investimento / benfeitoria',fora_venda:'Fora do custo da venda',revisar:'A classificar'};
export function parseSaleDestination(value:unknown):SaleDestination|null{
 if(value==null||value==='')return 'revisar';
 return destinations.find(k=>k===value)??null;
}
export function confirmedSaleCost(r:Row){return eligibleSaleCost(r)&&r.destino_custo_venda==='venda';}
