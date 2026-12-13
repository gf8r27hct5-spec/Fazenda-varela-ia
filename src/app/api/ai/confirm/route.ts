import { NextRequest, NextResponse } from 'next/server';
import { aiContext, prepare } from '@/lib/ai-register';
import { vocabularyIssues } from '@/lib/ai-vocabulary';
import { revalidatePath } from 'next/cache';
export const runtime='nodejs';
const json=(body:object,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'no-store'}});
export async function POST(request:NextRequest){
 try{
  if(request.headers.get('origin')!==request.nextUrl.origin)return json({error:'Origem inválida.'},403);
  if(Number(request.headers.get('content-length')||0)>7000)return json({error:'Prévia muito longa.'},413);
  const ctx=await aiContext();
  const reader=request.body?.getReader();if(!reader)return json({error:'Dados inválidos.'},400);
  const decoder=new TextDecoder('utf-8',{fatal:true});let raw='',bytes=0;
  try{while(true){const {done,value}=await reader.read();if(done)break;bytes+=value.byteLength;if(bytes>7000){await reader.cancel();return json({error:'Prévia muito longa.'},413);}raw+=decoder.decode(value,{stream:true});}raw+=decoder.decode();}catch{return json({error:'Dados inválidos.'},400);}finally{reader.releaseLock();}
  let body;try{body=JSON.parse(raw);}catch{return json({error:'Dados inválidos.'},400);}
  if(!body||typeof body!=='object'||Array.isArray(body))return json({error:'Dados inválidos.'},400);
  const id=body.id;
  if(typeof id!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id))return json({error:'Rascunho inválido.'},400);
  const {data:draft,error:readError}=await ctx.db.from('registros_ia').select('id,resultado,estado,criado_em,texto_original').eq('id',id).eq('fazenda_id',ctx.farm.id).eq('usuario_id',ctx.user.id).maybeSingle();
  if(readError||!draft||draft.estado!=='pendente'||Date.now()-Date.parse(draft.criado_em)>86400000)return json({error:'Rascunho indisponível ou expirado.'},409);
  if(body.action==='cancelar'){
   const {error}=await ctx.db.rpc('finalizar_registro_ia',{p_id:id,p_acao:'cancelar',p_dados:{}});
   return error?json({error:'Não foi possível cancelar.'},409):json({status:'cancelado'});
  }
  if(body.action!=='confirmar')return json({error:'Ação inválida.'},400);
  const fields=body.fields||draft.resultado;
  if(!fields||typeof fields!=='object'||Array.isArray(fields)||!draft.resultado||typeof draft.resultado!=='object')return json({error:'Prévia inválida.'},400);
  if(fields.tipo!==draft.resultado.tipo)return json({error:'Para mudar o tipo de operação, escreva uma nova frase.'},400);
  const checked=prepare(fields,ctx);
  const issues=vocabularyIssues(draft.texto_original,checked.fields,ctx.animals.filter(x=>x.sistema==='leite').map(x=>x.nome||''));
  if(issues.length)return json({error:issues[0],...checked,warnings:[...checked.warnings,...issues],canConfirm:false},422);
  if(!checked.canConfirm)return json({error:'Revise os campos indicados antes de confirmar.',...checked},422);
  if(['venda','abate','morte'].includes(checked.fields.tipo)&&body.critical!==true)return json({error:'Confirme expressamente a saída do animal.'},422);
  const expense=['despesa','conta_pagar','estoque_entrada'].includes(checked.fields.tipo);
  const destination=body.destination??'revisar';
  if(expense&&!['venda','outra_receita','investimento','fora_venda','revisar'].includes(destination))return json({error:'Destino do custo inválido.'},422);
  checked.record.destino_custo_venda=expense?destination:'revisar';
  const {data,error}=await ctx.db.rpc('finalizar_registro_ia',{p_id:id,p_acao:'confirmar',p_dados:checked.record});
  if(error){
   if(error.code==='23505'&&['Possível duplicidade com documento fiscal','Possível duplicidade com despesa manual'].includes(error.message))return json({error:'Possível compra duplicada. Confira os lançamentos existentes no financeiro e em Conferência de duplicidades antes de tentar novamente. Nenhuma alteração foi gravada.',code:'compra_semelhante'},409);
   if(error.code==='22023'&&error.message==='Saída bloqueada: carência sanitária vigente ou incompleta')return json({error:'Venda ou abate bloqueado por carência sanitária vigente ou incompleta. Confira a ficha do animal. Nenhuma saída foi registrada.',code:'carencia'},409);
   return json({error:error.message.includes('já finalizado')?'Este registro já foi confirmado ou cancelado.':'Não foi possível salvar. Revise dados, vínculos e data.'},409);
  }
  if(typeof data!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(data))return json({error:'Não foi possível confirmar o retorno. Consulte o histórico antes de reenviar.'},503);
  for(const path of ['/painel','/painel/financeiro','/painel/rebanho','/painel/pesagens','/painel/sanidade','/painel/leite','/painel/estoque','/painel/registrar'])revalidatePath(path);
  if(checked.record.animal_id)revalidatePath(`/animais/${checked.record.animal_id}`);
  if(checked.record.lote_id)revalidatePath(`/lotes/${checked.record.lote_id}`);
  return json({status:'confirmado',operationId:data});
 }catch(error){return json({error:error instanceof Error?error.message:'Não foi possível concluir.'},400)}
}
