import {Card,Stat} from '@/components/app-shell';
import {money} from '@/lib/farm';
type Row=Record<string,unknown>;
export function LotMarginPreview({lots,animals,exits,transactions}:{lots:Row[];animals:Row[];exits:Row[];transactions:Row[]}){
 const amount=(v:unknown)=>{if(typeof v!=='number'&&(typeof v!=='string'||!v.trim()))return null;const n=Number(v),cents=Math.round(n*100);return Number.isFinite(n)&&n>=0&&Number.isSafeInteger(cents)?cents:null;};
 const sum=(vs:unknown[])=>{const values=vs.map(amount);if(values.some(v=>v===null))return null;const total=values.reduce<number>((n,v)=>n+(v??0),0);return Number.isSafeInteger(total)?total/100:null;};
 const shared=transactions.filter(t=>t.tipo==='despesa'&&t.status!=='cancelado'&&!t.lote_id&&!t.animal_id&&!t.aquisicao_animal&&t.origem!=='saida'&&['venda','revisar'].includes(String(t.destino_custo_venda)));
 return <Card title="Prévia de fechamento por lote"><p className="section-note">Consulta automática dos registros históricos, sem rateio ou fechamento definitivo. Compras vinculadas e despesas de saída não são somadas novamente aos custos operacionais. Compras de estoque ainda precisam ser conciliadas com consumo.</p><p>Despesas compartilhadas selecionadas ou a revisar: {money(sum(shared.map(t=>t.valor)))}.</p>{lots.map(l=>{
 const members=animals.filter(a=>a.lote_id===l.id&&a.sistema==='corte'),sold=exits.filter(e=>e.lote_id===l.id&&['venda','abate','morte'].includes(String(e.tipo))),ids=new Set(sold.map(e=>e.animal_id));
 if(!sold.length)return null;
 const individual=transactions.filter(t=>!t.lote_id&&ids.has(t.animal_id)&&t.tipo==='despesa'&&t.status!=='cancelado'&&!t.aquisicao_animal&&t.origem!=='saida'&&t.destino_custo_venda==='venda');
 const individualReview=transactions.filter(t=>!t.lote_id&&ids.has(t.animal_id)&&t.tipo==='despesa'&&t.status!=='cancelado'&&!t.aquisicao_animal&&t.origem!=='saida'&&!['venda','outra_receita','investimento','fora_venda'].includes(String(t.destino_custo_venda)));
 const tx=transactions.filter(t=>t.lote_id===l.id&&t.tipo==='despesa'&&t.status!=='cancelado'&&!t.aquisicao_animal&&t.origem!=='saida');
 const selected=tx.filter(t=>t.destino_custo_venda==='venda'),review=tx.filter(t=>!['venda','outra_receita','investimento','fora_venda'].includes(String(t.destino_custo_venda)));
 const purchase=sum(sold.map(e=>animals.find(a=>a.id===e.animal_id)?.valor_compra)),revenue=sum(sold.map(e=>e.valor_venda)),direct=sum(sold.flatMap(e=>[e.frete,e.outras_despesas]));
 const closed=ids.size===sold.length&&members.length===sold.length&&members.every(a=>ids.has(a.id)&&['vendido','abatido','morto'].includes(String(a.status)));
 return <details key={String(l.id)} className="app-card"><summary><strong>{String(l.nome)}</strong> · {sold.length} saídas registradas</summary><div className="stat-grid"><Stat label="Receita das saídas" value={money(revenue)}/><Stat label="Aquisição cadastrada" value={money(purchase)}/><Stat label="Despesas diretas de saída" value={money(direct)}/><Stat label="Despesas selecionadas (histórico)" value={money(sum(selected.map(t=>t.valor)))}/><Stat label="Despesas individuais sem lote (selecionadas)" value={money(sum(individual.map(t=>t.valor)))}/><Stat label="Despesas a revisar" value={money(sum([...review,...individualReview].map(t=>t.valor)))}/></div><p className="section-note">{closed?'Todos os membros atuais possuem saída registrada.':'Lote aberto ou composição histórica divergente.'} Resultado definitivo bloqueado até conciliar período, composição histórica, estoque e custos compartilhados.</p></details>;
 })}{!exits.length&&<p>Nenhuma saída registrada.</p>}</Card>;
}
