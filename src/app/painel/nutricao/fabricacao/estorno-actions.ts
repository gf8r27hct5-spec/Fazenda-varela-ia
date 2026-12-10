'use server';
import {farmContext} from '@/lib/farm';
import {recipeUuid} from '@/lib/feed-recipe';
import {revalidatePath} from 'next/cache';
export type ReversalState={status:'idle'|'invalid'|'unknown'|'success';message:string};
export async function reverseProduction(_previous:ReversalState,form:FormData):Promise<ReversalState>{
 if(process.env.FEED_RECIPES_ENABLED!=='true'||process.env.FEED_MANUFACTURING_ENABLED!=='true'||process.env.FEED_REVERSAL_ENABLED!=='true')return {status:'invalid',message:'Estorno indisponível.'};
 const {db,farm,user}=await farmContext();if(farm.proprietario_id!==user.id)return {status:'invalid',message:'Acesso restrito ao proprietário.'};
 const field=(k:string)=>String(form.get(k)||'').trim(),id=field('id'),batch=field('fabricacao'),reason=field('motivo');
 if(!recipeUuid(id)||!recipeUuid(batch)||reason.length<10||reason.length>500||field('confirmacao')!=='sim')return {status:'invalid',message:'Confirme a correção de registro e informe a justificativa.'};
 try{
 const {data,error}=await db.rpc('estornar_fabricacao_racao',{p_fazenda:farm.id,p_id:id,p_fabricacao:batch,p_motivo:reason});
 if(error||data!==id){if(error?.code==='22023'||error?.code==='42501')return {status:'invalid',message:'Estorno bloqueado: confira custeio, snapshots e movimentações posteriores. Não altere os saldos manualmente.'};return {status:'unknown',message:'Resposta não confirmada ou estorno existente. Consulte o histórico antes de repetir.'}}
 revalidatePath('/painel/estoque');revalidatePath('/painel/nutricao/fabricacao');revalidatePath('/painel/nutricao');
 return {status:'success',message:'Estorno registrado. Consulte o histórico atualizado.'};
 }catch{return {status:'unknown',message:'Resposta não confirmada. Consulte o histórico.'}}
}
