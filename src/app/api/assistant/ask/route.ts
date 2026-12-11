import { NextRequest, NextResponse } from 'next/server';
import {sameBrowserOrigin} from '@/lib/same-browser-origin';
import { createClient } from '@/lib/supabase/server';
import type {Turn} from '@/lib/farm-conversation';
import {farmAgent} from '@/lib/farm-agent';
import {quickAnswer} from '@/lib/assistant-quick';
import {brazilToday} from '@/lib/corte';
export const runtime='nodejs';
export const maxDuration=60;
export async function POST(request:NextRequest){
 try{
  if(!sameBrowserOrigin(request))return NextResponse.json({error:'Origem inválida.'},{status:403});
  const db=await createClient(),{data:{user}}=await db.auth.getUser();
  if(!user)return NextResponse.json({error:'Entre na sua conta para consultar a fazenda.'},{status:401});
  const body=await request.json(),question=body?.question;
  if(typeof question!=='string'||question.trim().length<1||question.length>1200)return NextResponse.json({error:'Escreva uma mensagem de até 1.200 caracteres.'},{status:400});
  const history:Turn[]=Array.isArray(body.history)?body.history.slice(-24).filter((t:unknown):t is Turn=>!!t&&typeof t==='object'&&['user','assistant'].includes((t as Turn).role)&&typeof (t as Turn).text==='string'&&(t as Turn).text.length<=1200):[];
  const {data:farm,error}=await db.from('fazendas').select('id').eq('proprietario_id',user.id).order('criado_em').limit(1).maybeSingle();
  if(error||!farm)return NextResponse.json({error:'Fazenda indisponível para esta conta.'},{status:403});
  const start=performance.now();
  const direct=await quickAnswer(db,farm.id,question.trim(),brazilToday());
  if(!direct&&!process.env.OPENAI_API_KEY)return NextResponse.json({error:'A IA de conversa não está configurada no servidor. As consultas diretas de rebanho continuam disponíveis.'},{status:503});
  const result=direct??await farmAgent(db,farm.id,question.trim(),history);
  return NextResponse.json(result,{headers:{'Cache-Control':'no-store','Server-Timing':(direct?'direct':'model')+';dur='+Math.round(performance.now()-start)}});
 }catch(e){console.error('Assistente: consulta falhou',e instanceof Error?e.message:'erro');return NextResponse.json({error:'Não foi possível consultar os dados agora. Tente novamente.'},{status:500});}
}
