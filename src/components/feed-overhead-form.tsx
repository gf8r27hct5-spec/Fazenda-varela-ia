'use client';
import {useActionState,useState} from 'react';
import Link from 'next/link';
import {saveOverhead,type OverheadState} from '@/app/painel/nutricao/fabricacao/custeio/actions';
import {overheadCategories,overheadInput,overheadEstimate,type OverheadLine,type ExpenseOption} from '@/lib/feed-overhead';
import {money} from '@/lib/format-planning';
const blank=():OverheadLine=>({categoria:'energia',origem:'financeiro',transacao_id:'',valor:'',descricao:''});
export function FeedOverheadForm({id,batch,ingredients,kg,expenses,today}:{id:string;batch:string;ingredients:number;kg:number;expenses:ExpenseOption[];today:string}){
 const [state,action,pending]=useActionState(saveOverhead,{status:'idle',message:''} as OverheadState);
 const [lines,setLines]=useState<OverheadLine[]>([]),[price,setPrice]=useState(''),[ref,setRef]=useState(''),[day,setDay]=useState(''),[confirmed,setConfirmed]=useState(false);
 const input=overheadInput({id,batch,price,reference:ref,day,confirmed:'sim'},lines,today);
 const estimate=input?overheadEstimate(ingredients,kg,input.items,input.price):null;
 const allowed=input?.items.every(i=>i.origem==='estimativa'||expenses.some(e=>e.id===i.transacao_id&&Math.round(e.remaining*100)>=Math.round(i.valor*100)));
 const frozen=pending||state.status==='success'||state.status==='unknown';
 const update=(index:number,patch:Partial<OverheadLine>)=>{setLines(rows=>rows.map((r,i)=>i===index?{...r,...patch}:r));setConfirmed(false)};
 const url='/painel/nutricao/fabricacao/custeio?fabricacao='+encodeURIComponent(batch);
 return <form action={action} className="entry-form"><input type="hidden" name="id" value={id}/><input type="hidden" name="fabricacao_id" value={batch}/><input type="hidden" name="itens" value={JSON.stringify(lines)}/><input type="hidden" name="confirmacao" value={confirmed?'sim':''}/>
 <p className="section-note">Rateie somente custos pertinentes a esta produção. Use estimativas apenas quando o gasto não estiver sendo rateado no financeiro. Não inclua matérias-primas já baixadas. Nenhuma nova despesa será criada.</p>
 <fieldset disabled={frozen}>
 {lines.map((r,i)=><section className="app-card" key={i}><h3>Custo adicional {i+1}</h3><label>Categoria<select value={r.categoria} onChange={e=>update(i,{categoria:e.target.value,...(e.target.value==='depreciacao'?{origem:'estimativa',transacao_id:''}:{})})}>{Object.entries(overheadCategories).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
 <label>Origem<select value={r.origem} onChange={e=>update(i,{origem:e.target.value,transacao_id:'',valor:''})}><option value="financeiro" disabled={r.categoria==='depreciacao'}>Despesa existente</option><option value="estimativa">Estimativa gerencial</option></select></label>
 {r.origem==='financeiro'&&<label>Despesa<select value={r.transacao_id} onChange={e=>update(i,{transacao_id:e.target.value,valor:''})}><option value="">Selecione e confira a pertinência</option>{expenses.map(e=><option key={e.id} value={e.id} disabled={lines.some((x,j)=>j!==i&&x.transacao_id===e.id)}>{e.date} · {e.name} · disponível {money(e.remaining)} de {money(e.value)}</option>)}</select></label>}
 <label>Valor (R$)<input type="number" min="0.01" step="0.01" value={r.valor} onChange={e=>update(i,{valor:e.target.value})}/></label><label>Justificativa e critério de rateio<textarea maxLength={300} value={r.descricao} onChange={e=>update(i,{descricao:e.target.value})}/></label><button type="button" className="outline-button" onClick={()=>{setLines(rows=>rows.filter((_,j)=>i!==j));setConfirmed(false)}}>Remover custo</button></section>)}
 <button type="button" className="outline-button" disabled={lines.length>=20} onClick={()=>{setLines(rows=>[...rows,blank()]);setConfirmed(false)}}>+ Adicionar custo</button>
 <h3>Comparação opcional com ração pronta</h3><label>Preço por kg (R$)<input name="preco" type="number" step="0.0001" min="0.0001" value={price} onChange={e=>{setPrice(e.target.value);setConfirmed(false);if(!e.target.value){setRef('');setDay('')}}}/></label><label>Fornecedor, produto e referência da cotação<input name="referencia" maxLength={300} value={ref} onChange={e=>{setRef(e.target.value);setConfirmed(false)}}/></label><label>Data da cotação<input type="date" name="data_referencia" max={today} value={day} onChange={e=>{setDay(e.target.value);setConfirmed(false)}}/></label>
 <label><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/> Conferi os rateios, a ausência de duplicidades e, se informada, a equivalência nutricional da referência. Entendo que o fechamento não é editável neste fluxo.</label></fieldset>
 {estimate&&<div className="stat-grid">{[['Rateios financeiros',estimate.financial],['Estimativas',estimate.estimates],['Total gerencial',estimate.total],['Custo gerencial/kg',estimate.perKg],['Diferença frente à ração pronta',estimate.saving]].map(([label,v])=><div className="stat" key={String(label)}><span>{label}</span><strong>{typeof v==='number'?money(v):'—'}</strong></div>)}</div>}
 {input&&!allowed&&<p role="alert">Confira os valores disponíveis das despesas selecionadas.</p>}
 {state.message&&<p role={state.status==='success'?'status':'alert'}>{state.message}</p>}
 {frozen&&!pending?<Link className="text-link" href={url}>Consultar ficha registrada</Link>:<button type="submit" disabled={frozen||!input||!allowed||!confirmed||!estimate}>{pending?'Registrando…':'Confirmar custeio gerencial'}</button>}
 </form>
}
