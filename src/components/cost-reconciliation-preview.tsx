import {dailySiloSupply,forageLotCosts,consolidateForageCosts,harvestUnitCost} from '@/lib/silo-capacity';
import {Card,Stat} from '@/components/app-shell';
import {money} from '@/lib/farm';
import {allocateShared,auditedDailyWeights} from '@/lib/recria-reconciliation';
type Row=Record<string,unknown>;
export function CostReconciliationPreview({lots,animals,transactions,movements,consumption,history,silage,harvests,forageCosts,start,end}:{lots:Row[];animals:Row[];transactions:Row[];movements:Row[];consumption:Row[];history:Row[];silage:Row[];harvests:Row[];forageCosts:Row[];start:string;end:string}){
 const cents=(v:unknown)=>v==null||v===''||!Number.isFinite(Number(v))||Number(v)<0?null:Math.round(Number(v)*100);
 const sum=(rows:Row[],key:string)=>{const a=rows.map(r=>cents(r[key]));return a.some(v=>v===null)?null:a.reduce<number>((n,v)=>n+v!,0)};
 const inPeriod=(v:unknown)=>typeof v==='string'&&v>=start&&v<=end;
 const selected=transactions.filter(t=>inPeriod(t.data_competencia)&&t.tipo==='despesa'&&t.status!=='cancelado'&&t.destino_custo_venda==='venda'&&!t.aquisicao_animal&&t.origem!=='saida');
 const linked=new Set(movements.filter(m=>m.tipo==='entrada'&&m.transacao_id).map(m=>m.transacao_id));
 const purchases=selected.filter(t=>linked.has(t.id));
 const cropLinked=new Set(forageCosts.map(c=>c.transacao_id).filter(Boolean));
 const cropExpenses=selected.filter(t=>cropLinked.has(t.id)&&!linked.has(t.id));
 const shared=selected.filter(t=>!t.lote_id&&!t.animal_id&&!linked.has(t.id)&&!cropLinked.has(t.id));
 const sharedTotal=sum(shared,'valor');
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
 return forageLotCosts(rows.map(m=>{const h=harvests.find(h=>h.id===m.colheita_id);const unit=h?harvestUnitCost(harvests.filter(x=>x.safra_id===h.safra_id).map(x=>({kg:Number(x.quantidade_kg)})),forageCosts.filter(x=>x.safra_id===h.safra_id).map(x=>x.valor_atribuido==null?NaN:Number(x.valor_atribuido))):null;return {tipo:String(m.tipo),kg:Number(m.quantidade_kg),unitCost:unit,lot:String(m.lote_id??''),day:String(m.data_movimento)};}));
 });
 const valued=supply?consolidateForageCosts(supply.filter(x=>inPeriod(x.day)),sources):null;
 const forageValue=valued?.length&&valued.every(x=>x.cost!==null)?valued.reduce((n,x)=>n+x.cost!,0):null;
 const used=consumption.filter(c=>inPeriod(c.data_consumo));
 return <Card title="Conciliação e rateio — prévia"><p className="section-note">Período selecionado. Compras vinculadas ao estoque são separadas do consumo registrado de suplementos. Não inclui silagem, saídas avulsas ou compras sem vínculo; não representa custo alimentar completo.</p><div className="stat-grid"><Stat label="Compras vinculadas selecionadas" value={money(sum(purchases,'valor')===null?null:sum(purchases,'valor')!/100)}/><Stat label="Consumo registrado de suplementos" value={money(sum(used,'custo_total')===null?null:sum(used,'custo_total')!/100)}/><Stat label="Despesas vinculadas à safra (separadas)" value={money(sum(cropExpenses,'valor')===null?null:sum(cropExpenses,'valor')!/100)}/><Stat label="Despesas compartilhadas sem vínculo de estoque ou safra" value={money(sharedTotal===null?null:sharedTotal/100)}/></div><p>Histórico de lotes: {historyCount} alterações registradas desde a ativação. Silagem fornecida no período: {Number.isFinite(kg)?kg.toLocaleString('pt-BR')+' kg':'indisponível'}. Custo gerencial do fornecimento: {money(forageValue)}. Valores atribuídos à safra podem estar incompletos; não somar novamente às despesas financeiras.</p><p className="section-note">{historicalValid?'Prévia por animal-dia registrado à meia-noite, horário de Belém.':'Histórico insuficiente: simulação por cabeças ativas hoje.'} Despesas vinculadas à safra são integralmente separadas nesta prévia, inclusive quando a atribuição à safra é parcial. Despesas sem vínculo podem incluir compras ainda não conciliadas. Nenhum rateio é gravado ou utilizado no fechamento.</p>{allocation?.map(a=><div className="data-row" key={a.id}><span>{String(lots.find(l=>l.id===a.id)?.nome??a.id)}</span><b>{money(a.cents/100)}</b></div>)}{!allocation&&<p>Rateio indisponível.</p>}{used.length===0&&<p>Sem registros de consumo no período; isso não comprova custo zero.</p>}</Card>;
}
