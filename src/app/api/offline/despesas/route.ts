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
  if(process.env.OFFLINE_EXPENSE_SYNC_ENABLED!=='true')return reply({error:'Sincronização ainda não habilitada.'},503);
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
  const str=(v:unknown,max:number):v is string=>typeof v==='string'&&v.trim().length>0&&v.length<=max;
  const optional=(v:unknown,max:number)=>v===null||str(v,max);
  const optionalDay=(v:unknown)=>v===null||day(v);
  if(!uuid(p.id)||p.tipo!=='despesa'||!str(p.descricao,180)||!str(p.categoria,120)||typeof p.valor_centavos!=='number'||!Number.isSafeInteger(p.valor_centavos)||p.valor_centavos<1||p.valor_centavos>10000000000||!day(p.data_competencia)||!optionalDay(p.data_vencimento)||!optionalDay(p.data_pagamento)||!optional(p.fornecedor_cliente,180)||!(p.centro_custo_id===null||uuid(p.centro_custo_id))||!['pago','pendente'].includes(String(p.status))||p.status==='pendente'&&(p.data_vencimento===null||p.data_pagamento!==null)||!['venda','outra_receita','investimento','fora_venda','revisar'].includes(String(p.destino_custo_venda)))return reply({error:'Dados inválidos.'},400);
  const payload={tipo:'despesa',descricao:p.descricao,categoria:p.categoria,valor_centavos:p.valor_centavos,data_competencia:p.data_competencia,data_vencimento:p.data_vencimento,data_pagamento:p.data_pagamento,status:p.status,fornecedor_cliente:p.fornecedor_cliente,centro_custo_id:p.centro_custo_id,destino_custo_venda:p.destino_custo_venda};
  const {data,error}=await db.rpc('sincronizar_despesa_offline',{p_fazenda:p.farm,p_operacao:p.id,p_dados:payload});
  if(error){if(error.code==='42501')return reply({error:'Acesso negado.'},403);if(error.code==='23505')return reply({status:'conflito',motivo:'despesa_semelhante',id:p.id});if(error.code==='22023')return reply({status:'conflito',motivo:'dados_invalidos',id:p.id});return reply({error:'Não confirmado. Tente novamente.'},503);}
  if(!data||data.id!==p.id||!['confirmado','conflito'].includes(data.status))return reply({error:'Não confirmado.'},503);
  if(data.status==='confirmado'){
    if(typeof data.reenvio!=='boolean')return reply({error:'Não confirmado.'},503);
    return reply({id:p.id,status:'confirmado',reenvio:data.reenvio});
  }
  if(!['identificador_reutilizado','registro_alterado_ou_excluido','centro_custo_indisponivel','despesa_semelhante'].includes(data.motivo))return reply({error:'Não confirmado.'},503);
  return reply({id:p.id,status:'conflito',motivo:data.motivo});
 }catch{return reply({error:'Não confirmado. Tente novamente.'},503);}
}
