'use server';
import {farmContext} from '@/lib/farm';
import {destinations} from '@/lib/sale-cost-classification';
import {redirect} from 'next/navigation';
import {revalidatePath} from 'next/cache';
export async function classifySaleCost(form:FormData){
 const {db,farm}=await farmContext(),id=String(form.get('id')||''),destination=String(form.get('destino')||''),month=String(form.get('mes')||'');
 const url='/painel/custos-venda'+(/^\d{4}-(0[1-9]|1[0-2])$/.test(month)?'?mes='+month:'');
 const fail=()=>redirect(url+(url.includes('?')?'&':'?')+'erro=1');
 if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)||!destinations.some(x=>x===destination))return fail();
 const {data,error}=await db.from('transacoes').update({destino_custo_venda:destination}).eq('id',id).eq('fazenda_id',farm.id).eq('tipo','despesa').neq('status','cancelado').neq('origem','saida').eq('aquisicao_animal',false).select('id').maybeSingle();
 if(error||!data)return fail();
 revalidatePath('/painel/custos-venda');revalidatePath('/painel/custo-animal');revalidatePath('/painel/financeiro');redirect(url);
}
