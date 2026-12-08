'use client';
import {useState} from 'react';
import {destinations,destinationLabels,type SaleDestination} from '@/lib/sale-cost-classification';
import {parseFiscalXml,type FiscalXmlPreview} from '@/lib/fiscal-xml';
type Classification={number:number;centro:''|'corte'|'leite'|'geral';categoria:string;destino:SaleDestination};
const brl=(cents:number)=>(cents/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
export function FiscalXmlPreviewForm(){
 const [draft,setDraft]=useState<FiscalXmlPreview|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const [classes,setClasses]=useState<Classification[]>([]),[status,setStatus]=useState(''),[due,setDue]=useState(''),[paid,setPaid]=useState(''),[confirmed,setConfirmed]=useState(false),[duplicate,setDuplicate]=useState(false),[reviewed,setReviewed]=useState(false),[success,setSuccess]=useState('');
 function resetReview(){setConfirmed(false);setDuplicate(false);setReviewed(false)}
 function patch(n:number,value:Partial<Classification>){setClasses(c=>c.map(i=>i.number===n?{...i,...value}:i));resetReview()}
 const eligible=!!draft&&draft.items.reduce((s,i)=>s+i.netCents,0)===draft.totalCents&&draft.installments.length<=1&&(draft.installments.length===0||draft.installments[0].valueCents===draft.totalCents);
 async function save(){
  if(!eligible||!confirmed||busy||(duplicate&&!reviewed))return;
  setBusy(true);setError('');setSuccess('');
  try{
   const response=await fetch('/api/fiscal/xml/confirmar',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({documento:draft,classificacoes:classes,status,vencimento:due,pagamento:paid,confirmar:true,duplicidadeRevisada:reviewed})}),result=await response.json();
   if(!response.ok){if(result.revisarDuplicidade){setDuplicate(true);setReviewed(false);setConfirmed(false)}throw Error(result.error||'Falha na confirmação.')}
   setDraft(null);resetReview();setSuccess('Documento digital vinculado ao financeiro: '+brl(Math.round(result.total*100))+'.');
  }catch(e){setError(e instanceof Error?e.message:'Confira o financeiro antes de repetir.')}finally{setBusy(false)}
 }
 async function load(file:File){
  setDraft(null);setError('');setSuccess('');setBusy(true);resetReview();setStatus('');setDue('');setPaid('');
  try{
   if(file.size>2_000_000)throw Error('XML maior que 2 MB.');
   const bytes=await file.arrayBuffer();const xml=new TextDecoder('utf-8',{fatal:true}).decode(bytes);
   const parsed=parseFiscalXml(xml);setDraft(parsed);setClasses(parsed.items.map(i=>({number:i.number,centro:'',categoria:'Outros',destino:'revisar'})));if(parsed.installments.length===1)setDue(parsed.installments[0].due);
  }catch(e){setError(e instanceof Error?e.message:'Não foi possível interpretar o XML.');}finally{setBusy(false)}
 }
 return <section className="app-card" aria-label="Importar XML fiscal"><span className="eyebrow">REGISTRO POR XML</span><h2>Importar XML da nota fiscal</h2>
 <p className="section-note">Escolha o arquivo eletrônico de NF-e ou NFC-e. A leitura acontece neste aparelho, sem IA. O arquivo original não é enviado nem arquivado; somente os dados revisados são enviados ao confirmar. Não verifica assinatura digital nem autorização fiscal. Guarde o XML original quando necessário.</p>
 <label>Arquivo XML<input type="file" accept=".xml,application/xml,text/xml" disabled={busy} onChange={e=>{const f=e.target.files?.[0];e.target.value='';if(f)void load(f)}}/></label>
 {busy&&<p role="status">Processando…</p>}{success&&<p role="status">{success}</p>}{error&&<p role="alert">{error}</p>}
 {draft&&<fieldset disabled={busy} className="entry-form"><legend>Revise os dados antes de confirmar</legend><h3>Dados identificados</h3><div className="data-row"><span>Fornecedor</span><b>{draft.supplier}</b></div><div className="data-row"><span>Número e série</span><b>{draft.number} / {draft.series}</b></div><div className="data-row"><span>Emissão</span><b>{draft.emission}</b></div><label>Chave fiscal<input readOnly value={draft.key}/></label>
 {draft.items.map(item=><section className="app-card" key={item.number}><h3>{item.description}</h3><div className="data-row"><span>Quantidade</span><b>{item.quantity} {item.unit}</b></div><div className="data-row"><span>Desconto</span><b>{brl(item.discountCents)}</b></div><div className="data-row"><span>Valor líquido</span><b>{brl(item.netCents)}</b></div><label>Categoria<input value={classes.find(c=>c.number===item.number)?.categoria||''} maxLength={100} onChange={e=>patch(item.number,{categoria:e.target.value})}/></label><label>Centro de custo<select value={classes.find(c=>c.number===item.number)?.centro||''} onChange={e=>patch(item.number,{centro:e.target.value as Classification['centro']})}><option value="">Selecione</option><option value="corte">Corte</option><option value="leite">Leite</option><option value="geral">Despesas gerais</option></select></label><label>Destino do custo<select value={classes.find(c=>c.number===item.number)?.destino||'revisar'} onChange={e=>patch(item.number,{destino:e.target.value as SaleDestination})}>{destinations.map(k=><option key={k} value={k}>{destinationLabels[k]}</option>)}</select></label></section>)}
 <div className="data-row"><strong>Total fiscal</strong><b>{brl(draft.totalCents)}</b></div>
 {draft.installments.length>0&&<><h3>Parcelas identificadas</h3>{draft.installments.map(i=><div className="data-row" key={i.number}><span>{i.number} — {i.due}</span><b>{brl(i.valueCents)}</b></div>)}</>}
 {draft.warnings.map((w,i)=><p key={i} className="section-note">{w}</p>)}{!eligible&&<p role="alert">Esta nota exige reconciliação de valores ou parcelas. A gravação por XML ainda não está disponível para este caso.</p>}
 {eligible&&<><label>Situação<select value={status} onChange={e=>{setStatus(e.target.value);setPaid('');resetReview()}}><option value="">Selecione</option><option value="pago">Pago</option><option value="pendente">Pendente</option></select></label><label>Vencimento<input type="date" value={due} readOnly={draft.installments.length===1} onChange={e=>{setDue(e.target.value);resetReview()}}/></label>{status==='pago'&&<label>Data do pagamento<input type="date" value={paid} onChange={e=>{setPaid(e.target.value);resetReview()}}/></label>}
 {duplicate&&<label><input type="checkbox" checked={reviewed} onChange={e=>{setReviewed(e.target.checked);setConfirmed(false)}}/> Conferi o histórico e esta compra é diferente.</label>}
 <label><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/> Confirmo que a compra ocorreu, conferi o documento original e os dados extraídos localmente.</label>
 <button type="button" disabled={!confirmed||busy||!classes.every(c=>c.centro&&c.categoria.trim())||!status||(status==='pago'&&!paid)||(status==='pendente'&&!due)||(duplicate&&!reviewed)} onClick={save}>Confirmar XML e lançar no financeiro</button></>}
 <button type="button" className="outline-button" onClick={()=>{setDraft(null);resetReview()}}>Descartar prévia</button></fieldset>}
 </section>;
}
