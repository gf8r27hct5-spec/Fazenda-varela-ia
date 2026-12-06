'use server';
import {farmContext} from '@/lib/farm';
import {redirect} from 'next/navigation';
import {revalidatePath} from 'next/cache';
export async function registerSilage(f:FormData){
 const {db,farm}=await farmContext(),text=(k:string)=>String(f.get(k)||'').trim(),num=(k:string)=>text(k)===''?null:Number(text(k));
 const id=text('id'),kind=text('kind'),safra=text('safra_id'),uuid=(v:string)=>/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v),fail=()=>redirect('/painel/safras-silagem?erro=1');
 if(!uuid(id)||text('confirmacao')!=='sim')return fail();
 const common={id,fazenda_id:farm.id};
 let result;
 if(kind==='safra'){if(!uuid(text('piquete_id')))return fail();result=await db.from('safras_silagem').insert({...common,piquete_id:text('piquete_id'),nome:text('nome'),cultura:text('cultura'),cultivar:text('cultivar')||null,area_ha:num('area_ha'),data_plantio:text('data_plantio'),produtividade_prevista:num('produtividade_prevista'),observacoes:text('observacoes')||null});}
 else if(kind==='colheita'){if(!uuid(safra))return fail();result=await db.from('colheitas_silagem').insert({...common,safra_id:safra,data_colheita:text('data_colheita'),quantidade_kg:num('quantidade_kg'),ms_pct:num('ms_pct'),perdas_previstas_pct:num('perdas_previstas_pct'),silo:text('silo'),observacoes:text('observacoes')||null});}
 else if(kind==='custo'){if(!uuid(safra)||!uuid(text('transacao_id')))return fail();result=await db.from('custos_silagem').insert({...common,safra_id:safra,transacao_id:text('transacao_id'),valor_atribuido:num('valor_atribuido'),etapa:text('etapa')});}
 else return fail();
 if(result.error)return fail();revalidatePath('/painel/safras-silagem');redirect('/painel/safras-silagem?salvo=1');
}
