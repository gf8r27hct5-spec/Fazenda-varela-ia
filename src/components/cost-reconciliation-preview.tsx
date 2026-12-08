import {Card,Stat} from '@/components/app-shell';
import {money} from '@/lib/farm';
import {allocateShared,auditedDailyWeights} from '@/lib/recria-reconciliation';
type Row=Record<string,unknown>;
export function CostReconciliationPreview({lots,animals,transactions,movements,consumption,history,silage,start,end}:{lots:Row[];animals:Row[];transactions:Row[];movements:Row[];consumption:Row[];history:Row[];silage:Row[];start:string;end:string}){
 const cents=(v:unknown)=>v==null||v===''||!Number.isFinite(Number(v))||Number(v)<0?null:Math.round(Number(v)*100);
 const sum=(rows:Row[],key:string)=>{const a=rows.map(r=>cents(r[key]));return a.some(v=>v===null)?null:a.reduce<number>((n,v)=>n+v!,0)};
 const inPeriod=(v:unknown)=>typeof v==='string'&&v>=start&&v<=end;
 const selected=transactions.filter(t=>inPeriod(t.data_competencia)&&t.tipo==='despesa'&&t.status!=='cancelado'&&t.destino_custo_venda==='venda'&&!t.aquisicao_animal&&t.origem!=='saida');
 const linked=new Set(movements.filter(m=>m.tipo==='entrada'&&m.transacao_id).map(m=>m.transacao_id));
 const purchases=selected.filter(t=>linked.has(t.id));
 const shared=selected.filter(t=>!t.lote_id&&!t.animal_id&&!linked.has(t.id));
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
 const used=consumption.filter(c=>inPeriod(c.data_consumo));
 return <Card title="Conciliação e rateio — prévia"><p className="section-note">Período selecionado. Compras vinculadas ao estoque são separadas do consumo registrado de suplementos. Não inclui silagem, saídas avulsas ou compras sem vínculo; não representa custo alimentar completo.</p><div className="stat-grid"><Stat label="Compras vinculadas selecionadas" value={money(sum(purchases,'valor')===null?null:sum(purchases,'valor')!/100)}/><Stat label="Consumo registrado de suplementos" value={money(sum(used,'custo_total')===null?null:sum(used,'custo_total')!/100)}/><Stat label="Despesas compartilhadas selecionadas sem vínculo de estoque" value={money(sharedTotal===null?null:sharedTotal/100)}/></div><p>Histórico de lotes: {historyCount} alterações registradas desde a ativação. Silagem fornecida no período: {Number.isFinite(kg)?kg.toLocaleString('pt-BR')+' kg':'indisponível'}. Custo da silagem ainda não conciliado.</p><p className="section-note">{historicalValid?'Prévia por animal-dia registrado à meia-noite, horário de Belém.':'Histórico insuficiente: simulação por cabeças ativas hoje.'} Despesas sem vínculo podem incluir compras ainda não conciliadas. Nenhum rateio é gravado ou utilizado no fechamento.</p>{allocation?.map(a=><div className="data-row" key={a.id}><span>{String(lots.find(l=>l.id===a.id)?.nome??a.id)}</span><b>{money(a.cents/100)}</b></div>)}{!allocation&&<p>Rateio indisponível.</p>}{used.length===0&&<p>Sem registros de consumo no período; isso não comprova custo zero.</p>}</Card>;
}
