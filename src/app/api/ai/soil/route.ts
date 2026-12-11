import {NextRequest,NextResponse} from 'next/server';
import {sameBrowserOrigin} from '@/lib/same-browser-origin';
import {createClient} from '@/lib/supabase/server';
import {normalizeSoilDraft,soilPayload} from '@/lib/soil-extraction';
export const runtime='nodejs';export const maxDuration=60;
const reply=(body:object,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'no-store'}});
const usage=new Map<string,{time:number,count:number}>();
export async function POST(req:NextRequest){
 try{
 if(!sameBrowserOrigin(req))return reply({error:'Origem inválida.'},403);
 if(Number(req.headers.get('content-length')||0)>4000000)return reply({error:'Limite de 3,5 MB por arquivo.'},413);
 const db=await createClient(),{data:{user}}=await db.auth.getUser();if(!user)return reply({error:'Entre novamente.'},401);
 const {data:farm,error}=await db.from('fazendas').select('id').eq('proprietario_id',user.id).order('criado_em').limit(1).maybeSingle();if(error||!farm)return reply({error:'Fazenda indisponível.'},403);
 if(!process.env.OPENAI_API_KEY)return reply({error:'IA não configurada.'},503);
 const form=await req.formData(),file=form.get('laudo');
 if(!(file instanceof File)||file.size<100||file.size>3500000||!['application/pdf','image/jpeg','image/png','image/webp'].includes(file.type))return reply({error:'Anexe PDF, JPG, PNG ou WebP até 3,5 MB.'},400);
 const b=Buffer.from(await file.arrayBuffer());
 const valid=file.type==='application/pdf'?b.subarray(0,5).toString()==='%PDF-':file.type==='image/jpeg'?b[0]===255&&b[1]===216:file.type==='image/png'?b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])):b.subarray(0,4).toString()==='RIFF'&&b.subarray(8,12).toString()==='WEBP';
 if(!valid)return reply({error:'Formato real do arquivo inválido.'},400);
 const now=Date.now();for(const [k,v] of usage)if(now-v.time>3600000)usage.delete(k);const u=usage.get(user.id);if(u&&u.count>=10)return reply({error:'Limite temporário de leituras.'},429);if(u)u.count++;else usage.set(user.id,{time:now,count:1});
 const upstream=await fetch('https://api.openai.com/v1/responses',{method:'POST',headers:{Authorization:'Bearer '+process.env.OPENAI_API_KEY,'Content-Type':'application/json'},body:JSON.stringify(soilPayload('data:'+file.type+';base64,'+b.toString('base64'),file.type,process.env.OPENAI_SOIL_MODEL||process.env.OPENAI_RECEIPT_MODEL||'gpt-4.1-mini')),signal:AbortSignal.timeout(45000)});
 if(!upstream.ok)return reply({error:'Não foi possível ler o laudo agora (HTTP '+upstream.status+'). Nenhum dado foi salvo.'},502);
 const out=await upstream.json(),raw=out.output?.flatMap((x:{content?:{type:string;text?:string}[]})=>x.content||[]).find((x:{type:string})=>x.type==='output_text')?.text;
 if(!raw||out.status==='incomplete')return reply({error:'Leitura incompleta. Separe as páginas ou use cadastro manual.'},422);
 const drafts=normalizeSoilDraft(JSON.parse(raw));if(!drafts.length)return reply({error:'Nenhuma amostra identificada.'},422);
 return reply({drafts});
 }catch{return reply({error:'Falha de leitura. Nenhum laudo foi salvo.'},500);}
}
