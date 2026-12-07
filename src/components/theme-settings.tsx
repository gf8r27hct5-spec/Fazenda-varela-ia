'use client';
import { useEffect,useState } from 'react';
type Theme='system'|'light'|'dark';
const key='fv-theme';
export function ThemeSettings(){const [theme,setTheme]=useState<Theme>('system');useEffect(()=>{const v=document.documentElement.dataset.theme;if(v==='light'||v==='dark')setTheme(v)},[]);function choose(v:Theme){setTheme(v);document.documentElement.dataset.theme=v;try{localStorage.setItem(key,v)}catch{}}return <section className="app-card"><h2>Aparência</h2><p className="section-note">Escolha o tema deste dispositivo.</p><div className="fv-theme-options" role="group" aria-label="Tema">{([['system','Automático'],['light','Claro'],['dark','Escuro']] as const).map(([v,label])=><button key={v} type="button" aria-pressed={theme===v} onClick={()=>choose(v)}>{label}</button>)}</div></section>}
