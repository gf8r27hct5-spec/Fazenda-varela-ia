import {RecriaClosing} from '@/components/recria-closing';
import {referenceCostCategory,costFields,type CostField,type ClosingReference} from '@/lib/recria-closing';
import {dailySiloSupply,forageMovementCosts,recoverableForageCosts,consolidateForageCosts,harvestUnitCost} from '@/lib/silo-capacity';
import {Card,Stat} from '@/components/app-shell';
import {money} from '@/lib/farm';
import {allocateShared,auditedDailyWeights,splitCropExpense,allocateHistoricalCosts,feedRecoveryDecision} from '@/lib/recria-reconciliation';
type Row=Record<string,unknown>;
export function CostReconciliationPreview({lots,animals,transactions,movements,consumption,history,silage,harvests,forageCosts,silageHeads,start,end,exits,closingRows,closingStatus,canConfirm=false}:{lots:Row[];animals:Row[];transactions:Row[];movements:Row[];consumption:Row[];history:Row[];silage:Row[];harvests:Row[];forageCosts:Row[];silageHeads:Row[];start:string;end:string;exits:Row[];closingRows:Row[]|null;closingStatus?:string;canConfirm?:boolean}){
 const cents=(v:unknown)=>{if(typeof v!=='number'&&(typeof v!=='string'||!v.trim()))return null;const n=Number(v),rounded=Math.round(n*100);return Number.isFinite(n)&&n>=0&&Number.isSafeInteger(rounded)?rounded:null;};
 const sum=(rows:Row[],key:string)=>{const a=rows.map(r=>cents(r[key]));const total=a.reduce<number>((n,v)=>n+(v??0),0);return a.some(v=>v===null)||!Number.isSafeInteger(total)?null:total};
 const inPeriod=(v:unknown)=>typeof v==='string'&&v>=start&&v<=end;
 const selected=transactions.filter(t=>inPeriod(t.data_competencia)&&t.tipo==='despesa'&&t.status!=='cancelado'&&t.destino_custo_venda==='venda'&&!t.aquisicao_animal&&t.origem!=='saida');
 const linked=new Set(movements.filter(m=>m.tipo==='entrada'&&m.transacao_id).map(m=>m.transacao_id));
 const purchases=selected.filter(t=>linked.has(t.id));
 const splits=selected.map(t=>({t,split:splitCropExpense(cents(t.valor)??NaN,forageCosts.filter(c=>c.transacao_id===t.id).map(c=>cents(c.valor_atribuido)??NaN),linked.has(t.id))}));
 const invalid=splits.some(x=>x.split===null);
 const cropTotal=invalid?null:splits.reduce((n,x)=>n+x.split!.crop,0);
 const sharedTotal=invalid?null:splits.filter(x=>!x.t.lote_id&&!x.t.animal_id).reduce((n,x)=>n+x.split!.remaining,0);
 const weights=lots.filter(l=>l.sistema==='corte').map(l=>({id:String(l.id),weight:animals.filter(a=>a.lote_id===l.id&&a.sistema==='corte'&&a.status==='ativo').length})).filter(w=>w.weight>0);
 const ids=animals.filter(a=>a.sistema==='corte').map(a=>String(a.id));
 const events=history.map(h=>({animalId:String(h.animal_id),lotId:h.lote_novo==null?null:String(h.lote_novo),status:h.status_novo==null?null:String(h.status_novo),at:String(h.registrado_em),initial:h.origem==='marco_inicial'}));
 // Deleted or otherwise unclassified animals prevent a certified historical allocation.
 const known=new Set(animals.map(a=>String(a.id)));
 const historical=events.some(e=>!known.has(e.animalId))?null:auditedDailyWeights(events,ids,start,end);
 const historicalValid=historical!==null&&historical.length>0&&historical.every(w=>lots.some(l=>l.id===w.id&&l.sistema==='corte'));
 const allocation=sharedTotal===null?null:allocateShared(sharedTotal,historicalValid?historical!:weights);
 const historyCount=history.filter(h=>h.origem==='alteracao').length;
 const forage=silage.filter(s=>inPeriod(s.data_movimento)&&s.tipo==='fornecimento');
 const kg=forage.reduce((n,s)=>n+Number(s.quantidade_kg),0);
 const supply=dailySiloSupply(silage.map(m=>({tipo:m.tipo,lote_id:m.lote_id,data_movimento:m.data_movimento,quantidade_kg:m.quantidade_kg})));
 const sources=[...new Set(silage.map(m=>m.silo_id))].map(id=>{
 const rows=silage.filter(m=>m.silo_id===id&&String(m.data_movimento)<=end).sort((a,b)=>String(a.data_movimento).localeCompare(String(b.data_movimento))||String(a.criado_em).localeCompare(String(b.criado_em)));
 if(rows.some((m,i)=>i>0&&m.data_movimento===rows[i-1].data_movimento&&m.criado_em===rows[i-1].criado_em))return null;
 return forageMovementCosts(rows.map(m=>{const h=harvests.find(h=>h.id===m.colheita_id);const unit=h?harvestUnitCost(harvests.filter(x=>x.safra_id===h.safra_id).map(x=>({kg:Number(x.quantidade_kg)})),forageCosts.filter(x=>x.safra_id===h.safra_id).map(x=>x.valor_atribuido==null?NaN:Number(x.valor_atribuido))):null;return {id:String(m.id),tipo:String(m.tipo),kg:Number(m.quantidade_kg),unitCost:unit,lot:String(m.lote_id??''),day:String(m.data_movimento),destination:m.destino_custo_venda};}));
 });
 const valued=supply?consolidateForageCosts(supply.filter(x=>inPeriod(x.day)),sources.map(source=>source===null?null:source.filter((x):x is typeof x & {cost:number}=>x.cost!==null))):null;
 const forageValue=valued?.length&&valued.every(x=>x.cost!==null)?valued.reduce((n,x)=>n+x.cost!,0):null;
 const used=consumption.filter(c=>inPeriod(c.data_consumo));
 const beefLots=new Set(lots.filter(l=>l.sistema==='corte').map(l=>String(l.id)));
 const dairyLots=new Set(lots.filter(l=>l.sistema==='leite').map(l=>String(l.id)));
 const activity=(id:unknown)=>beefLots.has(String(id))?'corte':dairyLots.has(String(id))?'leite':'indefinido';
 const feedRows=lots.map(l=>{
 const supplements=used.filter(c=>c.lote_id===l.id);
 const supplied=forage.filter(c=>c.lote_id===l.id);
 const costs=valued?.filter(v=>v.lot===String(l.id));
 const sc=supplements.length?sum(supplements,'custo_total'):null;
 const fc=supplied.length&&costs?.length&&costs.every(v=>v.cost!==null)?costs.reduce((n,v)=>n+v.cost!,0):null;
 return {id:String(l.id),name:String(l.nome),activity:activity(l.id),sc,fc};
 }).filter(l=>l.sc!==null||l.fc!==null||used.some(c=>String(c.lote_id)===l.id)||forage.some(c=>String(c.lote_id)===l.id));
 const unknownFeed=used.filter(c=>activity(c.lote_id)==='indefinido').length+forage.filter(c=>activity(c.lote_id)==='indefinido').length;
 const selectedCosts=splits.filter(x=>x.split===null||x.split.remaining>0).map(x=>({id:String(x.t.id),day:String(x.t.data_competencia),cents:x.split?.remaining??null,lotId:x.t.lote_id==null?null:String(x.t.lote_id),animalId:x.t.animal_id==null?null:String(x.t.animal_id),basis:'period' as const}));
 const selectedIndividual=historicalValid&&!invalid?allocateHistoricalCosts(events,ids,selectedCosts,start,end):null;
 const headCount=(v:unknown)=>typeof v==='number'||typeof v==='string'&&v.trim()?Number(v):null;
 const forageHeads=(lot:string,day:string)=>{const matches=silageHeads.filter(h=>h.lote_id===lot&&h.data_trato===day);return matches.length===1?headCount(matches[0].cabecas):null;};
 const supplementCosts=used.filter(c=>activity(c.lote_id)==='corte').map(c=>({id:'supp:'+String(c.id),day:String(c.data_consumo),cents:cents(c.custo_total),lotId:String(c.lote_id),animalId:null,basis:'day' as const,expectedHeads:headCount(c.cabecas)}));
 const forageCostsIndividual=(valued??[]).filter(c=>activity(c.lot)==='corte').map(c=>({id:'silage:'+JSON.stringify([c.lot,c.day]),day:c.day,cents:c.cost===null?null:cents(c.cost),lotId:c.lot,animalId:null,basis:'day' as const,expectedHeads:forageHeads(c.lot,c.day)}));
 const forageRecorded=forage.some(c=>activity(c.lote_id)==='corte');
 const feedIndividual=historicalValid&&unknownFeed===0&&(!forageRecorded||valued!==null)?allocateHistoricalCosts(events,ids,[...supplementCosts,...forageCostsIndividual],start,end):null;
 const individualIds=[...new Set([...(selectedIndividual?.rows??[]).map(a=>a.animalId),...(feedIndividual?.rows??[]).map(a=>a.animalId)])];
 const categoryCosts=new Map<CostField,typeof selectedCosts>();
 let ambiguous=false;
 for(const x of splits){if(x.split===null){ambiguous=true;continue;}if(x.split.remaining===0)continue;const k=referenceCostCategory(x.t);if(k===null){ambiguous=true;continue;}const row=selectedCosts.find(c=>c.id===String(x.t.id));if(row){const group=categoryCosts.get(k)??[];group.push(row);categoryCosts.set(k,group);}}
 const amountsByAnimal=new Map<string,ClosingReference['amounts']>();
 const allocateCategory=(k:CostField,costs:Parameters<typeof allocateHistoricalCosts>[2])=>{
  if(!historicalValid||!costs.length)return;
  const result=allocateHistoricalCosts(events,ids,costs,start,end);
  if(!result){ambiguous=true;return;}
  for(const row of result.rows){const amounts=amountsByAnimal.get(row.animalId)??{};amounts[k]=row.cents;amountsByAnimal.set(row.animalId,amounts);}
 };
 for(const k of costFields){if(k==='suplemento'||k==='silagem')continue;allocateCategory(k,categoryCosts.get(k)??[]);}
 const recoverySupplement=supplementCosts.filter(c=>feedRecoveryDecision([used.find(r=>'supp:'+String(r.id)===c.id)?.destino_custo_venda])==='include');
 const recovery=recoverableForageCosts(forage.filter(m=>activity(m.lote_id)==='corte').map(m=>({id:String(m.id),lot:String(m.lote_id),day:String(m.data_movimento),kg:Number(m.quantidade_kg),destination:m.destino_custo_venda})),sources);
 const recoverySilage=(recovery?.rows??[]).map(c=>({id:'silage-recoverable:'+JSON.stringify([c.lot,c.day]),day:c.day,cents:c.cost===null?null:cents(c.cost),lotId:c.lot,animalId:null,basis:'day' as const,expectedHeads:forageHeads(c.lot,c.day)}));
 const pendingFeed=used.some(c=>activity(c.lote_id)==='corte'&&feedRecoveryDecision([c.destino_custo_venda])==='review')||recovery===null||recovery.pending>0;
 if(unknownFeed===0)allocateCategory('suplemento',recoverySupplement);
 if(unknownFeed===0&&recovery!==null&&recovery.pending===0)allocateCategory('silagem',recoverySilage);
 const pendingClassification=transactions.some(t=>inPeriod(t.data_competencia)&&t.tipo==='despesa'&&t.status!=='cancelado'&&!t.aquisicao_animal&&t.origem!=='saida'&&!['venda','outra_receita','investimento','fora_venda'].includes(String(t.destino_custo_venda)));
 const references:ClosingReference[]=[...amountsByAnimal].map(([animalId,amounts])=>({animalId,amounts,start,end,historicalFrom:events.filter(e=>e.animalId===animalId).map(e=>e.at).sort((a,b)=>Date.parse(a)-Date.parse(b))[0]??null,review:!historicalValid||invalid||ambiguous||unknownFeed>0||pendingFeed||pendingClassification||(forageRecorded&&valued===null)}));
 return <><Card title="Conciliação e rateio — prévia"><p className="section-note">Prévia exclusiva da recria por competência, independentemente dos filtros de atividade, caixa e destino do indicador acima. Considera despesas marcadas para venda. Compras vinculadas ao estoque são separadas do consumo de suplementos; a silagem valorada é apresentada separadamente. Saídas avulsas e compras sem vínculo ainda exigem conciliação. Não representa custo alimentar completo.</p><div className="stat-grid"><Stat label="Compras vinculadas selecionadas" value={money(sum(purchases,'valor')===null?null:sum(purchases,'valor')!/100)}/><Stat label="Consumo registrado de suplementos (todas as atividades)" value={money(sum(used,'custo_total')===null?null:sum(used,'custo_total')!/100)}/><Stat label="Despesas vinculadas à safra (separadas)" value={money(cropTotal===null?null:cropTotal/100)}/><Stat label="Despesas compartilhadas sem vínculo de estoque ou safra" value={money(sharedTotal===null?null:sharedTotal/100)}/></div><p>Histórico de lotes: {historyCount} alterações registradas desde a ativação. Silagem fornecida no período (todas as atividades): {Number.isFinite(kg)?kg.toLocaleString('pt-BR')+' kg':'indisponível'}. Custo gerencial do fornecimento: {money(forageValue)}. Valores atribuídos à safra podem estar incompletos; não somar novamente às despesas financeiras.</p><p className="section-note">{historicalValid?'Prévia por animal-dia registrado à meia-noite, horário de Belém.':'Histórico insuficiente: simulação por cabeças ativas hoje.'} Somente a parcela atribuída à safra é separada; o restante sem vínculo individual ou de lote permanece no rateio. Despesas sem vínculo podem incluir compras ainda não conciliadas. O rateio é exibido como referência para conferência; não é gravado como despesa.</p>{allocation?.map(a=><div className="data-row" key={a.id}><span>{String(lots.find(l=>l.id===a.id)?.nome??a.id)}</span><b>{money(a.cents/100)}</b></div>)}{invalid&&<p role="alert">Atribuição inválida ou vínculo simultâneo com estoque e safra. Rateio bloqueado.</p>}{!allocation&&<p>Rateio indisponível.</p>}<h3>Alimentação registrada por lote</h3><p className="section-note">Classificação pela atividade atual do lote. Valores ausentes não significam custo zero. Não somar novamente às compras financeiras.</p>{feedRows.map(l=><div className="data-row" key={l.id}><span>{l.name} · {l.activity}<small>Suplementos: {money(l.sc===null?null:l.sc/100)} · Silagem: {money(l.fc)}</small></span><b>{money(l.sc===null||l.fc===null?null:l.sc/100+l.fc)}</b></div>)}{pendingFeed&&<p role="alert">Há alimentação com destino a revisar ou custo recuperável desconhecido. Preenchimento automático do fechamento bloqueado.</p>}{unknownFeed>0&&<p role="alert">{unknownFeed} registros sem atividade reconhecida; revisar antes do fechamento.</p>}{used.length===0&&<p>Sem registros de consumo no período; isso não comprova custo zero.</p>}<h3>Rateio individual por histórico</h3><p className="section-note">Somente parcelas registradas e valoradas: despesas selecionadas não vinculadas a estoque ou safra, rateadas por animal-dia no período; consumo de suplemento e silagem, rateado no dia do fornecimento. Custos individuais são atribuídos diretamente ao animal com presença comprovada. A alimentação total é exibida separadamente. As referências do fechamento incluem apenas consumos marcados para recuperação na venda; fornecimentos com destinos diferentes são valorados separadamente; registros a revisar ou sem custo conhecido exigem conferência. Não somar as colunas como custo definitivo. Histórico insuficiente, quantidade de cabeças alimentadas ausente ou divergente do histórico, ou mudanças de composição do lote dentro do dia de fornecimento bloqueiam o rateio individual; sem simulação pelo rebanho atual.</p>{individualIds.length?<div className="stat-grid"><Stat label="Despesas selecionadas atribuídas" value={money(selectedIndividual?selectedIndividual.totalCents/100:null)}/><Stat label="Alimentação registrada atribuída" value={money(feedIndividual?feedIndividual.totalCents/100:null)}/></div>:<p>Rateio individual indisponível: registros ou cobertura histórica insuficientes.</p>}{individualIds.map(id=>{const a=animals.find(x=>x.id===id),s=selectedIndividual?.rows.find(x=>x.animalId===id),f=feedIndividual?.rows.find(x=>x.animalId===id);return <div className="data-row" key={id}><span>{String(a?.identificacao??id)}<small>{s?.animalDays??f?.animalDays} animal-dia no período</small></span><span>Despesas: {money(s?s.cents/100:null)} · {money(s?.perDayCents==null?null:s.perDayCents/100)}/dia<small>Alimentação registrada: {money(f?f.cents/100:null)} · {money(f?.perDayCents==null?null:f.perDayCents/100)}/dia</small></span></div>;})}</Card>{closingRows!==null?<RecriaClosing exits={exits} animals={animals} lots={lots} rows={closingRows} status={closingStatus} references={references} canConfirm={canConfirm}/>:<Card><p>Fechamento conferido indisponível.</p></Card>}</>;
}
