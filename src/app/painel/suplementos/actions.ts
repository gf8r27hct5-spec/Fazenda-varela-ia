'use server';
import {farmContext} from '@/lib/farm';
import {redirect} from 'next/navigation';
import {revalidatePath} from 'next/cache';
const uuid=(v:string)=>/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const fail=()=>redirect('/painel/suplementos?erro=1');
const done=()=>{revalidatePath('/painel/suplementos');redirect('/painel/suplementos?salvo=1')};
const fields=(f:FormData)=>({text:(k:string)=>String(f.get(k)||'').trim(),num:(k:string)=>{const v=String(f.get(k)||'').trim();return v===''?null:Number(v)}});
export async function saveSupplement(f:FormData){
 const {db,farm}=await farmContext(),{text,num}=fields(f);
 const id=text('id'),edit=text('editar')==='sim',stock=text('estoque_id'),name=text('nome'),brand=text('marca'),notes=text('observacoes');
 const dose=num('dose'),bag=num('peso_saco'),price=num('preco_saco'),ms=num('ms_pct'),pb=num('pb_ms_pct');
 if(!uuid(id)||!name||name.length>120||brand.length>120||notes.length>1000||stock&&!uuid(stock)||dose===null||dose<=0||bag===null||bag<=0||[dose,bag,price,ms,pb].some(v=>v!==null&&(!Number.isFinite(v)||v<0))||text('confirmacao')!=='sim')return fail();
 const row={nome:name,marca:brand||null,estrategia:text('estrategia'),tipo_suplemento:text('tipo_suplemento'),estacao:text('estacao'),unidade_dose:text('unidade_dose'),dose,peso_saco:bag,preco_saco:price,ms_pct:ms,pb_ms_pct:pb,estoque_id:stock||null,ativo:text('ativo')==='sim',observacoes:notes||null};
 const result=edit?await db.from('suplementos').update(row).eq('id',id).eq('fazenda_id',farm.id).select('id').maybeSingle():await db.from('suplementos').insert({...row,id,fazenda_id:farm.id}).select('id').maybeSingle();
 if(result.error||!result.data)return fail();return done();
}
export async function saveSupplementPlan(f:FormData){
 const {db,farm}=await farmContext(),{text,num}=fields(f);
 const id=text('id'),lot=text('lote_id'),product=text('suplemento_id'),start=text('inicio'),days=num('dias'),heads=num('cabecas'),weight=num('peso_referencia'),gmd=num('gmd_hipotetico');
 if(!uuid(id)||!uuid(lot)||!uuid(product)||!/^\d{4}-\d{2}-\d{2}$/.test(start)||days===null||!Number.isInteger(days)||days<1||days>3650||heads===null||!Number.isInteger(heads)||heads<1||heads>100000||[weight,gmd].some(v=>v!==null&&(!Number.isFinite(v)||v<=0))||text('confirmacao')!=='sim')return fail();
 const {error}=await db.from('planos_suplementacao').insert({id,fazenda_id:farm.id,lote_id:lot,suplemento_id:product,inicio:start,dias:days,cabecas:heads,peso_referencia:weight,gmd_hipotetico:gmd,produto_snapshot:{}});
 if(error)return fail();return done();
}
