'use client';
import {useState} from 'react';
import {supplyPerHead} from '@/lib/silo-capacity';
export function SupplyPerHead({kg}:{kg:number}){const [heads,setHeads]=useState('');const result=supplyPerHead(kg,Number(heads));return <div className="entry-form"><label>Cabeças presentes na data do trato (simulação)<input type="number" min="1" step="1" value={heads} onChange={e=>setHeads(e.target.value)}/></label><p aria-live="polite">{result===null?'Informe a quantidade histórica de animais.':result.toLocaleString('pt-BR',{maximumFractionDigits:2})+' kg fornecidos por cabeça'}</p><small>Quantidade informada não é salva. Não representa ingestão efetiva.</small></div>}
