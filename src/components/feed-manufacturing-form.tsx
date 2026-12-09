'use client';
import Link from 'next/link';
import {useState,useActionState} from 'react';
import {confirmProduction,type ProductionState} from '@/app/painel/nutricao/fabricacao/actions';
import {manufacturingEstimate,productionInput} from '@/lib/feed-manufacturing';
import type {RecipeIngredient} from '@/lib/feed-recipe';
import type {NutritionStock} from '@/lib/nutrition-stock';
import {money,number} from '@/lib/format-planning';
export function FeedManufacturingForm({id,version,weight,items,stocks,destinations,today}:{id:string;version:string;weight:number;items:RecipeIngredient[];stocks:NutritionStock[];destinations:NutritionStock[];today:string}){
 const [state,action,pending]=useActionState(confirmProduction,{status:'idle',message:''} as ProductionState);
 const [planned,setPlanned]=useState(String(weight)),[produced,setProduced]=useState(''),[destination,setDestination]=useState(''),[notes,setNotes]=useState(''),[confirmed,setConfirmed]=useState(false);
 const estimate=manufacturingEstimate(items,weight,stocks,Number(planned),Number(produced),destination);
 const valid=!!productionInput({id,version,destination,planned,produced,day:today,notes,confirmed:confirmed?'sim':''},today)&&!!estimate?.valid&&destinations.some(s=>s.id===destination);
 const frozen=pending||state.status==='success'||state.status==='unknown';
 // Keep controlled values and the original UUID during an ambiguous reply.
 return <form action={action} className="entry-form">
 <input type="hidden" name="id" value={id}/><input type="hidden" name="versao_id" value={version}/><input type="hidden" name="data" value={today}/>
 <input type="hidden" name="estoque_saida_id" value={destination}/>
 <p className="section-note">Identificador da produção: {id}. Data: {today}. Registre somente uma fabricação já realizada hoje.</p>
 <label>Produto final no estoque<select value={destination} disabled={frozen} onChange={e=>{setDestination(e.target.value);setConfirmed(false)}}><option value="">Selecione o estoque da ração produzida</option>{destinations.map(s=><option key={s.id} value={s.id}>{s.name} · {number(s.balanceKg,3)} kg</option>)}</select></label>
 <p className="section-note">Confirme que o estoque de destino contém a mesma ração. O banco bloqueia destinos já vinculados a outra receita; não use um cadastro de matéria-prima.</p>
 <label>Peso dos ingredientes utilizados (kg)<input name="planejado" type="number" min="0.001" max="100000" step="0.001" value={planned} readOnly={frozen} onChange={e=>{setPlanned(e.target.value);setConfirmed(false)}} required/></label>
 <label>Peso efetivamente produzido (kg)<input name="produzido" type="number" min="0.001" max={Number(planned)||100000} step="0.001" value={produced} readOnly={frozen} onChange={e=>{setProduced(e.target.value);setConfirmed(false)}} required/></label>
 {estimate&&<><h3>Ingredientes a baixar</h3>{estimate.lines.map(i=><div className="data-row" key={i.id}><div><strong>{i.name}</strong><small>{number(i.required,6)} kg · saldo {i.available===null?'desconhecido':number(i.available,3)+' kg'}{!i.exact?' · quantidade não representável em gramas':i.missing!==null&&i.missing>1e-9?' · saldo insuficiente':''}</small></div><b>{i.cost===null?'—':money(i.cost)}</b></div>)}<div className="stat-grid"><div className="stat"><span>Perda de fabricação</span><strong>{number(estimate.loss,3)} kg ({number(estimate.lossPct,2)}%)</strong></div><div className="stat"><span>Custo estimado dos insumos</span><strong>{estimate.total===null?'—':money(estimate.total)}</strong></div><div className="stat"><span>Custo estimado por kg produzido</span><strong>{estimate.costKg===null?'—':money(estimate.costKg)}</strong></div></div></>}
 <label>Observações / justificativa de perda<textarea name="observacoes" maxLength={500} value={notes} readOnly={frozen} onChange={e=>{setNotes(e.target.value);setConfirmed(false)}}/></label>
 <label><input type="checkbox" checked={confirmed} disabled={frozen} onChange={e=>setConfirmed(e.target.checked)}/> Conferi a receita, os pesos efetivamente utilizados e produzidos, e o estoque de destino.</label><input type="hidden" name="confirmacao" value={confirmed?'sim':''}/>
 <p className="section-note">Ao confirmar, o banco recalcula o custo médio atual e registra todas as baixas e a entrada de ração em uma única transação. O custo exibido é estimado, sem energia, mão de obra ou depreciação. Não gera outra despesa.</p>
 {state.message&&<p role={state.status==='success'?'status':'alert'}>{state.message}</p>}
 {state.status==='success'?<Link className="text-link" href="/painel/nutricao/fabricacao">Consultar histórico / iniciar outra produção</Link>:<button type="submit" disabled={pending||(!valid&&state.status!=='unknown')}>{pending?'Confirmando…':state.status==='unknown'?'Repetir a mesma operação':'Confirmar fabricação e movimentar estoque'}</button>}
 {state.status==='unknown'&&<Link className="text-link" href="/painel/nutricao/fabricacao">Consultar histórico antes de iniciar outra produção</Link>}
 </form>
}
