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
 // Silo ledger is independent of general stock. Never publish a partial balance.
 let silageAvailable=true;const silos:{id:string,nome:string}[]=[],balance=new Map<string,number>(),lastDay=new Map<string,string>();
 for(const table of ['silos','movimentos_silagem'] as const){
  let cursor:string|null=null;
  for(let page=0;page<101;page++){
   let q=db.from(table).select(table==='silos'?'id,nome':'id,silo_id,tipo,data_movimento,quantidade_kg').eq('fazenda_id',farm.id).order('id').limit(500);
   if(cursor)q=q.gt('id',cursor);
   const result=await q;
   if(result.error||!result.data){silageAvailable=false;break;}
   const batch=result.data as unknown as {id:string,nome?:string,silo_id?:string,tipo?:string,data_movimento?:string,quantidade_kg?:number|string|null}[];
   for(const row of batch){
    if(table==='silos'){if(typeof row.nome!=='string'){silageAvailable=false;break;}silos.push({id:row.id,nome:row.nome});balance.set(row.id,0);continue;}
    const k=row.silo_id||'',kg=Number(row.quantidade_kg),grams=Math.round(kg*1000),sign=['saldo_inicial','colheita'].includes(row.tipo||'')?1:['fornecimento','perda'].includes(row.tipo||'')?-1:0;
    if(!balance.has(k)||!Number.isSafeInteger(grams)||grams<=0||Math.abs(kg*1000-grams)>0.02||!sign||typeof row.data_movimento!=='string'){silageAvailable=false;break;}
    const total=balance.get(k)!+sign*grams;
    if(!Number.isSafeInteger(total)){silageAvailable=false;break;}balance.set(k,total);
    if(row.data_movimento>(lastDay.get(k)||''))lastDay.set(k,row.data_movimento);
   }
   if(!silageAvailable||batch.length<500)break;
   cursor=batch[batch.length-1].id;if(page===100)silageAvailable=false;
  }
  if(!silageAvailable)break;
 }
 if([...balance.values()].some(v=>v<0))silageAvailable=false;
 const silageSilos=silageAvailable?silos.map(s=>({...s,saldo_gramas:balance.get(s.id),ultimo_movimento:lastDay.get(s.id)||null})):[];
 return reply({version:1,owner:user.id,farm:{id:farm.id,nome:farm.nome},downloadedAt:new Date().toISOString(),animals,lots,centers,feedAvailable,feedPlans,stockAvailable,feedStock:stockAvailable?stock:[],silageAvailable,silageSilos});
 }catch{return reply({error:'Não foi possível atualizar a cópia.'},503);}
}
