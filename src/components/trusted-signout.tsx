'use client';
import {useRef,useState} from 'react';
import {signOut} from '@/app/actions';
import {Icon} from './icons';

// Revoke only the convenience key. Never delete the encrypted vault or pending records on logout.
function revokeDevice():Promise<void>{
 return new Promise((resolve,reject)=>{
  if(!window.indexedDB){resolve();return;}
  const request=indexedDB.open('fv-offline-v1',1);
  request.onupgradeneeded=()=>request.result.createObjectStore('vault');
  request.onerror=()=>reject(request.error);
  request.onblocked=()=>reject(Error('Feche outras abas da Fazenda IA.'));
  request.onsuccess=()=>{
   const db=request.result;
   try{
    const tx=db.transaction('vault','readwrite');tx.objectStore('vault').delete('trusted-device');
    tx.oncomplete=()=>{db.close();resolve();};
    tx.onabort=()=>{db.close();reject(tx.error);};
    tx.onerror=()=>{db.close();reject(tx.error);};
   }catch(error){db.close();reject(error);}
  };
 });
}
export function TrustedSignOut(){
 const [pending,setPending]=useState(false),[error,setError]=useState('');
 const approved=useRef(false),busy=useRef(false),form=useRef<HTMLFormElement>(null);
 return <form ref={form} action={signOut} onSubmit={async event=>{
  if(approved.current)return;
  event.preventDefault();if(busy.current)return;busy.current=true;setPending(true);setError('');
  try{
   await revokeDevice();
   try{localStorage.setItem('fv-offline-trust-revoked',crypto.randomUUID());}catch{}
   approved.current=true;form.current?.requestSubmit();
  }catch{busy.current=false;setPending(false);setError('Não foi possível revogar o acesso local. Feche outras abas e tente novamente.');}
 }}><button className="header-exit" title="Sair da conta" type="submit" disabled={pending}><Icon name="logout" size={18}/><span>{pending?'Saindo…':'Sair'}</span></button>{error&&<small role="alert">{error}</small>}</form>;
}
