'use server';
import {farmContext} from '@/lib/farm';
import {redirect} from 'next/navigation';
import {revalidatePath} from 'next/cache';
const uuid=(v:string)=>/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
export async function recordConsumption(f:FormData){
 const {db,farm}=await farmContext(),str=(k:string)=>String(f.get(k)||'').trim();
 const id=str('id'),plan=str('plano_id'),day=str('data_consumo'),kg=Number(str('quantidade_kg')),heads=Number(str('cabecas')),notes=str('observacoes'),destino=str('destino_custo_venda');
 if(!['revisar','venda','fora_venda','outra_receita'].includes(destino)||!uuid(id)||!uuid(plan)||!/^\d{4}-\d{2}-\d{2}$/.test(day)||!Number.isFinite(kg)||kg<=0||kg>100000000||!Number.isInteger(heads)||heads<1||heads>100000||notes.length>1000||str('confirmacao')!=='sim')redirect('/painel/consumo-suplementos?erro=campos');
 const {error}=await db.from('consumos_suplementacao').insert({id,fazenda_id:farm.id,plano_id:plan,data_consumo:day,quantidade_kg:kg,cabecas:heads,observacoes:notes||null,destino_custo_venda:destino});
 if(error)redirect('/painel/consumo-suplementos?erro='+(error.code==='23505'?'duplicado':error.message.includes('Estoque insuficiente')?'estoque':error.message.includes('Data ou plano')?'data':'registro'));
 revalidatePath('/painel/estoque');revalidatePath('/painel/suplementos');revalidatePath('/painel/consumo-suplementos');redirect('/painel/consumo-suplementos?salvo=1');
}
