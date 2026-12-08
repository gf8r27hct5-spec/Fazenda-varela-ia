'use server';
import {farmContext} from '@/lib/farm';
import {redirect} from 'next/navigation';
import {revalidatePath} from 'next/cache';
export async function registerSilo(f:FormData){
 const {db,farm}=await farmContext(),text=(k:string)=>String(f.get(k)||'').trim(),num=(k:string)=>text(k)===''?null:Number(text(k));
 const id=text('id'),kind=text('kind'),uuid=(v:string)=>/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v),fail=()=>redirect('/painel/silos?erro=1');
 if(!uuid(id)||text('confirmacao')!=='sim')return fail();
 let result;
 if(kind==='silo')result=await db.from('silos').insert({id,fazenda_id:farm.id,nome:text('nome'),tipo:text('tipo'),comprimento_m:num('comprimento_m'),largura_media_m:num('largura_media_m'),altura_media_m:num('altura_media_m'),volume_m3:num('volume_m3'),densidade_kg_m3:num('densidade_kg_m3'),observacoes:text('observacoes')||null});
 else if(kind==='movimento'){const silo=text('silo_id'),h=text('colheita_id'),l=text('lote_id');const destino=text('tipo')==='fornecimento'?text('destino_custo_venda'):'revisar';if(!['revisar','venda','fora_venda','outra_receita'].includes(destino)||!uuid(silo)||h&&!uuid(h)||l&&!uuid(l))return fail();result=await db.from('movimentos_silagem').insert({id,fazenda_id:farm.id,silo_id:silo,tipo:text('tipo'),colheita_id:h||null,lote_id:l||null,data_movimento:text('data_movimento'),quantidade_kg:num('quantidade_kg'),destino_custo_venda:destino,observacoes:text('observacoes')||null});}
 else if(kind==='cabecas'){const l=text('lote_id'),day=text('data_movimento'),heads=num('cabecas');if(!uuid(l)||heads===null||!Number.isSafeInteger(heads)||heads<=0)return fail();result=await db.from('silagem_cabecas_dia').insert({fazenda_id:farm.id,lote_id:l,data_trato:day,cabecas:heads});}
 else return fail();
 if(result.error)return fail();revalidatePath('/painel/silos');redirect('/painel/silos?salvo=1');
}
