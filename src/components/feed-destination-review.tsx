import {Card} from '@/components/app-shell';
import {date,number} from '@/lib/farm';
import {feedDestinations,feedDestination,feedLabels} from '@/lib/feed-destination';
import {reviseFeedDestination} from '@/app/painel/custo-animal/revisao-actions';
type Row=Record<string,unknown>;
export function FeedDestinationReview({consumption,silage,lots,start,end,canConfirm,status}:{consumption:Row[];silage:Row[];lots:Row[];start:string;end:string;canConfirm:boolean;status?:string}){
 const rows=[...consumption.map(r=>({row:r,kind:'consumo',day:String(r.data_consumo)})),...silage.filter(r=>r.tipo==='fornecimento').map(r=>({row:r,kind:'movimento',day:String(r.data_movimento)}))].filter(x=>x.day>=start&&x.day<=end).sort((a,b)=>b.day.localeCompare(a.day));
 return <div id="revisao-alimentacao"><Card title="Revisar destino dos custos alimentares">
 <p className="section-note">Período selecionado acima. A revisão altera somente a parcela considerada na recuperação pela venda do gado. Não altera quantidade, estoque, valor original, lançamentos financeiros ou fechamentos já conferidos. Revise novamente o fechamento se necessário.</p>
 {status==='salvo'&&<p role="status">Classificação revisada; histórico preservado.</p>}{status==='erro'&&<p role="alert">Não foi possível revisar. Confira a permissão, o destino, a justificativa e recarregue os dados.</p>}
 <p>{rows.length} fornecimentos no período · {rows.filter(x=>x.row.destino_custo_venda==='revisar').length} a revisar.</p>
 {rows.map(({row:r,kind,day})=>{const current=feedDestination(r.destino_custo_venda),history=(r.destino_historico??[]) as Row[];return <details className="app-card" key={kind+':'+String(r.id)}><summary>{date(day)} · {kind==='consumo'?'Suplemento':'Silagem'} · {String(lots.find(l=>l.id===r.lote_id)?.nome??'Lote não identificado')} · {number(Number(r.quantidade_kg),2)} kg · {feedLabels[current]}</summary><p>Original: {feedLabels[feedDestination(r.destino_original)]} · versão {String(r.destino_versao??'indisponível')}</p>
 {history.map(h=><p key={String(h.id)}>v{String(h.versao)} · {String(h.criado_em).slice(0,10)} · {feedLabels[feedDestination(h.destino_anterior)]} → {feedLabels[feedDestination(h.destino_novo)]} · {String(h.justificativa)}</p>)}
 {r.destino_versao==null?<p role="alert">Histórico inconsistente. Revisão e preenchimento automático bloqueados.</p>:canConfirm?<form action={reviseFeedDestination} className="entry-form"><input type="hidden" name="inicio" value={start}/><input type="hidden" name="fim" value={end}/><input type="hidden" name="tipo" value={kind}/><input type="hidden" name="origem_id" value={String(r.id)}/><input type="hidden" name="versao" value={String(r.destino_versao)}/><label>Novo destino<select name="destino" required defaultValue=""><option value="" disabled>Selecione</option>{feedDestinations.filter(d=>d!==current).map(d=><option key={d} value={d}>{feedLabels[d]}</option>)}</select></label><label>Motivo da revisão<textarea name="justificativa" required minLength={10} maxLength={1000}/></label><label><input type="checkbox" name="confirmacao" value="sim" required/>Confirmo apenas a mudança de classificação gerencial.</label><button>Registrar revisão</button></form>:<p>Somente o proprietário pode revisar.</p>}
 </details>})}
 {!rows.length&&<p>Nenhum fornecimento no período. Selecione outra data para localizar registros antigos.</p>}
 </Card></div>;
}
