'use server';
import {farmContext} from '@/lib/farm';
import {overheadInput,type OverheadLine} from '@/lib/feed-overhead';
import {revalidatePath} from 'next/cache';
export type OverheadState={status:'idle'|'invalid'|'unknown'|'success';message:string};
export async function saveOverhead(_previous:OverheadState,form:FormData):Promise<OverheadState>{
 if(process.env.FEED_RECIPES_ENABLED!=='true'||process.env.FEED_MANUFACTURING_ENABLED!=='true'||process.env.FEED_OVERHEAD_ENABLED!=='true')return {status:'invalid',message:'Custeio indisponível.'};
 const {db,farm,user}=await farmContext();
 if(farm.proprietario_id!==user.id)return {status:'invalid',message:'Acesso restrito.'};
 const field=(k:string)=>String(form.get(k)||'').trim(),today=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Belem',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 let lines:OverheadLine[];
 try{const raw=field('itens');if(raw.length>24000)throw Error();const parsed=JSON.parse(raw);if(!Array.isArray(parsed)||parsed.length>20||parsed.some(r=>!r||typeof r!=='object'||['categoria','origem','transacao_id','valor','descricao'].some(k=>typeof r[k]!=='string')))throw Error();lines=parsed}catch{return {status:'invalid',message:'Itens inválidos.'}}
 const input=overheadInput({id:field('id'),batch:field('fabricacao_id'),price:field('preco'),reference:field('referencia'),day:field('data_referencia'),confirmed:field('confirmacao')},lines,today);
 if(!input)return {status:'invalid',message:'Confira valores, vínculos, referência e confirmação.'};
 try{
  const {data,error}=await db.rpc('salvar_custeio_fabricacao',{p_fazenda:farm.id,p_id:input.id,p_fabricacao:input.batch,p_preco:input.price,p_referencia:input.reference,p_data:input.day,p_itens:input.items});
  if(error||data!==input.id){if(error?.code==='22023'||error?.code==='42501')return {status:'invalid',message:'Rateio rejeitado. Confira saldo disponível, categoria e vínculo.'};return {status:'unknown',message:'Registro não confirmado ou já existente. Consulte a ficha antes de repetir; apenas um custeio por fabricação é permitido.'}}
  revalidatePath('/painel/nutricao/fabricacao');revalidatePath('/painel/nutricao/fabricacao/custeio');
  return {status:'success',message:'Ficha de custeio registrada. Consulte os valores gravados.'};
 }catch{return {status:'unknown',message:'Resposta não confirmada. Consulte a ficha antes de repetir.'}}
}
