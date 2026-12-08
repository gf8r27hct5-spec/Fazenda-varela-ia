'use client';
import { useState } from 'react';
import { reviewFiscalSelection,type FiscalIdentificationMode } from '@/lib/fiscal-key';
import { FiscalQrPicker } from '@/components/fiscal-qr-picker';
import { destinations,destinationLabels,type SaleDestination } from '@/lib/sale-cost-classification';

type Item={descricao:string;quantidade:number|null;unidade:string|null;valor:number|null;categoria:string;centro:'corte'|'leite'|'geral';destino_custo_venda?:SaleDestination};
type Draft={fornecedor:string|null;numero_documento?:string|null;referencia_fiscal?:string;modo_fiscal?:FiscalIdentificationMode;data:string|null;vencimento:string|null;pagamento?:string;total:number|null;status:'pago'|'pendente'|'desconhecido';itens:Item[];alertas:string[]};
type Preview={draft:Draft;hash:string;expires:number;token:string;fiscalEnabled?:boolean};
const brl=(n:number)=>n.toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
async function readImage(file:File){
 const url=URL.createObjectURL(file);
 try{
  const img=await new Promise<HTMLImageElement>((resolve,reject)=>{const image=new Image();image.onload=()=>resolve(image);image.onerror=()=>reject(new Error('O iPhone não conseguiu abrir este formato. Tente uma foto JPG ou uma captura de tela da nota.'));image.src=url});
  const scale=Math.min(1,2048/Math.max(img.naturalWidth,img.naturalHeight)),canvas=document.createElement('canvas');
  canvas.width=Math.max(1,Math.round(img.naturalWidth*scale));canvas.height=Math.max(1,Math.round(img.naturalHeight*scale));
  const ctx=canvas.getContext('2d');if(!ctx)throw new Error('Não foi possível abrir a imagem.');
  ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height);
  const encode=(quality:number)=>new Promise<Blob|null>(resolve=>canvas.toBlob(resolve,'image/jpeg',quality));
  let blob=await encode(0.9);if(blob&&blob.size>3500000)blob=await encode(0.7);
  if(!blob||blob.size>3500000)throw new Error('Foto muito grande. Reduza a resolução.');
  return new File([blob],'nota.jpg',{type:'image/jpeg'});
 }finally{URL.revokeObjectURL(url)}
}
export function ReceiptForm(){
 const [preview,setPreview]=useState<Preview|null>(null),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[confirmed,setConfirmed]=useState(false),[duplicateWarning,setDuplicateWarning]=useState(false),[duplicateReviewed,setDuplicateReviewed]=useState(false);
 const [qrBusy,setQrBusy]=useState(false);
 const draft=preview?.draft;
 function patch(values:Partial<Draft>){setPreview(p=>p?{...p,draft:{...p.draft,...values}}:null);setConfirmed(false);setDuplicateWarning(false);setDuplicateReviewed(false)}
 function itemPatch(index:number,values:Partial<Item>){setPreview(p=>p?{...p,draft:{...p.draft,itens:p.draft.itens.map((item,i)=>i===index?{...item,...values}:item)}}:null);setConfirmed(false);setDuplicateWarning(false);setDuplicateReviewed(false)}
 async function scan(file:File){
  setBusy(true);setMessage('');setPreview(null);setConfirmed(false);setDuplicateWarning(false);setDuplicateReviewed(false);
  try{
   const image=await readImage(file),form=new FormData();form.set('foto',image);
   const response=await fetch('/api/ai/receipt',{method:'POST',body:form}),result=await response.json();
   if(!response.ok)throw new Error(result.error||'Falha na leitura.');
   setPreview({...result,draft:{...result.draft,itens:result.draft.itens.map((i:Item)=>({...i,destino_custo_venda:'revisar'}))}});setMessage('Confira todos os itens antes de salvar.');
  }catch(e){setMessage(e instanceof Error?e.message:'Não foi possível abrir a foto. Use JPG ou PNG.')}finally{setBusy(false)}
 }
 async function save(){
  if(!preview||!confirmed||busy||qrBusy)return;setBusy(true);setMessage('');
  try{
   const response=await fetch('/api/ai/receipt',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...preview,confirmar:true,duplicidadeRevisada:duplicateReviewed})}),result=await response.json();
   if(!response.ok){if(result.revisarDuplicidade===true){setDuplicateWarning(true);setDuplicateReviewed(false);setConfirmed(false);}throw new Error(result.error||'Falha ao salvar.');}
   setPreview(null);setConfirmed(false);setMessage(result.itens+' itens registrados no financeiro, total '+brl(result.total)+'.'+(result.notaId?' Documento digital vinculado.':''));
  }catch(e){setMessage(e instanceof Error?e.message:'Não foi possível salvar.')}finally{setBusy(false)}
 }
 const total=draft?.itens.reduce((a,i)=>a+Math.round((i.valor||0)*100),0)||0;
 const matches=!!draft&&draft.total!==null&&Math.round(draft.total*100)===total&&total>0;
 const fiscal=reviewFiscalSelection(draft?.modo_fiscal,draft?.referencia_fiscal,draft?.data);
 const fiscalReady=!preview?.fiscalEnabled||fiscal.kind==='valid'||fiscal.kind==='absent';
 const complete=!!draft&&!!draft.fornecedor?.trim()&&!!draft.data&&draft.status!=='desconhecido'&&(draft.status!=='pago'||!!draft.pagamento)&&(draft.status!=='pendente'||!draft.pagamento)&&draft.itens.every(i=>i.descricao.trim()&&i.valor!==null&&i.valor>0&&(!preview?.fiscalEnabled||i.quantidade===null||Number.isFinite(i.quantidade)&&i.quantidade>=0.000001&&i.quantidade<=1000000000));
 return <section id="nota-foto" className="app-card receipt-section"><span className="eyebrow">REGISTRO POR FOTO</span><h2>Fotografe uma nota de compra</h2><p className="section-note">A IA lê os itens e sugere centros de custo. A imagem é enviada ao serviço de IA para leitura, mas não é arquivada no aplicativo nesta versão. Você decide o que salvar.</p>
 <div className="entry-form"><input id="receipt-camera" hidden type="file" accept="image/*" capture="environment" disabled={busy||qrBusy} onChange={e=>{const f=e.target.files?.[0];if(f)void scan(f);e.target.value=''}}/><input id="receipt-gallery" hidden type="file" accept="image/*" disabled={busy||qrBusy} onChange={e=>{const f=e.target.files?.[0];if(f)void scan(f);e.target.value=''}}/><button type="button" disabled={busy||qrBusy} onClick={()=>document.getElementById('receipt-camera')?.click()}>📷 Tirar foto da nota</button><button type="button" className="outline-button" disabled={busy||qrBusy} onClick={()=>document.getElementById('receipt-gallery')?.click()}>Escolher foto da galeria</button></div>
 {busy&&<p role="status">Processando…</p>}{message&&<p role="status" className="app-notice">{message}</p>}
 {draft&&<fieldset disabled={busy} className="entry-form"><legend>Prévia editável — nenhum gasto salvo</legend>
 <label>Fornecedor<input value={draft.fornecedor||''} maxLength={180} onChange={e=>patch({fornecedor:e.target.value})}/></label>
 <label>Número da nota / pedido (se impresso)<input value={draft.numero_documento||''} maxLength={80} onChange={e=>patch({numero_documento:e.target.value})}/></label>
 {preview?.fiscalEnabled&&<section className="app-card" aria-label="Identificação fiscal"><h3>Identificação do documento</h3>
 <label><input type="radio" name="modo-fiscal" value="com_chave" checked={draft.modo_fiscal==='com_chave'} disabled={qrBusy} onChange={()=>patch({modo_fiscal:'com_chave'})}/> Tem QR Code ou chave fiscal impressa</label>
 <label><input type="radio" name="modo-fiscal" value="sem_chave" checked={draft.modo_fiscal==='sem_chave'} disabled={qrBusy} onChange={()=>patch({modo_fiscal:'sem_chave',referencia_fiscal:''})}/> Nota ou recibo sem QR Code e sem chave disponível</label>
 {fiscal.kind==='choose'&&<p className="section-note">Escolha uma opção para continuar. Se houver chave impressa, informe-a mesmo sem QR Code.</p>}
 {draft.modo_fiscal==='sem_chave'&&<p className="section-note" role="status">Registro por foto sem chave fiscal. Os itens, fornecedor, datas e valores serão salvos normalmente, com controle de duplicidade por imagem e identificação do documento. Não haverá consulta fiscal vinculada.</p>}
 {draft.modo_fiscal==='com_chave'&&<>
 <p className="section-note">Leia o QR Code ou cole/digite a chave impressa de 44 posições. A validação é local, sem consulta à SEFAZ.</p>
 <FiscalQrPicker disabled={busy} onBusy={setQrBusy} onKey={key=>patch({referencia_fiscal:key})}/>
 <label>Chave fiscal ou conteúdo do QR Code<input value={draft.referencia_fiscal||''} disabled={qrBusy} maxLength={4096} autoComplete="off" autoCapitalize="characters" spellCheck={false} onChange={e=>patch({referencia_fiscal:e.target.value})}/></label>
 {fiscal.kind==='required'&&<p className="section-note">Informe a chave ou leia o QR Code para confirmar.</p>}
 </>}
 {fiscal.kind==='valid'&&<p role="status">Chave fiscal válida pelo dígito verificador. Autorização fiscal não consultada.</p>}
 {fiscal.kind==='invalid'&&<p role="alert">Chave ou QR Code inválido. Confira antes de confirmar.</p>}
 {fiscal.kind==='date_mismatch'&&<p role="alert">O mês de emissão da chave difere da data da nota. Confira os campos.</p>}
 </section>}
 <label>{preview?.fiscalEnabled?'Data de emissão da nota':'Data da compra'}<input type="date" value={draft.data||''} onChange={e=>patch({data:e.target.value})}/></label>
 <label>Total da nota (R$)<input type="number" min="0.01" step="0.01" value={draft.total??''} onChange={e=>patch({total:e.target.value?Number(e.target.value):null})}/></label>
 <label>Situação<select value={draft.status} onChange={e=>patch({status:e.target.value as Draft['status'],pagamento:''})}><option value="desconhecido">Selecione</option><option value="pendente">A prazo / pendente</option><option value="pago">Pago</option></select></label>
 <label>Vencimento<input type="date" value={draft.vencimento||''} onChange={e=>patch({vencimento:e.target.value})}/></label>
 {draft.status==='pago'&&<label>Data efetiva de pagamento<input type="date" value={draft.pagamento||''} onChange={e=>patch({pagamento:e.target.value})}/></label>}
 {draft.alertas?.map((a,i)=><p key={i} className="section-note">{a}</p>)}
 {draft.itens.map((i,n)=><section className="app-card" key={n}><h3>Item {n+1}</h3><label>Descrição<input value={i.descricao} maxLength={180} onChange={e=>itemPatch(n,{descricao:e.target.value})}/></label><label>Quantidade<input type="number" min="0" step="any" value={i.quantidade??''} onChange={e=>itemPatch(n,{quantidade:e.target.value?Number(e.target.value):null})}/></label><label>Unidade<input value={i.unidade||''} onChange={e=>itemPatch(n,{unidade:e.target.value})}/></label><label>Valor total do item (R$)<input type="number" min="0.01" step="0.01" value={i.valor??''} onChange={e=>itemPatch(n,{valor:e.target.value?Number(e.target.value):null})}/></label><label>Categoria<input value={i.categoria} onChange={e=>itemPatch(n,{categoria:e.target.value})}/></label><label>Centro de custo<select value={i.centro} onChange={e=>itemPatch(n,{centro:e.target.value as Item['centro']})}><option value="corte">Corte</option><option value="leite">Leite</option><option value="geral">Despesas gerais</option></select></label><label>Destino do custo da venda<select value={i.destino_custo_venda||"revisar"} onChange={e=>itemPatch(n,{destino_custo_venda:e.target.value as SaleDestination})}>{destinations.map(k=><option key={k} value={k}>{destinationLabels[k]}</option>)}</select></label><button type="button" className="outline-button" disabled={draft.itens.length===1} onClick={()=>patch({itens:draft.itens.filter((_,k)=>k!==n)})}>Remover item</button></section>)}
 <button type="button" className="outline-button" disabled={draft.itens.length>=40} onClick={()=>patch({itens:[...draft.itens,{descricao:'',quantidade:null,unidade:'',valor:null,categoria:'Outros',centro:'corte',destino_custo_venda:'revisar'}]})}>+ Adicionar item</button>
 <h3>Distribuição dos custos</h3>{(['corte','leite','geral'] as const).map(c=><div className="data-row" key={c}><span>{c==='corte'?'Corte':c==='leite'?'Leite':'Despesas gerais'}</span><b>{brl(draft.itens.filter(i=>i.centro===c).reduce((a,i)=>a+Math.round((i.valor||0)*100),0)/100)}</b></div>)}
 <h3>Destino dos custos da venda</h3>{destinations.map(k=><div className="data-row" key={k}><span>{destinationLabels[k]}</span><b>{brl(draft.itens.filter(i=>(i.destino_custo_venda||"revisar")===k).reduce((a,i)=>a+Math.round((i.valor||0)*100),0)/100)}</b></div>)}
 <div className="data-row"><strong>Total dos itens</strong><b>{brl(total/100)}</b></div>
 {!matches&&<p role="alert">A soma dos itens precisa coincidir com o total da nota.</p>}
 <label><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/> Confirmo que a compra foi realizada e revisei os dados e a classificação.</label>
 {duplicateWarning&&<label><input type="checkbox" checked={duplicateReviewed} onChange={e=>setDuplicateReviewed(e.target.checked)}/> Conferi a nota existente e confirmo que se trata de uma compra diferente.</label>}
 <button type="button" disabled={!complete||!matches||!fiscalReady||!confirmed||busy||qrBusy||duplicateWarning&&!duplicateReviewed} onClick={save}>Confirmar e lançar no financeiro</button><button type="button" className="outline-button" disabled={qrBusy} onClick={()=>{setPreview(null);setConfirmed(false);setMessage('Prévia descartada. Nenhuma despesa registrada.')}}>Cancelar</button>
 </fieldset>}
 </section>;
}
