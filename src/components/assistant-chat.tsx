'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Icon } from '@/components/icons';
type Message={role:'user'|'assistant';text:string;metric?:string;label?:string;voiceOnly?:boolean};
type ReplyMode='auto'|'text'|'voice'|'both';
const validMode=(v:unknown):v is ReplyMode=>['auto','text','voice','both'].includes(String(v));
const suggestions=['Quanto gastei neste mês, por atividade?','Quais despesas vencem nos próximos 7 dias?','Onde posso economizar com base nos gastos registrados?','Compare meus gastos com o mês anterior','Quanto produziu o tanque este mês?','Quais itens do estoque estão baixos?','Qual lote está mais longe da meta?'];
export function AssistantChat({storageKey}:{storageKey:string}){
 const key=`fazenda-assistant:${storageKey}`;
 const [messages,setMessages]=useState<Message[]>([]),[text,setText]=useState(''),[busy,setBusy]=useState(false),[recording,setRecording]=useState(false),[note,setNote]=useState('');
 const recorder=useRef<MediaRecorder|null>(null),chunks=useRef<Blob[]>([]),end=useRef<HTMLDivElement>(null);
 const [ready,setReady]=useState(false),[remember,setRemember]=useState(false);
 const [mode,setMode]=useState<ReplyMode>('auto'),[playing,setPlaying]=useState<number|null>(null),[audioReady,setAudioReady]=useState<number|null>(null),[preparing,setPreparing]=useState<number|null>(null);
 const history=useRef<Message[]>([]),busyRef=useRef(false),modeRef=useRef<ReplyMode>('auto');
 const voiceContext=useRef<AudioContext|null>(null),voiceSource=useRef<AudioBufferSourceNode|null>(null),voiceBuffers=useRef<Map<number,AudioBuffer>>(new Map());
 const voiceRequest=useRef<AbortController|null>(null),playbackGeneration=useRef(0),playingIndex=useRef<number|null>(null);
 const voiceChannel=useRef<BroadcastChannel|null>(null);
 useEffect(()=>{try{const keep=localStorage.getItem(key+':remember')==='true';setRemember(keep);const saved=JSON.parse((keep?localStorage.getItem(key+':history'):sessionStorage.getItem(key))||'[]');if(Array.isArray(saved)){const valid=saved.filter(x=>x&&['user','assistant'].includes(x.role)&&typeof x.text==='string').slice(-60);setMessages(valid);history.current=valid}const stored=localStorage.getItem(key+':mode');const savedMode=validMode(stored)?stored:localStorage.getItem(key+':audio')==='true'?'both':'auto';setMode(savedMode);modeRef.current=savedMode}catch{}finally{setReady(true)}},[key]);
 useEffect(()=>{if(!ready)return;history.current=messages;try{const serialized=JSON.stringify(messages.slice(-60));sessionStorage.setItem(key,serialized);if(remember)localStorage.setItem(key+':history',serialized);else localStorage.removeItem(key+':history')}catch{};end.current?.scrollIntoView({behavior:'smooth',block:'nearest'})},[messages,key,ready,remember]);
 useEffect(()=>()=>{playbackGeneration.current++;voiceRequest.current?.abort();recorder.current?.stream?.getTracks().forEach(t=>t.stop());try{voiceSource.current?.stop()}catch{};if('speechSynthesis' in window)window.speechSynthesis.cancel();void voiceContext.current?.close()},[]);
 useEffect(()=>{
  const channel=typeof BroadcastChannel==='undefined'?null:new BroadcastChannel('fazenda-assistant-voice');
  voiceChannel.current=channel;
  if(channel)channel.onmessage=()=>stopAudio();
  const onVisibility=()=>{if(document.hidden)stopAudio()};
  document.addEventListener('visibilitychange',onVisibility);
  window.addEventListener('pagehide',stopAudio);
  return()=>{document.removeEventListener('visibilitychange',onVisibility);window.removeEventListener('pagehide',stopAudio);channel?.close();voiceChannel.current=null};
 },[]);
 // O iPhone só libera áudio após um toque. Desbloqueamos o contexto no toque do microfone,
 // antes das chamadas assíncronas de transcrição, consulta e síntese de voz.
 function unlockVoice(){try{const context=voiceContext.current?.state==='closed'?new AudioContext():voiceContext.current??new AudioContext();voiceContext.current=context;void context.resume().catch(()=>{});const silent=context.createBufferSource();silent.buffer=context.createBuffer(1,1,context.sampleRate);silent.connect(context.destination);silent.start()}catch{}}
 function stopAudio(){playbackGeneration.current++;voiceRequest.current?.abort();voiceRequest.current=null;const source=voiceSource.current;voiceSource.current=null;try{source?.stop()}catch{};if('speechSynthesis' in window)window.speechSynthesis.cancel();playingIndex.current=null;setPlaying(null);setPreparing(null)}
 function chooseMode(next:ReplyMode){if(!ready)return;if(next!=='text')unlockVoice();modeRef.current=next;setMode(next);try{localStorage.setItem(key+':mode',next)}catch{};if(next==='text')stopAudio()}
 async function speak(value:string,index:number){
  if(playingIndex.current===index){stopAudio();return}
  unlockVoice();stopAudio();
  voiceChannel.current?.postMessage('stop');
  const generation=playbackGeneration.current;
  setPreparing(index);setNote('Preparando a resposta em áudio…');
  try{
   const context=voiceContext.current;if(!context)throw new Error('Áudio indisponível neste navegador.');
   let buffer=voiceBuffers.current.get(index);
   if(!buffer){
    const controller=new AbortController();voiceRequest.current=controller;
    const response=await fetch('/api/assistant/speech',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text:value}),signal:controller.signal});
    if(!response.ok){const result=await response.json();throw new Error(result.error||'Não foi possível gerar a voz.')}
    const bytes=await response.arrayBuffer();if(generation!==playbackGeneration.current)return;
    buffer=await context.decodeAudioData(bytes);if(generation!==playbackGeneration.current)return;
    voiceBuffers.current.set(index,buffer);
   }
   voiceRequest.current=null;if(generation!==playbackGeneration.current)return;
   setAudioReady(index);
   if(context.state!=='running'){setNote('Toque em “Ouvir resposta” para liberar o áudio no iPhone.');return}
   const source=context.createBufferSource();source.buffer=buffer;source.connect(context.destination);
   source.onended=()=>{if(voiceSource.current===source&&generation===playbackGeneration.current){voiceSource.current=null;playingIndex.current=null;setPlaying(null)}};
   voiceSource.current=source;playingIndex.current=index;source.start();setPlaying(index);setNote('');
  }catch(e){if(generation!==playbackGeneration.current)return;setNote(e instanceof Error&&e.name!=='AbortError'?e.message:'Não foi possível reproduzir o áudio.')}
  finally{if(generation===playbackGeneration.current)setPreparing(null)}
 }
 async function ask(value:string,byVoice=false){const question=value.trim();if(!ready||!question||busyRef.current||recording)return;if(question.length>1200){setNote('A pergunta deve ter até 1.200 caracteres. Encurte a transcrição ou o texto.');return}unlockVoice();stopAudio();const previous=history.current.slice(-24),index=history.current.length+1;busyRef.current=true;setText('');setNote('');setBusy(true);const pending:Message[]=[...history.current,{role:'user',text:question}];history.current=pending;setMessages(pending);try{
  const response=await fetch('/api/assistant/ask',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({question,history:previous})});const result=await response.json();if(!response.ok)throw new Error(result.error||'Não foi possível consultar.');
  if(typeof result.answer!=='string'||!result.answer.trim())throw new Error('Resposta vazia. Tente novamente.');const reply:Message={role:'assistant',text:result.answer,metric:result.metric,label:result.label,voiceOnly:modeRef.current==='voice'};history.current=[...pending,reply];setMessages(history.current);
  if(modeRef.current==='both'||modeRef.current==='voice'||modeRef.current==='auto'&&byVoice)void speak(result.answer,index);
 }catch(e){history.current=[...pending,{role:'assistant',text:e instanceof Error?e.message:'Não foi possível consultar.'}];setMessages(history.current)}finally{busyRef.current=false;setBusy(false)}}
 async function transcribe(file:File){if(file.size<100||file.size>12_000_000){setNote('Áudio inválido ou longo demais.');return}busyRef.current=true;setBusy(true);setNote('Transcrevendo sua pergunta…');try{const body=new FormData();body.set('audio',file);const response=await fetch('/api/ai/transcribe',{method:'POST',body});const result=await response.json();if(!response.ok)throw new Error(result.error||'Falha na transcrição.');const transcript=String(result.text||'').trim();setText(transcript);setNote(modeRef.current!=='text'?'Pergunta transcrita. Consultando a fazenda…':'Confira a transcrição e toque em Perguntar.');busyRef.current=false;setBusy(false);if(modeRef.current!=='text'&&transcript)void ask(transcript,true)}catch(e){setNote(e instanceof Error?e.message:'Falha na transcrição.');busyRef.current=false;setBusy(false)}}
 function clear(){stopAudio();voiceBuffers.current.clear();setAudioReady(null);history.current=[];setMessages([]);try{sessionStorage.removeItem(key);localStorage.removeItem(key+':history')}catch{}}
 async function toggleMic(){if(!ready)return;unlockVoice();stopAudio();if(recording){recorder.current?.stop();setRecording(false);return}if(!navigator.mediaDevices?.getUserMedia||typeof MediaRecorder==='undefined'){setNote('Use o ditado do teclado ou digite sua pergunta.');return}try{const stream=await navigator.mediaDevices.getUserMedia({audio:true});const format=['audio/mp4','audio/webm','audio/ogg'].find(x=>MediaRecorder.isTypeSupported(x));const rec=new MediaRecorder(stream,format?{mimeType:format}:undefined);recorder.current=rec;chunks.current=[];rec.ondataavailable=e=>{if(e.data.size)chunks.current.push(e.data)};rec.onstop=()=>{stream.getTracks().forEach(t=>t.stop());setRecording(false);void transcribe(new File(chunks.current,'pergunta',{type:rec.mimeType}))};rec.start();setRecording(true);setNote('Gravando. Toque novamente para terminar.')}catch{setNote('Permita o microfone no navegador ou digite sua pergunta.')}}
 return <div className="assistant-layout fv-chat" aria-busy={!ready}>
  <div className="fv-chat-context"><Icon name="spark" size={22}/><div><strong>Assistente da Fazenda</strong><small>Consulta segura · não altera registros</small></div><Link href="/painel/registrar">Registrar dados →</Link></div>
  <div className="assistant-pane">
   <div className="assistant-head"><div><strong>Conversa da Fazenda</strong><small>Somente leitura · dados da sua conta</small></div>{messages.length>0&&<button className="assistant-clear" type="button" disabled={busy||recording} onClick={clear}>Nova conversa</button>}</div>
   <div className="assistant-stream" role="log" aria-live="polite">
    {messages.length===0?<div className="assistant-welcome"><span className="assistant-orb"><Icon name="spark" size={28}/></span><h3>O que você quer saber hoje?</h3><p>Podemos conversar sobre seus resultados, custos, nutrição e próximos passos. Pergunte do seu jeito; vou acompanhar o raciocínio.</p></div>:messages.map((m,i)=><div key={i} className={`assistant-message ${m.role}`}><span>{m.role==='user'?'VOCÊ':'ASSISTENTE'}</span>{m.metric&&<div className="assistant-number"><small>{m.label}</small><strong>{m.metric}</strong></div>}{m.voiceOnly?<details className="assistant-transcript"><summary>Ver resposta escrita</summary><p>{m.text}</p></details>:<p>{m.text}</p>}{m.role==='assistant'&&<div className="assistant-voice-controls"><button type="button" onClick={()=>void speak(m.text,i)} aria-label={playing===i?'Parar áudio':audioReady===i?'Repetir áudio':'Ouvir resposta'}>{playing===i?'■ Parar áudio':preparing===i?'◌ Preparando áudio…':audioReady===i?'↻ Repetir áudio':'▶ Ouvir resposta'}</button></div>}</div>)}
    {busy&&<p className="assistant-thinking" role="status">Pensando na sua pergunta…</p>}<div ref={end}/>
   </div>
   <div className="assistant-reply-mode"><strong>Como prefere receber respostas?</strong><div role="group" aria-label="Modo de resposta">{([['auto','Automático'],['text','Texto'],['voice','Voz'],['both','Texto + voz']] as const).map(([v,label])=><button key={v} type="button" disabled={!ready} aria-pressed={mode===v} onClick={()=>chooseMode(v)}>{label}</button>)}</div><small>{mode==='auto'?'Perguntas faladas recebem texto e áudio; digitadas recebem texto.':mode==='text'?'Apenas texto; confira a transcrição antes de enviar.':mode==='voice'?'Áudio automático; texto disponível em Ver resposta escrita.':'Todas as respostas aparecem em texto e são lidas em voz alta.'}</small><Link href="/painel/inteligencia-pecuaria">Abrir Inteligência Pecuária →</Link></div>
   {messages.length===0&&<div className="assistant-suggestions"><span>EXEMPLOS PARA COMEÇAR</span><div>{suggestions.map(q=><button key={q} type="button" disabled={!ready||busy||recording} onClick={()=>void ask(q)}>{q} <span aria-hidden="true">↗</span></button>)}</div></div>}
   <form className="assistant-composer" onSubmit={e=>{e.preventDefault();void ask(text)}}><label htmlFor="farm-question" className="sr-only">Pergunta sobre a fazenda</label><textarea id="farm-question" rows={2} maxLength={1200} disabled={!ready} value={text} onChange={e=>setText(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.nativeEvent.isComposing){e.preventDefault();void ask(text)}}} placeholder="Pergunte sobre sua fazenda…"/><div><button className={`assistant-mic ${recording?'recording':''}`} aria-label={recording?'Parar gravação':'Gravar pergunta'} title="Perguntar por voz" disabled={!ready||busy} type="button" onClick={()=>void toggleMic()}>{recording?'■':'🎙'}</button><button className="assistant-send" disabled={!ready||busy||recording||!text.trim()} type="submit">Perguntar <span aria-hidden="true">→</span></button></div></form>
   {note&&<p role="status" className="assistant-note">{note}</p>}<p className="assistant-privacy">Histórico desta conversa fica na sessão do navegador; se você ativar a opção abaixo, fica salvo neste aparelho. Não use em dispositivo compartilhado. O áudio da pergunta é enviado para transcrição, sem armazenamento de arquivo pelo aplicativo. A voz gerada por IA pode apresentar falhas.</p><label className="assistant-privacy"><input type="checkbox" checked={remember} disabled={!ready||busy||recording} onChange={e=>{const next=e.target.checked;setRemember(next);try{localStorage.setItem(key+':remember',String(next));if(!next)localStorage.removeItem(key+':history')}catch{}}}/> Lembrar a conversa neste aparelho</label>
  </div>
 </div>;
}
