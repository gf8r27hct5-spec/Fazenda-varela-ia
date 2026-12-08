'use server';
import {farmContext} from '@/lib/farm';
import {costFields,moneyCents} from '@/lib/recria-closing';
import {redirect} from 'next/navigation';
import {revalidatePath} from 'next/cache';
export async function saveRecriaClosing(form:FormData){
 const {db,farm,user}=await farmContext();
 const text=(k:string)=>String(form.get(k)??'').trim();
 const id=text('saida_id'),reason=text('justificativa');
 const fail=()=>redirect('/painel/custo-animal?fechamento=erro#fechamento');
 if(farm.proprietario_id!==user.id)return fail();
 if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)||text('confirmacao')!=='sim'||reason.length<10||reason.length>2000)return fail();
 const amounts:Record<string,number>={};
 for(const k of costFields){const c=moneyCents(text(k));if(c===null||c>99999999999999)return fail();amounts[k]=c/100;}
 const {error}=await db.from('fechamentos_recria').insert({fazenda_id:farm.id,saida_id:id,justificativa:reason,...amounts});
 if(error)return fail();
 revalidatePath('/painel/custo-animal');redirect('/painel/custo-animal?fechamento=salvo#fechamento');
}
