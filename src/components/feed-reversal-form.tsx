'use client';
import {useActionState,useState} from 'react';
import Link from 'next/link';
import {reverseProduction,type ReversalState} from '@/app/painel/nutricao/fabricacao/estorno-actions';
export function FeedReversalForm({id,batch}:{id:string;batch:string}){
 const [state,action,pending]=useActionState(reverseProduction,{status:'idle',message:''} as ReversalState);
 const [reason,setReason]=useState(''),[confirmed,setConfirmed]=useState(false);
 const frozen=pending||state.status==='unknown'||state.status==='success';
 return <details className="app-card"><summary>Corrigir registro de fabricação</summary><form action={action} className="entry-form"><input type="hidden" name="id" value={id}/><input type="hidden" name="fabricacao" value={batch}/><input type="hidden" name="confirmacao" value={confirmed?'sim':''}/>
 <p className="section-note">Somente registro equivocado, sem fabricação física. O banco exige snapshots e ausência de custeio e alterações posteriores. O original permanece no histórico.</p>
 <label>Motivo da correção<textarea name="motivo" minLength={10} maxLength={500} required value={reason} readOnly={frozen} onChange={e=>{setReason(e.target.value);setConfirmed(false)}}/></label>
 <label><input type="checkbox" checked={confirmed} disabled={frozen} onChange={e=>setConfirmed(e.target.checked)}/> Confirmo que não houve fabricação física e que devo restaurar integralmente o estoque.</label>
 {state.message&&<p role={state.status==='success'?'status':'alert'}>{state.message}</p>}
 {frozen&&!pending?<Link href="/painel/nutricao/fabricacao" className="text-link">Consultar histórico</Link>:<button type="submit" disabled={frozen||!confirmed||reason.trim().length<10}> {pending?'Registrando…':'Confirmar estorno integral'}</button>}</form></details>
}
