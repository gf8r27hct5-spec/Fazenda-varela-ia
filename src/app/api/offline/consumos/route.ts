import {NextRequest,NextResponse} from 'next/server';
import {createClient} from '@/lib/supabase/server';
import {sameBrowserOrigin} from '@/lib/same-browser-origin';
export const dynamic='force-dynamic';
const reply=(body:object,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'private, no-store'}});
const uuid=(v:unknown):v is string=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const day=(v:unknown):v is string=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+'T00:00:00Z'))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;
export async function POST(req:NextRequest){
 try{
  if(!sameBrowserOrigin(req))return reply({error:'Origem inválida.'},403);
  // Keep disabled until the SQL migration and integrated QA are approved.
  if(process.env.OFFLINE_FEED_SYNC_ENABLED!=='true')return reply({error:'Sincronização ainda não habilitada.'},503);
  if(Number(req.headers.get('content-length')||0)>8192)return reply({error:'Dados excedem o limite.'},413);
  const db=await createClient(),{data:{user},error:authError}=await db.auth.getUser();
  if(authError||!user)return reply({error:'Entre novamente.'},401);
  // Bound the actual streamed body, including requests without Content-Length.
  const reader=req.body?.getReader();if(!reader)return reply({error:'Dados inválidos.'},400);
  const decoder=new TextDecoder('utf-8',{fatal:true});let text='',bytes=0;
  try{while(true){const {done,value}=await reader.read();if(done)break;bytes+=value.byteLength;if(bytes>8192){await reader.cancel();return reply({error:'Dados excedem o limite.'},413);}text+=decoder.decode(value,{stream:true});}text+=decoder.decode();}catch{return reply({error:'Dados inválidos.'},400);}finally{reader.releaseLock();}
  let raw:unknown;try{raw=JSON.parse(text);}catch{return reply({error:'Dados inválidos.'},400);}
  if(!raw||typeof raw!=='object'||Array.isArray(raw))return reply({error:'Dados inválidos.'},400);
  const p=raw as Record<string,unknown>;
  if(!uuid(p.owner)||p.owner!==user.id||!uuid(p.farm))return reply({error:'Conta ou fazenda diferente.'},403);
  if(!uuid(p.id)||!uuid(p.plano_id)||!uuid(p.lote_id)||!uuid(p.estoque_id)||!day(p.data_consumo)||typeof p.quantidade_gramas!=='number'||!Number.isSafeInteger(p.quantidade_gramas)||p.quantidade_gramas<1||p.quantidade_gramas>100000000000||typeof p.cabecas!=='number'||!Number.isInteger(p.cabecas)||p.cabecas<1||p.cabecas>100000||typeof p.observacoes!=='string'||p.observacoes.length>1000||typeof p.destino_custo_venda!=='string'||!['revisar','venda','fora_venda','outra_receita'].includes(p.destino_custo_venda))return reply({error:'Dados inválidos.'},400);
  const {data,error}=await db.rpc('sincronizar_consumo_offline',{p_fazenda:p.farm,p_operacao:p.id,p_plano:p.plano_id,p_lote:p.lote_id,p_estoque:p.estoque_id,p_data:p.data_consumo,p_gramas:p.quantidade_gramas,p_cabecas:p.cabecas,p_observacoes:p.observacoes,p_destino:p.destino_custo_venda});
  if(error){if(error.code==='42501')return reply({error:'Acesso negado.'},403);if(error.code==='22023')return reply({status:'conflito',motivo:'dados_invalidos',id:p.id});return reply({error:'Não confirmado. Tente novamente.'},503);}
  if(!data||data.id!==p.id||!['confirmado','conflito'].includes(data.status))return reply({error:'Não confirmado.'},503);
  if(data.status==='confirmado'){
    if(typeof data.reenvio!=='boolean')return reply({error:'Não confirmado.'},503);
    return reply({id:p.id,status:'confirmado',reenvio:data.reenvio});
  }
  if(!['identificador_reutilizado','registro_alterado_ou_excluido','plano_alterado','estoque_indisponivel','consumo_na_data','movimento_posterior'].includes(data.motivo))return reply({error:'Não confirmado.'},503);
  return reply({id:p.id,status:'conflito',motivo:data.motivo});
 }catch{return reply({error:'Não confirmado. Tente novamente.'},503);}
}
