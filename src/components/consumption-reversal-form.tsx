'use client';
import {useActionState,useState} from 'react';
import Link from 'next/link';
import {reverseConsumption,type ConsumptionReversalState} from '@/app/painel/consumo-suplementos/estorno-actions';
export function ConsumptionReversalForm({id,consumption}:{id:string;consumption:string}){
 const [state,action,pending]=useActionState(reverseConsumption,{status:'idle',message:''} as ConsumptionReversalState);
 const [reason,setReason]=useState(''),[confirmed,setConfirmed]=useState(false);
 const frozen=pending||state.status==='success'||state.status==='unknown';
 return <details className="app-card"><summary>Corrigir registro de retirada</summary><form className="entry-form" action={action}><input type="hidden" name="id" value={id}/><input type="hidden" name="consumo" value={consumption}/><input type="hidden" name="confirmacao" value={confirmed?'sim':''}/><p className="section-note">Corrija somente lançamento equivocado. O banco exige registro do dia, estoque sem alteração posterior e ausência de revisão ou fechamento vinculado. O estorno restitui toda a quantidade; registre em seguida a retirada física correta, se houver.</p><label>Motivo<textarea name="motivo" minLength={10} maxLength={500} required value={reason} readOnly={frozen} onChange={e=>{setReason(e.target.value);setConfirmed(false)}}/></label><label><input type="checkbox" checked={confirmed} disabled={frozen} onChange={e=>setConfirmed(e.target.checked)}/> Confirmei a correção integral e conferi o saldo físico.</label>{state.message&&<p role={state.status==='success'?'status':'alert'}>{state.message}</p>}{frozen&&!pending?<Link className="text-link" href="/painel/consumo-suplementos">Consultar histórico</Link>:<button type="submit" disabled={frozen||!confirmed||reason.trim().length<10}>{pending?'Registrando…':'Estornar retirada'}</button>}</form></details>
}
