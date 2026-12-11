import {observations,summarize} from '@/lib/herd-intelligence';
import {financeFacts} from '@/lib/finance-insights';
import type {createClient} from '@/lib/supabase/server';
type Db=Awaited<ReturnType<typeof createClient>>;
type Row=Record<string,unknown>;
export function quickIntent(question:string){
 const q=question.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().replace(/[?!.,]+$/,'').replace(/\s+/g,' ');
 if(/^(?:quantos (?:animais|bovinos|bois|gados|cabecas)(?: ativos)?(?: (?:eu )?tenho)?(?: (?:na fazenda|no rebanho))?|qual (?:e )?o total (?:de animais|do rebanho))$/.test(q))return 'herd';
 if(/^(?:quantos animais de corte(?: (?:eu )?tenho)?|quantas cabecas de corte(?: (?:eu )?tenho)?|quantos bovinos de corte(?: (?:eu )?tenho)?)$/.test(q))return 'beef';
 if(/^(?:qual (?:e )?o (?:meu )?gmd (?:real |atual |medido )?(?:do (?:plantel|rebanho)(?: de corte)?|da fazenda)|qual (?:e )?o ganho medio diario (?:do rebanho|do plantel de corte))$/.test(q))return 'gmd';
 if(/^(?:compare(?:m)?|comparar|compara) (?:os |meus |os meus |as |minhas |as minhas )?(?:gastos|despesas)(?: (?:deste|desse|do|neste) mes| (?:do mes )?atual)? (?:com|ao) (?:o |os |as )?(?:(?:gastos|despesas) (?:do|de) )?mes (?:anterior|passado)$/.test(q))return 'finance-compare';
 return null;
}
async function rows(db:Db,farmId:string,table:string,columns:string){const all:Row[]=[];for(let offset=0;offset<20000;offset+=500){const r=await db.from(table).select(columns).eq('fazenda_id',farmId).order('id').range(offset,offset+499);if(r.error)throw Error('Consulta indisponível');const batch=(r.data||[]) as unknown as Row[];all.push(...batch);if(batch.length<500)return all;}throw Error('Consulta acima do limite seguro');}
export async function quickAnswer(db:Db,farmId:string,question:string,today:string){
 const intent=quickIntent(question);if(!intent)return null;
 if(intent==='herd'||intent==='beef'){
  const query=db.from('animais').select('id',{count:'exact',head:true}).eq('fazenda_id',farmId).eq('status','ativo');
  const r=await (intent==='beef'?query.eq('sistema','corte'):query);
  if(r.error||r.count===null||!Number.isSafeInteger(r.count)||r.count<0)throw Error('Não foi possível contar os animais');
  return {answer:`Você tem ${r.count} animais ativos cadastrados${intent==='beef'?' no gado de corte':''}.`,metric:String(r.count),label:intent==='beef'?'Corte ativo':'Rebanho ativo'};
 }
 if(intent==='finance-compare'){
  const tx=await rows(db,farmId,'transacoes','id,tipo,valor,status,data_competencia');
  const c=financeFacts(tx,[],today,null,null).comparacao_mes_ate_hoje;
  const money=(v:number)=>v.toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
  const day=(v:string)=>v.split('-').reverse().join('/');
  const lines=['Comparação das despesas registradas por competência, incluindo pagas e pendentes, sem canceladas.',
   'Mês atual ('+day(c.inicio_atual)+' a '+day(c.fim_atual)+'): '+money(c.despesas_atual)+'; '+c.lancamentos_atual+' lançamento(s).',
   'Mês anterior ('+day(c.inicio_anterior)+' a '+day(c.fim_anterior)+'): '+money(c.despesas_anterior_mesmo_dia)+'; '+c.lancamentos_anterior+' lançamento(s).'];
  if(!c.lancamentos_atual||!c.lancamentos_anterior)lines.push('Há período sem despesas registradas; isso não comprova ausência de gastos.');
  if(c.variacao_percentual===null)lines.push('Não há base positiva no período anterior para calcular a variação percentual.');
  else if(c.diferenca_reais===0)lines.push('Os valores registrados são iguais nos dois períodos.');
  else lines.push((c.diferenca_reais>0?'Aumento':'Redução')+' de '+money(Math.abs(c.diferenca_reais))+' ('+Math.abs(c.variacao_percentual).toLocaleString('pt-BR',{maximumFractionDigits:2})+'%).');
  lines.push('O mês anterior completo totalizou '+money(c.despesas_anterior_mes_completo)+'. Estes totais não representam saldo bancário.');
  return {answer:lines.join('\n')};
 }
 const [animals,weights]=await Promise.all([rows(db,farmId,'animais','id,identificacao,lote_id,sistema,status,data_entrada,valor_compra'),rows(db,farmId,'pesagens','id,animal_id,data_pesagem,peso_kg')]);
 const m=summarize(observations(animals,weights,today));
 if(m.gmd===null)return {answer:`Não há pesagens individuais recentes e comparáveis suficientes para calcular o GMD do plantel de corte. ${m.paired} de ${m.heads} animais têm pares válidos. Consulte Inteligência Pecuária para conferir a cobertura.`};
 const value=m.gmd.toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:3});
 return {answer:`O GMD observado é ${value} kg por dia, com ${m.paired} de ${m.heads} animais de corte pareados. É a média dos animais com dados válidos, não uma previsão de desempenho do plantel completo. Consulte Inteligência Pecuária para conferir os lotes.`,metric:value+' kg/dia',label:'GMD observado'};
}
