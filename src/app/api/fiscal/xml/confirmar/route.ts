import {NextRequest,NextResponse} from 'next/server';
import {createHash} from 'node:crypto';
import {revalidatePath} from 'next/cache';
import {createClient} from '@/lib/supabase/server';
import {validateXmlConfirmation,type XmlConfirmation} from '@/lib/fiscal-xml-confirm';
import {receiptIdentity,similarReceipt} from '@/lib/receipt-identity';
export const runtime='nodejs';
const reply=(body:object,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'no-store'}});
const aliases={corte:['corte','gado de corte','gado branco'],leite:['leite','gado de leite','gado leiteiro'],geral:['geral','despesas gerais']};
const norm=(s:string)=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
export async function POST(req:NextRequest){
 if(req.headers.get('origin')!==req.nextUrl.origin)return reply({error:'Origem inválida.'},403);
 if(process.env.FISCAL_DOCUMENTS_ENABLED!=='true')return reply({error:'Central fiscal ainda indisponível.'},503);
 const db=await createClient(),{data:{user}}=await db.auth.getUser();
 if(!user)return reply({error:'Entre novamente.'},401);
 const {data:farm,error:farmError}=await db.from('fazendas').select('id').order('criado_em').limit(1).maybeSingle();
 if(farmError||!farm)return reply({error:'Fazenda indisponível.'},403);
 const {data:owner,error:ownerError}=await db.from('fazendas').select('id').eq('id',farm.id).eq('proprietario_id',user.id).maybeSingle();
 if(ownerError||!owner)return reply({error:'Somente o proprietário pode confirmar a nota.'},403);
 let d:XmlConfirmation;
 try{
  if(Number(req.headers.get('content-length')||0)>100000)return reply({error:'Solicitação muito grande.'},413);
  const body=await req.text();if(Buffer.byteLength(body,'utf8')>100000)return reply({error:'Solicitação muito grande.'},413);
  const today=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Belem',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
  d=validateXmlConfirmation(JSON.parse(body),today);
 }catch(e){return reply({error:e instanceof Error?e.message:'Dados inválidos.'},422)}
 try{
  const {data:duplicate,error:check}=await db.from('notas_fiscais').select('id').eq('fazenda_id',farm.id).eq('chave_fiscal',d.key).maybeSingle();
  if(check)return reply({error:'Central fiscal indisponível. Consulte o histórico.'},503);
  if(duplicate)return reply({error:'Chave fiscal já registrada.'},409);
  const identity=receiptIdentity(d.supplier,d.emission,d.number);
  if(identity){const {data:existing,error}=await db.from('transacoes').select('id').eq('fazenda_id',farm.id).eq('nota_identidade',identity).maybeSingle();if(error)return reply({error:'Não foi possível verificar identidade.'},503);if(existing)return reply({error:'Documento já registrado.'},409)}
  const candidates:{fornecedor_cliente:string|null;observacoes:string|null;valor:unknown}[]=[];
  for(let offset=0;offset<10000;offset+=500){const {data,error}=await db.from('transacoes').select('id,fornecedor_cliente,observacoes,valor').eq('fazenda_id',farm.id).in('origem',['foto','importacao']).eq('data_competencia',d.emission).order('id').range(offset,offset+499);if(error)return reply({error:'Falha na conferência de notas semelhantes.'},503);candidates.push(...(data||[]));if((data||[]).length<500)break;if(offset===9500)return reply({error:'Muitas notas na data; revise manualmente.'},503)}
  if(similarReceipt(candidates,d.supplier,d.totalCents)&&!d.duplicateReviewed)return reply({error:'Há uma compra com fornecedor, data e total semelhantes. Confira antes de confirmar.',revisarDuplicidade:true},409);
  const {data:centers,error:ce}=await db.from('centros_custo').select('id,nome,ativo').eq('fazenda_id',farm.id);
  if(ce)return reply({error:'Falha ao consultar centros de custo.'},503);
  const items=[];
  for(const i of d.items){const matches=(centers||[]).filter(x=>x.ativo&&aliases[i.centro].includes(norm(x.nome)));if(matches.length!==1)return reply({error:'Cadastre um único centro ativo para '+i.centro+'.'},409);const {centro:_,...rest}=i;void _;items.push({...rest,centro_custo_id:matches[0].id})}
  const hash=createHash('sha256').update('xml-key:'+d.key).digest('hex');
  const {data:notaId,error}=await db.rpc('registrar_nota_fiscal',{p_fazenda:farm.id,p_chave:d.key,p_hash:hash,p_identidade:identity,p_fornecedor:d.supplier,p_numero:d.number,p_data:d.emission,p_vencimento:d.due,p_pagamento:d.paid,p_status:d.status,p_total:d.totalCents,p_itens:items,p_origem:'xml'});
  if(error)return reply({error:error.code==='23505'?'Chave ou identidade já registrada.':'Não foi possível confirmar o registro. Consulte o histórico antes de repetir.'},error.code==='23505'?409:503);
  if(typeof notaId!=='string')return reply({error:'Confirmação indisponível. Consulte o histórico.'},503);
  for(const path of ['/painel','/painel/financeiro','/painel/notas','/painel/registrar'])revalidatePath(path);
  return reply({notaId,itens:items.length,total:d.totalCents/100});
 }catch{return reply({error:'Confirmação indisponível. Consulte o financeiro antes de repetir.'},503)}
}
