'use server';
import {farmContext} from '@/lib/farm';
import {recipeInput,recipeUuid} from '@/lib/feed-recipe';
import {redirect} from 'next/navigation';
import {revalidatePath} from 'next/cache';
const path='/painel/nutricao/receitas';
export async function saveRecipeVersion(form:FormData){
 if(process.env.FEED_RECIPES_ENABLED!=='true')redirect(path+'?erro=indisponivel');
 const {db,farm,user}=await farmContext();
 if(farm.proprietario_id!==user.id)redirect(path+'?erro=acesso');
 const field=(k:string)=>String(form.get(k)||'').trim(),recipe=field('receita_id');
 const url=recipeUuid(recipe)?path+'?receita='+encodeURIComponent(recipe)+'&':path+'?';
 const input=recipeInput({recipe,name:field('nome'),previous:field('versao_anterior'),reason:field('motivo'),confirmed:field('confirmacao')},form.getAll('estoque_id'),form.getAll('quantidade_kg'));
 if(!input)redirect(url+'erro=campos');
 const {data,error}=await db.rpc('salvar_versao_receita_racao',{p_fazenda:farm.id,p_receita:input.recipe,p_nome:input.name,p_versao_anterior:input.previous,p_motivo:input.reason,p_itens:input.items});
 if(error||typeof data!=='string')redirect(url+'erro='+(error?.code==='40001'?'versao':error?.code==='23505'?'duplicada':error?.code==='22023'?'campos':'registro'));
 // Fetch the committed version under RLS, not a caller-supplied recipe ID.
 const result=await db.from('versoes_receita_racao').select('receita_id').eq('fazenda_id',farm.id).eq('id',data).maybeSingle();
 revalidatePath(path);
 redirect(result.data?.receita_id?path+'?receita='+encodeURIComponent(result.data.receita_id)+'&salvo=1':path+'?salvo=1');
}
