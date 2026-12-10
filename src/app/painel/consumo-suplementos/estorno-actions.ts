'use server';
import {farmContext} from '@/lib/farm';
import {recipeUuid} from '@/lib/feed-recipe';
import {revalidatePath} from 'next/cache';
export type ConsumptionReversalState={status:'idle'|'invalid'|'unknown'|'success';message:string};
export async function reverseConsumption(_previous:ConsumptionReversalState,form:FormData):Promise<ConsumptionReversalState>{
 if(process.env.FEED_CONSUMPTION_REVERSAL_ENABLED!=='true')return {status:'invalid',message:'Estorno indisponível.'};
 const {db,farm,user}=await farmContext();if(farm.proprietario_id!==user.id)return {status:'invalid',message:'Acesso restrito.'};
 const field=(k:string)=>String(form.get(k)||'').trim(),id=field('id'),consumption=field('consumo'),reason=field('motivo');
 if(!recipeUuid(id)||!recipeUuid(consumption)||reason.length<10||reason.length>500||field('confirmacao')!=='sim')return {status:'invalid',message:'Confirme o erro de registro e informe a justificativa.'};
 try{
 const {data,error}=await db.rpc('estornar_consumo_suplemento',{p_fazenda:farm.id,p_id:id,p_consumo:consumption,p_motivo:reason});
 if(error||data!==id){if(error?.code==='22023'||error?.code==='42501')return {status:'invalid',message:'Estorno bloqueado: confira data, saldo, movimentos posteriores, revisões e fechamentos.'};return {status:'unknown',message:'Resposta não confirmada ou estorno existente. Consulte o histórico antes de repetir.'}}
 for(const path of ['/painel/estoque','/painel/consumo-suplementos','/painel/custo-animal','/painel/desempenho-nutricional','/painel/nutricao/diario','/painel/nutricao/comparar'])revalidatePath(path);
 return {status:'success',message:'Estorno registrado. Confira o histórico e registre a quantidade correta se houver retirada real.'};
 }catch{return {status:'unknown',message:'Resposta não confirmada. Consulte o histórico.'}}
}
