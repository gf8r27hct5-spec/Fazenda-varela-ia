'use client';
import {useState} from 'react';
import {useFormStatus} from 'react-dom';
import {saveRecipeVersion} from '@/app/painel/nutricao/receitas/actions';
import {recipeIngredients,recipeEstimate,type RecipeIngredient} from '@/lib/feed-recipe';
import type {NutritionStock} from '@/lib/nutrition-stock';
import {money,number} from '@/lib/format-planning';
type Line={key:number;id:string;kg:string};
function Submit({valid}:{valid:boolean}){const {pending}=useFormStatus();return <button type="submit" disabled={!valid||pending}>{pending?'Salvando…':'Salvar versão da receita'}</button>}
export function FeedRecipeForm({stocks,recipe,initial=[]}:{stocks:NutritionStock[];recipe?:{id:string;name:string;version:number};initial?:RecipeIngredient[]}){
 const [rows,setRows]=useState<Line[]>(initial.length?initial.map((r,i)=>({key:i,id:r.estoque_id,kg:String(r.quantidade_kg)})):[{key:0,id:'',kg:''}]),[name,setName]=useState(recipe?.name||''),[reason,setReason]=useState(''),[confirmed,setConfirmed]=useState(false);
 const update=(key:number,patch:Partial<Line>)=>{setRows(r=>r.map(i=>i.key===key?{...i,...patch}:i));setConfirmed(false)};
 const items=recipeIngredients(rows.map(r=>r.id),rows.map(r=>r.kg)),estimate=items?recipeEstimate(items,stocks):null;
 return <form action={saveRecipeVersion} className="entry-form">
 <input type="hidden" name="receita_id" value={recipe?.id||''}/><input type="hidden" name="versao_anterior" value={recipe?.version||0}/>
 <label>Nome da receita<input name="nome" value={name} readOnly={!!recipe} maxLength={120} required onChange={e=>{setName(e.target.value);setConfirmed(false)}}/></label>
 <p className="section-note">{recipe?'Nova versão '+(recipe.version+1)+'; as anteriores não serão alteradas.':'Cadastro inicial — versão 1.'} Todos os ingredientes devem estar cadastrados no estoque em unidades de massa.</p>
 {rows.map((r,i)=><section className="app-card" key={r.key}><h3>Ingrediente {i+1}</h3><label>Insumo<select name="estoque_id" value={r.id} required onChange={e=>update(r.key,{id:e.target.value})}><option value="">Selecione</option>{r.id&&!stocks.some(s=>s.id===r.id)&&<option value={r.id}>Insumo indisponível — substitua</option>}{stocks.map(s=><option key={s.id} value={s.id} disabled={rows.some(x=>x.key!==r.key&&x.id===s.id)}>{s.name} · {s.priceKg===null?'sem custo':money(s.priceKg)+'/kg'}</option>)}</select></label>
 <label>Quantidade na mistura (kg)<input name="quantidade_kg" type="number" min="0.001" max="100000" step="0.001" value={r.kg} required onChange={e=>update(r.key,{kg:e.target.value})}/></label>
 <button type="button" className="outline-button" disabled={rows.length===1} onClick={()=>{setRows(rows.filter(x=>x.key!==r.key));setConfirmed(false)}}>Remover ingrediente</button></section>)}
 <button type="button" className="outline-button" disabled={rows.length>=30} onClick={()=>{setRows([...rows,{key:Math.max(...rows.map(r=>r.key))+1,id:'',kg:''}]);setConfirmed(false)}}>+ Adicionar ingrediente</button>
 {estimate&&<><div className="stat-grid"><div className="stat"><span>Peso da receita</span><strong>{number(estimate.weight,3)} kg</strong></div><div className="stat"><span>Custo estimado</span><strong>{estimate.total===null?'—':money(estimate.total)}</strong></div><div className="stat"><span>Custo por kg</span><strong>{estimate.priceKg===null?'—':money(estimate.priceKg)}</strong></div></div>{estimate.lines.map(i=><div className="data-row" key={i.estoque_id}><span>{i.name} · {number(i.percent,2)}%</span><b>{i.missing===null?'Saldo desconhecido':i.missing>0?'Faltam '+number(i.missing,3)+' kg':'Saldo suficiente'}</b></div>)}{estimate.total===null&&<p role="status">Custo desconhecido em pelo menos um ingrediente. É possível salvar a composição, mas não assumir custo zero.</p>}</>}
 <label>Motivo do cadastro ou revisão<textarea name="motivo" value={reason} minLength={5} maxLength={500} required onChange={e=>{setReason(e.target.value);setConfirmed(false)}}/></label>
 <label><input type="checkbox" name="confirmacao" value="sim" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)} required/> Conferi a composição e as quantidades. Entendo que o custo será consultado no servidor ao salvar.</label>
 <Submit valid={!!estimate?.allAvailable&&!!name.trim()&&reason.trim().length>=5&&confirmed}/>
 <p className="section-note">O cadastro não produz ração, reserva insumos, baixa estoque ou gera despesas. A estimativa não é validação nutricional; confira as inclusões com um técnico.</p></form>
}
