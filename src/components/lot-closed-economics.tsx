import Link from 'next/link';
import {Card,Stat} from '@/components/app-shell';
import {money,number} from '@/lib/farm';
import {costFields,costLabels} from '@/lib/recria-closing';
import type {closedLotEconomics} from '@/lib/lot-closed-economics';
type Result=ReturnType<typeof closedLotEconomics>;
export function LotClosedEconomics({name,result,start,end}:{name:string;result:Result;start:string;end:string}){
 const inclusiveEnd=new Date(Date.parse(end+'T00:00:00Z')-86400000).toISOString().slice(0,10);
 const url='/painel/custo-animal?periodo=personalizado&atividade=corte&destino=venda&inicio='+encodeURIComponent(start)+'&fim='+encodeURIComponent(inclusiveEnd)+'#fechamento';
 const m=(c:number|null|undefined)=>money(c==null?null:c/100);
 return <Card title={'Saídas conferidas — '+name}>
 <p className="section-note">Ciclos completos dos animais com venda, abate ou morte no intervalo selecionado, por data de saída. Não são necessariamente os mesmos animais das pesagens acima. Custos podem ter sido incorridos antes do intervalo; não somar ao indicador nutricional.</p>
 {!result?<p role="alert">Conferência de fechamentos indisponível.</p>:<><div className="stat-grid"><Stat label="Saídas no período" value={result.exits}/><Stat label="Conferidas e consistentes" value={result.confirmed}/><Stat label="Sem fechamento" value={result.missing}/><Stat label="Com divergência cadastral" value={result.stale}/></div>
 {result.subset&&<><h3>{result.complete?'Resultado conferido de todas as saídas':'Subtotal das saídas conferidas, não resultado do lote'}</h3><div className="stat-grid"><Stat label="Receita" value={m(result.subset.revenue)}/><Stat label="Aquisição" value={m(result.subset.purchase)}/><Stat label="Operacional" value={m(result.subset.operating)}/><Stat label="Despesas de saída" value={m(result.subset.sale)}/><Stat label="Custo total" value={m(result.subset.total)}/><Stat label="Resultado conferido" value={m(result.subset.profit)}/><Stat label="Margem sobre receita" value={result.subset.margin===null?'—':number(result.subset.margin,2)+'%'}/><Stat label="ROI" value={result.subset.roi===null?'—':number(result.subset.roi,2)+'%'}/><Stat label="Resultado por saída conferida" value={m(result.subset.perHead)}/><Stat label="Operacional por kg ganho no ciclo" value={money(result.subset.operatingPerKg)}/><Stat label="Operacional por animal-dia no ciclo" value={money(result.subset.operatingPerHeadDay)}/></div>{costFields.map((k,i)=><div className="data-row" key={k}><span>{costLabels[i]}</span><b>{m(result.subset!.categories[k])}</b></div>)}</>}
 {!result.exits?<p>Nenhuma saída elegível no intervalo. Não representa lucro zero.</p>:!result.complete?<p role="status">Resultado de todas as saídas indisponível até conferir pendências ou revisar divergências de aquisição, peso, receita, status e despesas da saída.</p>:null}</>}
 <p className="section-note">Somente custos selecionados para recuperação na venda, conforme última revisão conferida. Não acrescenta compras de estoque nem rateios gerenciais aos valores fechados.</p><Link className="module-action secondary" href={url}>Conferir custos e fechamentos</Link></Card>
}
