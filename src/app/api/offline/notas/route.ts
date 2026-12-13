import {NextRequest,NextResponse} from 'next/server';
import {createClient} from '@/lib/supabase/server';
import {sameBrowserOrigin} from '@/lib/same-browser-origin';
import {reviewFiscalSelection,validateFiscalKey} from '@/lib/fiscal-key';
export const dynamic='force-dynamic';
const reply=(body:object,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'private, no-store'}});
const uuid=(v:unknown):v is string=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const day=(v:unknown):v is string=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+'T00:00:00Z'))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;
export async function POST(req:NextRequest){
 try{
  if(!sameBrowserOrigin(req))return reply({error:'Origem inválida.'},403);
  // Keep disabled until the SQL migration and integrated QA are approved.
  if(process.env.OFFLINE_NOTE_SYNC_ENABLED!=='true')return reply({error:'Sincronização ainda não habilitada.'},503);
  if(Number(req.headers.get('content-length')||0)>100000)return reply({error:'Dados excedem o limite.'},413);
  const db=await createClient(),{data:{user},error:authError}=await db.auth.getUser();
  if(authError||!user)return reply({error:'Entre novamente.'},401);
  // Bound the actual streamed body, including requests without Content-Length.
  const reader=req.body?.getReader();if(!reader)return reply({error:'Dados inválidos.'},400);
  const decoder=new TextDecoder('utf-8',{fatal:true});let text='',bytes=0;
  try{while(true){const {done,value}=await reader.read();if(done)break;bytes+=value.byteLength;if(bytes>100000){await reader.cancel();return reply({error:'Dados excedem o limite.'},413);}text+=decoder.decode(value,{stream:true});}text+=decoder.decode();}catch{return reply({error:'Dados inválidos.'},400);}finally{reader.releaseLock();}
  let raw:unknown;try{raw=JSON.parse(text);}catch{return reply({error:'Dados inválidos.'},400);}
  if(!raw||typeof raw!=='object'||Array.isArray(raw))return reply({error:'Dados inválidos.'},400);
  const p=raw as Record<string,unknown>;
  if(!uuid(p.owner)||p.owner!==user.id||!uuid(p.farm))return reply({error:'Conta ou fazenda diferente.'},403);
  if(!uuid(p.id)||!p.documento||typeof p.documento!=='object'||Array.isArray(p.documento))return reply({error:'Dados inválidos.'},400);
  const d=p.documento as Record<string,unknown>;
  const str=(v:unknown,max:number):v is string=>typeof v==='string'&&v.trim().length>0&&v.length<=max;
  if(!str(d.fornecedor,180)||!(d.numero_documento===null||str(d.numero_documento,80))||!day(d.data_emissao)||!(d.vencimento===null||day(d.vencimento))||!(d.pagamento===null||day(d.pagamento))||!['com_chave','sem_chave'].includes(String(d.modo_fiscal))||!['pago','pendente'].includes(String(d.status))||!(d.chave===null||typeof d.chave==='string'&&/^[0-9]{6}[A-Z0-9]{12}[0-9]{26}$/.test(d.chave))||typeof d.total_centavos!=='number'||!Number.isSafeInteger(d.total_centavos)||d.total_centavos<1||d.total_centavos>1000000000||!Array.isArray(d.itens)||d.itens.length<1||d.itens.length>40)return reply({error:'Dados inválidos.'},400);
  const fiscal=reviewFiscalSelection(d.modo_fiscal,d.chave,d.data_emissao);
  if(!['valid','absent'].includes(fiscal.kind))return reply({error:'Identificação fiscal inválida.'},400);
  let review:({chave_comparada:string}|{nota_comparada_id:string})&{justificativa:string}|undefined;
  if(d.revisao!==undefined){
   if(!d.revisao||typeof d.revisao!=='object'||Array.isArray(d.revisao))return reply({error:'Revisão inválida.'},400);
   const r=d.revisao as Record<string,unknown>;
   if(typeof r.justificativa!=='string'||r.justificativa.trim().length<15||r.justificativa.length>500)return reply({error:'Revisão inválida.'},400);
   if(fiscal.kind==='valid'){
    if(typeof r.chave_comparada!=='string'||validateFiscalKey(r.chave_comparada)?.key!==r.chave_comparada||r.chave_comparada===d.chave||r.nota_comparada_id!==undefined)return reply({error:'Revisão inválida.'},400);
    review={chave_comparada:r.chave_comparada,justificativa:r.justificativa.trim()};
   }else{
    if(!uuid(r.nota_comparada_id)||r.chave_comparada!==undefined||typeof d.numero_documento!=='string'||!d.numero_documento.toUpperCase().replace(/[^A-Z0-9]/g,'').replace(/^0+/,'') )return reply({error:'Revisão inválida.'},400);
    review={nota_comparada_id:r.nota_comparada_id,justificativa:r.justificativa.trim()};
   }
  }
  const items=[];
  for(const raw of d.itens){
   if(!raw||typeof raw!=='object'||Array.isArray(raw))return reply({error:'Item inválido.'},400);
   const i=raw as Record<string,unknown>;
   if(!str(i.descricao,180)||!str(i.categoria,100)||!uuid(i.centro_custo_id)||!['venda','outra_receita','investimento','fora_venda'].includes(String(i.destino))||typeof i.valor_centavos!=='number'||!Number.isSafeInteger(i.valor_centavos)||i.valor_centavos<1||i.valor_centavos>1000000000||!(i.quantidade===null||typeof i.quantidade==='number'&&Number.isFinite(i.quantidade)&&i.quantidade>=0.000001&&i.quantidade<=1000000000&&Math.abs(i.quantidade*1000000-Math.round(i.quantidade*1000000))<0.00001)||!(i.quantidade===null?i.unidade===null:str(i.unidade,40)))return reply({error:'Item inválido.'},400);
   items.push({descricao:i.descricao,categoria:i.categoria,centro_custo_id:i.centro_custo_id,destino:i.destino,valor_centavos:i.valor_centavos,quantidade:i.quantidade,unidade:i.unidade});
  }
  if(items.reduce((s,i)=>s+(i.valor_centavos as number),0)!==d.total_centavos)return reply({error:'Total divergente.'},400);
  const payload={modo_fiscal:d.modo_fiscal,chave:d.chave,fornecedor:d.fornecedor,numero_documento:d.numero_documento,data_emissao:d.data_emissao,status:d.status,vencimento:d.vencimento,pagamento:d.pagamento,total_centavos:d.total_centavos,itens:items,...(review?{revisao:review}:{})};
  const {data,error}=await db.rpc('sincronizar_nota_offline',{p_fazenda:p.farm,p_operacao:p.id,p_dados:payload});
  if(error){if(error.code==='42501')return reply({error:'Acesso negado.'},403);if(error.code==='22023')return reply({status:'conflito',motivo:'dados_invalidos',id:p.id});return reply({error:'Não confirmado. Tente novamente.'},503);}
  if(!data||data.id!==p.id||!['confirmado','conflito'].includes(data.status))return reply({error:'Não confirmado.'},503);
  if(data.status==='confirmado'){
    if(typeof data.reenvio!=='boolean'||!uuid(data.nota_id))return reply({error:'Não confirmado.'},503);
    return reply({id:p.id,status:'confirmado',reenvio:data.reenvio,nota_id:data.nota_id});
  }
  if(!['identificador_reutilizado','registro_alterado_ou_excluido','centro_custo_indisponivel','despesa_semelhante','documento_semelhante'].includes(data.motivo))return reply({error:'Não confirmado.'},503);
  return reply({id:p.id,status:'conflito',motivo:data.motivo});
 }catch{return reply({error:'Não confirmado. Tente novamente.'},503);}
}
