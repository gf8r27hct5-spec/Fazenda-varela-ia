import { NextRequest, NextResponse } from 'next/server';
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { createClient } from '@/lib/supabase/server';
import { revalidatePath } from 'next/cache';
import { receiptPayload, normalizeReceipt } from '@/lib/receipt-vision';
import { parseSaleDestination,type SaleDestination } from '@/lib/sale-cost-classification';
import { receiptIdentity, similarReceipt } from '@/lib/receipt-identity';
export const runtime='nodejs';
export const maxDuration=60;
const json=(body:object,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'no-store'}});
const norm=(s:string)=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
const validDate=(s:string)=>/^\d{4}-\d{2}-\d{2}$/.test(s)&&!isNaN(Date.parse(s+'T12:00:00Z'))&&new Date(s+'T12:00:00Z').toISOString().slice(0,10)===s;
const cents=(v:unknown)=>typeof v==='number'&&Number.isFinite(v)&&v>0&&v<=10000000?Math.round(v*100):0;
const uuid=(s:string)=>{const h=createHash('sha256').update(s).digest('hex');return h.slice(0,8)+'-'+h.slice(8,12)+'-4'+h.slice(13,16)+'-a'+h.slice(17,20)+'-'+h.slice(20,32)};
const signature=(farm:string,user:string,hash:string,expires:number)=>createHmac('sha256',process.env.OPENAI_API_KEY||'').update(JSON.stringify([farm,user,hash,expires])).digest('hex');
const centerNames={corte:'Corte',leite:'Leite',geral:'Despesas gerais'} as const;
type Center=keyof typeof centerNames;
const use=new Map<string,{start:number;count:number}>();
export async function POST(req:NextRequest){
 try{
  if(req.headers.get('origin')!==req.nextUrl.origin)return json({error:'Origem inválida.'},403);
  if(Number(req.headers.get('content-length')||0)>4000000)return json({error:'Imagem ou solicitação muito grande.'},413);
  const db=await createClient(),{data:{user}}=await db.auth.getUser();
  if(!user)return json({error:'Entre novamente.'},401);
  const {data:farm,error:farmError}=await db.from('fazendas').select('id').eq('proprietario_id',user.id).order('criado_em').limit(1).maybeSingle();
  if(farmError||!farm)return json({error:'Fazenda indisponível.'},403);
  if(!process.env.OPENAI_API_KEY)return json({error:'A IA de fotografia ainda não está configurada.'},503);
  if(req.headers.get('content-type')?.includes('multipart/form-data')){
   const form=await req.formData(),file=form.get('foto');
   if(!(file instanceof File)||file.size<100||file.size>3500000||!['image/jpeg','image/png','image/webp'].includes(file.type))return json({error:'Use uma foto JPG, PNG ou WebP de até 3,5 MB.'},400);
   const now=Date.now(),u=use.get(user.id);if(u&&now-u.start<3600000){if(u.count>=15)return json({error:'Limite temporário de leituras atingido.'},429);u.count++}else use.set(user.id,{start:now,count:1});
   const buffer=Buffer.from(await file.arrayBuffer()),hash=createHash('sha256').update(buffer).digest('hex');
   const {data:existing,error:lookup}=await db.from('transacoes').select('id').eq('fazenda_id',farm.id).eq('id',uuid(farm.id+':foto:'+hash+':0')).maybeSingle();
   if(lookup)return json({error:'Não foi possível verificar duplicidade.'},503);
   if(existing)return json({error:'Esta mesma imagem já foi registrada.'},409);
   const upstream=await fetch('https://api.openai.com/v1/responses',{method:'POST',headers:{Authorization:'Bearer '+process.env.OPENAI_API_KEY,'Content-Type':'application/json'},body:JSON.stringify(receiptPayload('data:'+file.type+';base64,'+buffer.toString('base64'),process.env.OPENAI_RECEIPT_MODEL||'gpt-4.1-mini')),signal:AbortSignal.timeout(40000)});
   if(!upstream.ok){
    const detail=await upstream.json().catch(()=>({})) as {error?:{code?:string;type?:string;param?:string}};
    const clean=(v:unknown)=>typeof v==='string'&&/^[a-zA-Z0-9_.\[\]-]{1,100}$/.test(v)?v:'desconhecido';
    const code=clean(detail.error?.code||detail.error?.type),param=clean(detail.error?.param);
    console.error('receipt_vision_upstream',{status:upstream.status,code,param});
    const reason=upstream.status===401?'A chave da API foi recusada.':upstream.status===403?'A API não autorizou este modelo ou operação.':upstream.status===429?(code==='insufficient_quota'?'A API está sem créditos ou atingiu o limite de gastos.':'Limite temporário de uso da API.'):upstream.status===400?'A API recusou o formato da imagem ou da solicitação.':upstream.status===404?'Modelo de leitura indisponível para esta chave.':'O serviço de leitura retornou um erro.';
    return json({error:reason+' (Diagnóstico '+upstream.status+' / '+code+(param!=='desconhecido'?' / '+param:'')+').'},502);
   }
   const response=await upstream.json();const output=response.output?.flatMap((x:{content?:{type:string;text?:string}[]})=>x.content||[]).find((x:{type:string})=>x.type==='output_text')?.text;
   if(!output)return json({error:'Foto sem leitura suficiente. Tire outra foto.'},422);
   const draft=normalizeReceipt(JSON.parse(output));if(!Array.isArray(draft.itens)||!draft.itens.length||draft.itens.length>40)return json({error:'Não foi possível extrair de 1 a 40 itens. Use o registro manual.'},422);
   const expires=now+1800000;
   return json({draft,hash,expires,token:signature(farm.id,user.id,hash,expires)});
  }
  const body=await req.json();if(body.confirmar!==true)return json({error:'Confirme explicitamente a compra.'},400);
  const {hash,expires,token,draft}=body;
  if(typeof hash!=='string'||!/^[a-f0-9]{64}$/.test(hash)||typeof expires!=='number'||expires<Date.now()||typeof token!=='string'||!/^[a-f0-9]{64}$/.test(token)||!timingSafeEqual(Buffer.from(token,'hex'),Buffer.from(signature(farm.id,user.id,hash,expires),'hex')))return json({error:'Prévia inválida ou expirada. Leia a foto novamente.'},409);
  if(!draft||typeof draft!=='object'||!Array.isArray(draft.itens)||!draft.itens.length||draft.itens.length>40)return json({error:'Itens inválidos.'},400);
  const {data:existing,error:check}=await db.from('transacoes').select('id').eq('fazenda_id',farm.id).eq('id',uuid(farm.id+':foto:'+hash+':0')).maybeSingle();
  if(check)return json({error:'Não foi possível verificar duplicidade.'},503);if(existing)return json({error:'Esta imagem já foi registrada.'},409);
  const date=String(draft.data||''),due=String(draft.vencimento||''),paid=String(draft.pagamento||''),status=String(draft.status||''),supplier=String(draft.fornecedor||'').trim();
  if(!validDate(date)||due&&!validDate(due)||paid&&!validDate(paid)||!['pago','pendente'].includes(status)||status==='pago'&&!paid||status==='pendente'&&paid||supplier.length>180||!supplier)return json({error:'Confira fornecedor, datas e situação do pagamento.'},400);
  const items=draft.itens.map((item:Record<string,unknown>)=>({descricao:String(item.descricao||'').trim(),categoria:String(item.categoria||'Outros').trim(),centro:String(item.centro||''),valor:cents(item.valor),destino:parseSaleDestination(item.destino_custo_venda),quantidade:item.quantidade,unidade:String(item.unidade||'').slice(0,40)}));
  if(items.some((i:{descricao:string;categoria:string;centro:string;valor:number;destino:SaleDestination|null})=>i.destino===null||!i.descricao||i.descricao.length>180||!i.categoria||i.categoria.length>100||!Object.hasOwn(centerNames,i.centro)||!i.valor)||items.reduce((a:number,i:{valor:number})=>a+i.valor,0)!==cents(draft.total))return json({error:'Revise os itens e faça a soma coincidir com o total da nota.'},422);
  const today=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Belem',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
  if(date>today||paid&&paid>today||due&&due<date)return json({error:'Confira as datas: compra e pagamento não podem estar no futuro; vencimento não pode anteceder a compra.'},422);
  const identity=receiptIdentity(supplier,date,draft.numero_documento);
  if(identity){const {data:duplicate,error}=await db.from('transacoes').select('id').eq('fazenda_id',farm.id).eq('nota_identidade',identity).maybeSingle();if(error)return json({error:'Não foi possível verificar a identidade da nota.'},503);if(duplicate)return json({error:'Já existe nota com este fornecedor, data e número de documento.'},409);}
  const candidates:{fornecedor_cliente:string|null;observacoes:string|null;valor:unknown}[]=[];
  for(let offset=0;offset<10000;offset+=500){const {data,error}=await db.from('transacoes').select('id,fornecedor_cliente,observacoes,valor').eq('fazenda_id',farm.id).eq('origem','foto').eq('data_competencia',date).order('id').range(offset,offset+499);if(error)return json({error:'Não foi possível consultar notas semelhantes.'},503);candidates.push(...(data||[]));if((data||[]).length<500)break;if(offset===9500)return json({error:'Muitas notas na mesma data; revise manualmente.'},503);}
  if(similarReceipt(candidates,supplier,cents(draft.total))&&body.duplicidadeRevisada!==true)return json({error:'Já existe uma nota do mesmo fornecedor, data e total. Confira o documento antes de continuar.',revisarDuplicidade:true},409);
  const {data:centers,error:ce}=await db.from('centros_custo').select('id,nome,ativo').eq('fazenda_id',farm.id);
  if(ce)return json({error:'Falha ao consultar centros de custo.'},503);
  const ids:Partial<Record<Center,string>>={};
  for(const key of new Set<Center>(items.map((i:{centro:Center})=>i.centro))){
   const names=key==='corte'?['corte','gado de corte','gado branco']:key==='leite'?['leite','gado de leite','gado leiteiro']:['geral','despesas gerais'];
   const matches=(centers||[]).filter(x=>x.ativo&&names.includes(norm(x.nome)));
   if(matches.length>1)return json({error:'Há centros de custo duplicados. Revise os cadastros.'},409);
   if(matches.length){ids[key]=matches[0].id;continue}
   const id=uuid(farm.id+':centro:'+key);
   const {error}=await db.from('centros_custo').upsert({id,fazenda_id:farm.id,nome:centerNames[key],ativo:true},{onConflict:'id',ignoreDuplicates:true});
   if(error)return json({error:'Falha ao preparar centro de custo.'},503);
   const {data:created}=await db.from('centros_custo').select('id').eq('fazenda_id',farm.id).eq('id',id).eq('ativo',true).maybeSingle();
   if(!created)return json({error:'Centro arquivado. Revise o cadastro.'},409);ids[key]=id;
  }
  const rows=items.map((i:{descricao:string;categoria:string;centro:Center;valor:number;quantidade:unknown;unidade:string;destino:SaleDestination},n:number)=>({id:uuid(farm.id+':foto:'+hash+':'+n),fazenda_id:farm.id,tipo:'despesa',descricao:i.descricao,categoria:i.categoria,valor:i.valor/100,centro_custo_id:ids[i.centro],data_competencia:date,data_vencimento:due||null,data_pagamento:paid||null,status,fornecedor_cliente:supplier,origem:'foto',destino_custo_venda:i.destino,nota_identidade:n===0?identity:null,observacoes:'Nota '+hash.slice(0,16)+(typeof i.quantidade==='number'&&Number.isFinite(i.quantidade)?' | '+i.quantidade+' '+i.unidade:'')}));
  const {error}=await db.from('transacoes').insert(rows);
  if(error)return json({error:error.code==='23505'?'Esta imagem ou identidade de nota já foi registrada.':'Não foi possível salvar os itens.'},409);
  revalidatePath('/painel');revalidatePath('/painel/financeiro');revalidatePath('/painel/registrar');
  return json({status:'confirmado',itens:rows.length,total:draft.total});
 }catch{return json({error:'Não foi possível concluir a operação. Confira a foto e tente novamente.'},400)}
}
