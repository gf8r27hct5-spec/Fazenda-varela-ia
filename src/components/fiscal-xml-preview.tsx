'use client';
import {useState} from 'react';
import {parseFiscalXml,type FiscalXmlPreview} from '@/lib/fiscal-xml';
const brl=(cents:number)=>(cents/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
export function FiscalXmlPreviewForm(){
 const [draft,setDraft]=useState<FiscalXmlPreview|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
 async function load(file:File){
  setDraft(null);setError('');setBusy(true);
  try{
   if(file.size>2_000_000)throw Error('XML maior que 2 MB.');
   const bytes=await file.arrayBuffer();const xml=new TextDecoder('utf-8',{fatal:true}).decode(bytes);
   const parsed=parseFiscalXml(xml);setDraft(parsed);
  }catch(e){setError(e instanceof Error?e.message:'Não foi possível interpretar o XML.');}finally{setBusy(false)}
 }
 return <section className="app-card" aria-label="Importar XML fiscal"><span className="eyebrow">REGISTRO POR XML — PRÉVIA</span><h2>Importar XML da nota fiscal</h2>
 <p className="section-note">Escolha o arquivo eletrônico de NF-e ou NFC-e. A leitura acontece neste aparelho, sem IA. Esta prévia não registra despesas, não arquiva o arquivo e não verifica a autorização fiscal. Guarde o XML original quando necessário.</p>
 <label>Arquivo XML<input type="file" accept=".xml,application/xml,text/xml" disabled={busy} onChange={e=>{const f=e.target.files?.[0];e.target.value='';if(f)void load(f)}}/></label>
 {busy&&<p role="status">Interpretando XML…</p>}{error&&<p role="alert">{error}</p>}
 {draft&&<div className="entry-form"><h3>Dados identificados</h3><div className="data-row"><span>Fornecedor</span><b>{draft.supplier}</b></div><div className="data-row"><span>Número e série</span><b>{draft.number} / {draft.series}</b></div><div className="data-row"><span>Emissão</span><b>{draft.emission}</b></div><label>Chave fiscal<input readOnly value={draft.key}/></label>
 {draft.items.map(item=><section className="app-card" key={item.number}><h3>{item.description}</h3><div className="data-row"><span>Quantidade</span><b>{item.quantity} {item.unit}</b></div><div className="data-row"><span>Desconto</span><b>{brl(item.discountCents)}</b></div><div className="data-row"><span>Valor líquido</span><b>{brl(item.netCents)}</b></div></section>)}
 <div className="data-row"><strong>Total fiscal</strong><b>{brl(draft.totalCents)}</b></div>
 {draft.installments.length>0&&<><h3>Parcelas identificadas</h3>{draft.installments.map(i=><div className="data-row" key={i.number}><span>{i.number} — {i.due}</span><b>{brl(i.valueCents)}</b></div>)}</>}
 {draft.warnings.map((w,i)=><p key={i} className="section-note">{w}</p>)}<button type="button" className="outline-button" onClick={()=>setDraft(null)}>Descartar prévia</button></div>}
 </section>;
}
