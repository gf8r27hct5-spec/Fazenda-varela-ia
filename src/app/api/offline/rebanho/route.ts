import {NextRequest,NextResponse} from 'next/server';
import {createClient} from '@/lib/supabase/server';
import {sameBrowserOrigin} from '@/lib/same-browser-origin';
export const dynamic='force-dynamic';
const reply=(body:object,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'private, no-store'}});
export async function POST(req:NextRequest){
 try{
 if(!sameBrowserOrigin(req))return reply({error:'Origem inválida.'},403);
 const db=await createClient(),{data:{user},error:authError}=await db.auth.getUser();
 if(authError||!user)return reply({error:'Entre novamente para atualizar a cópia.'},401);
 const {data:farm,error}=await db.from('fazendas').select('id,nome,proprietario_id').eq('proprietario_id',user.id).order('criado_em').limit(1).maybeSingle();
 if(error||!farm)return reply({error:'Fazenda indisponível.'},403);
 // Keyset pagination avoids the default 1000 row cap. Never claim a truncated snapshot is complete.
 const animals:object[]=[],lots:object[]=[],centers:object[]=[];
 for(const table of ['animais','lotes','centros_custo'] as const){
   let cursor:string|null=null;const rows=table==='animais'?animals:table==='lotes'?lots:centers;
   for(let page=0;page<101;page++){
     const fields=table==='animais'?'id,identificacao,nome,lote_id,sistema,status,peso_atual':table==='lotes'?'id,nome,sistema':'id,nome,ativo';
     let q=db.from(table).select(fields).eq('fazenda_id',farm.id).order('id').limit(500);
     if(cursor)q=q.gt('id',cursor);
     const result=await q;if(result.error||!result.data)return reply({error:'Cópia incompleta. Tente novamente.'},503);
     const batch=result.data as unknown as {id:string}[];
     rows.push(...batch);
     if(batch.length<500)break;
     cursor=batch[batch.length-1].id;
     if(page===100)return reply({error:'Limite de cópia local excedido.'},413);
   }
 }
 // Nutrition is an optional snapshot extension. An unavailable module must not prevent the herd copy.
 let plansAvailable=true,stockAvailable=true;const plans:object[]=[],stock:object[]=[];
 for(const table of ['planos_suplementacao','estoque'] as const){
   let cursor:string|null=null;const rows=table==='planos_suplementacao'?plans:stock;
   for(let page=0;page<101;page++){
     const fields=table==='planos_suplementacao'?'id,lote_id,inicio,dias,produto_snapshot':'id,nome,unidade,quantidade_atual,ativo';
     let q=db.from(table).select(fields).eq('fazenda_id',farm.id).order('id').limit(500);
     if(cursor)q=q.gt('id',cursor);
     const result=await q;if(result.error||!result.data){if(table==='estoque')stockAvailable=false;else plansAvailable=false;break;}
     const batch=result.data as unknown as {id:string}[];
     rows.push(...batch);if(batch.length<500)break;
     cursor=batch[batch.length-1].id;if(page===100){if(table==='estoque')stockAvailable=false;else plansAvailable=false;}
   }
   // Keep the two optional snapshots independent.
 }
 // Copy only minimal plan/product linkage, not arbitrary metadata from the product snapshot.
 const feedAvailable=plansAvailable&&stockAvailable;
 const feedPlans=feedAvailable?plans.map(row=>{const p=row as {id:string,lote_id:string,inicio:string,dias:number,produto_snapshot?:{estoque_id?:string}};return {id:p.id,lote_id:p.lote_id,inicio:p.inicio,dias:p.dias,estoque_id:p.produto_snapshot?.estoque_id??null};}):[];
 return reply({version:1,owner:user.id,farm:{id:farm.id,nome:farm.nome},downloadedAt:new Date().toISOString(),animals,lots,centers,feedAvailable,feedPlans,stockAvailable,feedStock:stockAvailable?stock:[]});
 }catch{return reply({error:'Não foi possível atualizar a cópia.'},503);}
}
