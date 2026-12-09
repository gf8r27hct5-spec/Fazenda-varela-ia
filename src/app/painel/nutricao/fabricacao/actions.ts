'use server';
import {farmContext} from '@/lib/farm';
import {productionInput} from '@/lib/feed-manufacturing';
import {revalidatePath} from 'next/cache';
export type ProductionState={status:'idle'|'invalid'|'unknown'|'success';message:string;id?:string};
export async function confirmProduction(_previous:ProductionState,form:FormData):Promise<ProductionState>{
 if(process.env.FEED_RECIPES_ENABLED!=='true'||process.env.FEED_MANUFACTURING_ENABLED!=='true')return {status:'invalid',message:'Fabricação indisponível.'};
 const {db,farm,user}=await farmContext();
 if(farm.proprietario_id!==user.id)return {status:'invalid',message:'Acesso restrito ao proprietário.'};
 const field=(k:string)=>String(form.get(k)||'').trim();
 const today=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Belem',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 const input=productionInput({id:field('id'),version:field('versao_id'),destination:field('estoque_saida_id'),planned:field('planejado'),produced:field('produzido'),day:field('data'),notes:field('observacoes'),confirmed:field('confirmacao')},today);
 if(!input)return {status:'invalid',message:'Confira quantidades, data atual e justificativa de perdas.'};
 try{
  const {data,error}=await db.rpc('fabricar_racao',{p_fazenda:farm.id,p_id:input.id,p_versao:input.version,p_saida:input.destination,p_planejado:input.planned,p_produzido:input.produced,p_data:input.day,p_observacoes:input.notes});
  if(error||data!==input.id){
   if(error?.code==='22023'||error?.code==='42501')return {status:'invalid',message:'Produção rejeitada: confira saldo, custo, precisão, destino e versão da receita.'};
   if(error?.code==='23505')return {status:'unknown',message:'Identificador já utilizado. Confira o histórico antes de iniciar outra produção.',id:input.id};
   return {status:'unknown',message:'Não foi possível confirmar a resposta do banco. Consulte o histórico ou repita exatamente a mesma operação com este identificador.',id:input.id};
  }
  revalidatePath('/painel/estoque');revalidatePath('/painel/nutricao');revalidatePath('/painel/nutricao/fabricacao');
  return {status:'success',message:'Fabricação registrada. Consulte os valores efetivos no histórico.',id:input.id};
 }catch{return {status:'unknown',message:'Resposta não confirmada. Consulte o histórico ou repita a mesma operação, sem alterar os dados.',id:input.id}}
}
