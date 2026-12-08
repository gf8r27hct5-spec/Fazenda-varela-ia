'use server';
import {farmContext} from '@/lib/farm';
import {feedDestinations,type FeedDestination} from '@/lib/feed-destination';
import {revalidatePath} from 'next/cache';
import {redirect} from 'next/navigation';
export async function reviseFeedDestination(form:FormData){
 const {db,farm,user}=await farmContext();
 const str=(key:string)=>String(form.get(key)??'').trim();
 const fail=()=>redirect('/painel/custo-animal?revisao=erro#revisao-alimentacao');
 const kind=str('tipo'),id=str('origem_id'),raw=str('versao'),destination=str('destino'),reason=str('justificativa');
 if(farm.proprietario_id!==user.id||!['consumo','movimento'].includes(kind)||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)||!/^\d+$/.test(raw)||!Number.isSafeInteger(Number(raw))||Number(raw)>2147483646||!feedDestinations.includes(destination as FeedDestination)||reason.length<10||reason.length>1000||str('confirmacao')!=='sim')return fail();
 const {error}=await db.from('revisoes_destino_alimentacao').insert({fazenda_id:farm.id,consumo_id:kind==='consumo'?id:null,movimento_id:kind==='movimento'?id:null,versao_anterior:Number(raw),destino_novo:destination,justificativa:reason});
 if(error)return fail();
 for(const path of ['/painel/custo-animal','/painel/consumo-suplementos','/painel/silos'])revalidatePath(path);
 redirect('/painel/custo-animal?revisao=salvo#revisao-alimentacao');
}
