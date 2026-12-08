'use client';
import { useId,useRef,useState } from 'react';
type Props={disabled:boolean;onKey:(key:string)=>void;onBusy:(busy:boolean)=>void};
export function FiscalQrPicker({disabled,onKey,onBusy}:Props){
 const id=useId(),camera=useRef<HTMLInputElement>(null),gallery=useRef<HTMLInputElement>(null);
 const [reading,setReading]=useState(false),[notice,setNotice]=useState('');
 async function read(file:File){
  if(reading||disabled)return;
  setReading(true);onBusy(true);setNotice('');
  let url='';
  try{
   if(file.size<100||file.size>20000000||!file.type.startsWith('image/'))throw Error('Use uma imagem de até 20 MB.');
   url=URL.createObjectURL(file);
   const img=await new Promise<HTMLImageElement>((resolve,reject)=>{const i=new Image();i.onload=()=>resolve(i);i.onerror=()=>reject(Error('Não foi possível abrir a foto. Use uma imagem JPG ou PNG.'));i.src=url});
   if(!img.naturalWidth||!img.naturalHeight||img.naturalWidth*img.naturalHeight>64000000)throw Error('Imagem grande demais. Fotografe apenas o QR Code.');
   const scale=Math.min(1,2048/Math.max(img.naturalWidth,img.naturalHeight));
   const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(img.naturalWidth*scale));canvas.height=Math.max(1,Math.round(img.naturalHeight*scale));
   const ctx=canvas.getContext('2d',{willReadFrequently:true});if(!ctx)throw Error('Leitura indisponível neste navegador.');
   ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height);
   const {decodeFiscalQr}=await import('@/lib/fiscal-qr');
   const pixels=ctx.getImageData(0,0,canvas.width,canvas.height);
   const result=decodeFiscalQr(pixels.data,pixels.width,pixels.height);
   canvas.width=1;canvas.height=1;
   if(result.kind==='not_found')throw Error('QR Code não localizado. Fotografe apenas o código, com boa luz, ou cole a chave.');
   if(result.kind==='invalid')throw Error('O QR Code não contém uma chave fiscal válida de produção. Confira o documento.');
   onKey(result.key);setNotice('Chave extraída. Confira se pertence à nota e revise a emissão.');
  }catch(e){setNotice(e instanceof Error?e.message:'Falha na leitura local. Cole a chave fiscal.');}
  finally{if(url)URL.revokeObjectURL(url);setReading(false);onBusy(false);}
 }
 return <div className="entry-form" aria-label="Leitura local do QR Code">
 <p className="section-note">Fotografe somente o QR Code desta nota. A leitura acontece neste aparelho; esta imagem não é enviada nem arquivada. Se o navegador não abrir a câmera, selecione uma foto ou cole a chave.</p>
 <input ref={camera} id={id+'-camera'} hidden type="file" accept="image/*" capture="environment" disabled={disabled||reading} onChange={e=>{const f=e.target.files?.[0];e.target.value='';if(f)void read(f)}}/>
 <input ref={gallery} id={id+'-gallery'} hidden type="file" accept="image/*" disabled={disabled||reading} onChange={e=>{const f=e.target.files?.[0];e.target.value='';if(f)void read(f)}}/>
 <button type="button" className="outline-button" disabled={disabled||reading} onClick={()=>camera.current?.click()}>Fotografar QR Code</button>
 <button type="button" className="outline-button" disabled={disabled||reading} onClick={()=>gallery.current?.click()}>Ler QR Code de uma imagem</button>
 {reading&&<p role="status">Lendo QR Code no aparelho…</p>}{notice&&<p role="status">{notice}</p>}
 </div>;
}
