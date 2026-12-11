import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import ts from 'typescript';
const key=process.env.OPENAI_API_KEY;
if(!key){console.error('ASSISTANT_LIVE_QA missing_key');process.exit(1)}
const modules=new Map();
function load(path){
 if(modules.has(path))return modules.get(path).exports;
 const mod={exports:{}};modules.set(path,mod);
 const code=ts.transpileModule(readFileSync(path,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 new Function('require','module','exports',code)(name=>{
  if(name==='@/lib/farm-alerts')return {getFarmAlerts:async()=>({alerts:[]})};
  if(name==='@/lib/supabase/server')return {};
  const base=name.startsWith('@/')?resolve('src',name.slice(2)):name.startsWith('.')?resolve(dirname(path),name):null;
  if(!base)throw Error('Unexpected dependency: '+name);
  const next=[base,base+'.ts',base+'/index.ts'].find(p=>existsSync(p)&&p.endsWith('.ts'));
  if(!next)throw Error('Missing dependency: '+name);return load(next);
 },mod,mod.exports);return mod.exports;
}
const headers={Authorization:'Bearer '+key,'Content-Type':'application/json'};
const record=(name,start)=>console.log('ASSISTANT_LIVE_QA '+name+'_ms='+Math.round(performance.now()-start));
try{
 const {conversationalAnswer}=load(resolve('src/lib/farm-conversation.ts'));
 const farm='qa-synthetic-only',data={animais:[{id:'a',identificacao:'QA205',sistema:'corte',status:'ativo',lote_id:'l',peso_atual:293,peso_entrada:293,data_entrada:'2026-11-01'}],lotes:[{id:'l',nome:'Lote de teste',sistema:'corte',peso_meta:390}],pesagens:[{animal_id:'a',lote_id:'l',data_pesagem:'2026-11-01',peso_kg:293}],transacoes:[]};
 const db={from(table){return {select(){return this},eq(k,v){assert.equal(k,'fazenda_id');assert.equal(v,farm);return this},order(){return this},range(){return Promise.resolve({data:data[table]||[],error:null})},limit(){return Promise.resolve({data:data[table]||[],error:null})}}}};
 const before=performance.now();
 const reply=await conversationalAnswer(db,farm,'Qual o último peso registrado do brinco QA205?',[]);
 assert.match(reply.answer,/293/,'The real model must report the known synthetic weight');record('conversation',before);
 const {farmAgent}=load(resolve('src/lib/farm-agent.ts'));
 const conversationalStart=performance.now();
 const trace=e=>console.log('FARM_AGENT_TRACE '+JSON.stringify(e));
 const initial=await farmAgent(db,farm,'Quero avaliar se fazer a minha própria ração vale a pena. O que devo comparar?',[],undefined,fetch,trace);
 assert.ok(initial.answer.length>40&&!/não consegui concluir/i.test(initial.answer),'Natural advice should not fail');
 const follow=await farmAgent(db,farm,'Meio por cento do peso vivo.',[{role:'user',text:'São 40 animais de 400 kg, concentrado de R$ 2/kg por 30 dias. Quero saber consumo diário do lote e custo no período.'},{role:'assistant',text:'Qual percentual do peso vivo pretende fornecer?'}],undefined,fetch,trace);
 assert.match(follow.answer,/\b80\b/);assert.match(follow.answer,/4[.\s]?800/);record('consultor_contextual',conversationalStart);
 const pasture=await farmAgent(db,farm,'Qual piquete está mais tempo sem animal?',[],undefined,fetch,trace);
 assert.match(pasture.answer,/piquet/i);assert.match(pasture.answer,/não|nenhum|sem/i);
 console.log('FARM_AGENT_PASTURE_LIVE_QA PASS no records, no invented rest');
 const actual=await farmAgent(db,farm,'Qual o último peso registrado do brinco QA205?',[]);
 assert.match(actual.answer,/293/);
 console.log('FARM_AGENT_LIVE_QA PASS natural advice, contextual scenario and scoped actual data');
 const voiceStart=performance.now();
 const speech=await fetch('https://api.openai.com/v1/audio/speech',{method:'POST',headers,body:JSON.stringify({model:'gpt-4o-mini-tts',voice:'coral',input:'O lote de teste tem vinte animais.',response_format:'mp3',instructions:'Fale em português brasileiro de forma clara.'}),signal:AbortSignal.timeout(30000)});
 assert.ok(speech.ok,'TTS HTTP '+speech.status);const audio=await speech.arrayBuffer();assert.ok(audio.byteLength>1000);record('speech',voiceStart);
 const transcribeStart=performance.now(),body=new FormData();body.set('file',new Blob([audio],{type:'audio/mpeg'}),'teste.mp3');body.set('model','gpt-4o-mini-transcribe');body.set('language','pt');
 const transcript=await fetch('https://api.openai.com/v1/audio/transcriptions',{method:'POST',headers:{Authorization:'Bearer '+key},body,signal:AbortSignal.timeout(30000)});
 assert.ok(transcript.ok,'Transcription HTTP '+transcript.status);const result=await transcript.json();assert.match(String(result.text).toLowerCase(),/(vinte|20)/);assert.match(String(result.text).toLowerCase(),/animais/);record('transcription',transcribeStart);
 console.log('ASSISTANT_LIVE_QA PASS conversation speech transcription (synthetic data only)');
}catch(e){console.error('ASSISTANT_LIVE_QA FAILED',e instanceof Error?e.message:'unknown');process.exitCode=1;}
