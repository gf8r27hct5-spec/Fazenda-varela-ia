'use client';
import {useEffect,useState} from 'react';

// The worker caches only the public shell. No session tokens or authenticated HTML are cached here.
export function OfflineDeviceEntry(){
 const [online,setOnline]=useState(true);
 useEffect(()=>{
  const update=()=>setOnline(navigator.onLine);
  update();window.addEventListener('online',update);window.addEventListener('offline',update);
  // Install on normal authenticated pages, rather than requiring a visit to a separate offline page.
  if('serviceWorker' in navigator&&window.isSecureContext){
   navigator.serviceWorker.getRegistration('/').then(existing=>{
    if(!existing?.active)return navigator.serviceWorker.register('/fv-offline-sw.js',{scope:'/'});
   }).catch(()=>{/* The normal online app stays available if the offline shell cannot be installed. */});
  }
  return()=>{window.removeEventListener('online',update);window.removeEventListener('offline',update);};
 },[]);
 return <a href="/offline-fazenda.html" className="header-ai" aria-label="Configuração do aparelho e registros locais" title={online?'Gerenciar aparelho de confiança e pendências':'Consultar dados guardados neste aparelho'}><span aria-hidden="true" style={{color:online?'#198754':'#b45309'}}>●</span><span>{online?'Online':'Offline'}</span></a>;
}
