'use strict';
const $=id=>document.getElementById(id),status=message=>{$('status').textContent=message;};
const integratedFeed=location.pathname==='/painel/consumo-suplementos'&&!new URLSearchParams(location.search).has('historico');
if(integratedFeed){document.body.dataset.integratedFeed='true';$('page-title').textContent='Fazenda Varela IA · Alimentação';}
const encoder=new TextEncoder(),decoder=new TextDecoder();let snapshot=null,busy=false,ready=false,generation=0,unlockedKey=null,vault=null,reviewId=null,trusted=false,autoRunning=false,autoTimer=null;
const buttons=['download','unlock','lock','erase','trust-device','untrust-device','save-weight','sync','review-close','review-cancel','save-milk','save-expense','milk-sync','expense-sync','save-feed','feed-sync','save-silage','silage-sync','save-note','note-add-item','note-save-items','note-cancel-items','note-qr-camera','note-qr-gallery','note-xml-file','note-xml-save','note-xml-clear','note-sync'];
function connection(){$('connection').textContent=navigator.onLine?'Conexão detectada — dados locais podem estar desatualizados.':'Sem internet — consulta da última cópia.';$('download').disabled=busy||!ready||!navigator.onLine;$('sync').disabled=busy||!ready||!navigator.onLine||!snapshot||!(snapshot.drafts||[]).some(d=>!d.conflict&&Object.hasOwn(d,'lote_id'));$('milk-sync').disabled=busy||!ready||!navigator.onLine||!snapshot||!(snapshot.milkDrafts||[]).some(d=>!d.conflict);$('expense-sync').disabled=busy||!ready||!navigator.onLine||!snapshot||!(snapshot.expenseDrafts||[]).some(d=>!d.conflict);$('feed-sync').disabled=busy||!ready||!navigator.onLine||!snapshot||!(snapshot.feedDrafts||[]).some(d=>!d.conflict);$('silage-sync').disabled=busy||!ready||!navigator.onLine||!snapshot||!(snapshot.silageDrafts||[]).some(d=>!d.conflict);$('note-sync').disabled=busy||!ready||!navigator.onLine||!snapshot||!(snapshot.noteDrafts||[]).some(d=>noteReady(d,snapshot));}
function database(){return new Promise((resolve,reject)=>{const req=indexedDB.open('fv-offline-v1',1);req.onupgradeneeded=()=>req.result.createObjectStore('vault');req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);req.onblocked=()=>reject(new Error('Feche as outras abas.'));});}
async function local(mode,action){const db=await database();try{return await new Promise((resolve,reject)=>{const tx=db.transaction('vault',mode),req=action(tx.objectStore('vault'));tx.oncomplete=()=>resolve(req.result);tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error||new Error('Transação interrompida.'));});}finally{db.close();}}
const read=()=>local('readonly',s=>s.get('herd'));
const readTrust=()=>local('readonly',s=>s.get('trusted-device'));
async function revokeTrust(){await local('readwrite',s=>s.delete('trusted-device'));try{localStorage.setItem('fv-offline-trust-revoked',crypto.randomUUID());}catch{}}
function trustControls(){if(!$('trusted-device'))return;$('trusted-device').hidden=!snapshot;$('trust-device').hidden=trusted;$('untrust-device').hidden=!trusted;document.body.dataset.trusted=String(trusted&&!!snapshot);}
async function saveTrust(record,expected){
 const db=await database();try{await new Promise((resolve,reject)=>{
 const tx=db.transaction('vault','readwrite'),store=tx.objectStore('vault'),r=store.get('herd');
 r.onsuccess=()=>{if(!same(r.result,expected)){tx.abort();return;}store.put(record,'trusted-device');};
 tx.oncomplete=resolve;tx.onabort=()=>reject(Error('Cópia alterada'));tx.onerror=()=>reject(tx.error);
 });}finally{db.close();}
}
const localFields=['drafts','reviewed','milkDrafts','milkReviewed','expenseDrafts','expenseReviewed','feedDrafts','feedReviewed','silageDrafts','silageReviewed','noteDrafts','noteReviewed'];
function withLocalRecords(remote,old){return {...remote,...Object.fromEntries(localFields.map(name=>[name,old?.[name]||[]]))};}
async function identityOnline(){
 let r;
 try{r=await fetch('/api/offline/rebanho',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:'{}',signal:AbortSignal.timeout(15000)});}
 catch{return {unreachable:true};}
 if(r.status===401||r.status===403)return {denied:true};
 if(!r.ok)throw Error('Identidade indisponível');
 const data=await r.json();if(!valid(data))throw Error('Identidade inválida');return data;
}
async function restoreTrusted(){
 if(busy||snapshot||!ready||document.hidden)return;
 const record=await readTrust();if(!record)return;
 await run(async()=>{
  const g=generation,v=await read();
  if(!v||record.version!==1||record.key?.extractable!==false||record.key.algorithm?.name!=='AES-GCM'){await revokeTrust();return;}
  // Never display an old user's data when a reachable server rejects or changes the session.
  let remote=null;
  if(navigator.onLine){
   try{remote=await identityOnline();}catch{status('Entre online para validar este aparelho ou aguarde a conexão. A cópia permanece protegida.');return;}
   if(!remote.unreachable&&(remote.denied||remote.owner!==record.owner||remote.farm?.id!==record.farm)){await revokeTrust();lock();status('Conta diferente ou sessão encerrada. A cópia permanece protegida.');return;}
  }
  let data=await open(v,record.key),next=v;const latest=await readTrust();
  if(!valid(data)||data.owner!==record.owner||data.farm.id!==record.farm||latest?.id!==record.id||g!==generation||document.hidden)return;
  if(remote&&!remote.unreachable){data=withLocalRecords(remote,data);next=await seal(data,record.key,v.salt);await write(next,v);}
  if(g!==generation||document.hidden||(await readTrust())?.id!==record.id)return;
  trusted=true;show(data,record.key,next,g);status('Aparelho de confiança: cópia local aberta.');trustControls();
 });
}
async function autoSyncTrusted(){
 if(!trusted||autoRunning||busy||!snapshot||document.hidden||!navigator.onLine||!ready)return;
 autoRunning=true;
 try{
  // A revoked key must not authorize further automatic work in another tab.
  const t=await readTrust();
  if(!t||t.owner!==snapshot.owner||t.farm!==snapshot.farm.id){lock();return;}
  const operations=[['drafts',synchronize],['milkDrafts',synchronizeMilk],['expenseDrafts',synchronizeExpense],['feedDrafts',synchronizeFeed],['silageDrafts',synchronizeSilage]];
  let attempted=false;
  for(const [name,fn] of operations){
   if(!trusted||!snapshot||document.hidden||!navigator.onLine)break;
   if((snapshot[name]||[]).some(d=>!d.conflict)){attempted=true;await fn();}
  }
  if(attempted&&trusted&&snapshot&&!document.hidden&&navigator.onLine)await refreshTrusted();
 }finally{autoRunning=false;}
}
async function refreshTrusted(){
 if(!trusted||!snapshot||!vault||!unlockedKey||busy||document.hidden)return;
 await run(async()=>{
  const g=generation,k=unlockedKey,previous=vault,old=snapshot;
  let remote;try{remote=await identityOnline();}catch{return;}
  if(remote.unreachable)return;
  if(remote.denied||remote.owner!==old.owner||remote.farm?.id!==old.farm.id){await revokeTrust();lock();status('Entre novamente na conta correta. Pendências preservadas.');return;}
  if(g!==generation||document.hidden)return;
  const data=withLocalRecords(remote,old),next=await seal(data,k,previous.salt);await write(next,previous);show(data,k,next,g);
 });
}
function scheduleTrusted(){if(!trusted||autoRunning)return;clearTimeout(autoTimer);autoTimer=setTimeout(()=>autoSyncTrusted().catch(()=>{}),500);}

// Optimistic compare-and-swap inside one IndexedDB transaction. Prevent lost drafts when another tab updates the vault.
const same=(a,b)=>!a&&!b||!!a&&!!b&&a.revision===b.revision&&(a.revision!==undefined||new Uint8Array(a.ciphertext).length===new Uint8Array(b.ciphertext).length&&new Uint8Array(a.ciphertext).every((v,i)=>v===new Uint8Array(b.ciphertext)[i]));
async function write(v,expected){const db=await database();try{await new Promise((resolve,reject)=>{const tx=db.transaction('vault','readwrite'),s=tx.objectStore('vault'),r=s.get('herd');r.onsuccess=()=>{if(!same(r.result,expected)){tx.abort();return;}s.put(v,'herd');};tx.oncomplete=resolve;tx.onabort=()=>reject(new Error('Outra aba alterou os dados. Abra a cópia novamente.'));tx.onerror=()=>reject(tx.error);});}finally{db.close();}}

async function erase(expected){const db=await database();try{await new Promise((resolve,reject)=>{const tx=db.transaction('vault','readwrite'),s=tx.objectStore('vault'),r=s.get('herd');r.onsuccess=()=>{if(!same(r.result,expected)){tx.abort();return;}s.delete('herd');s.delete('trusted-device');};tx.oncomplete=resolve;tx.onabort=()=>reject(new Error('Outra aba alterou os dados.'));tx.onerror=()=>reject(tx.error);});}finally{db.close();}}
async function key(password,salt){const material=await crypto.subtle.importKey('raw',encoder.encode(password),'PBKDF2',false,['deriveKey']);return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:600000,hash:'SHA-256'},material,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);}
async function seal(data,k,salt){const iv=crypto.getRandomValues(new Uint8Array(12));const ciphertext=await crypto.subtle.encrypt({name:'AES-GCM',iv},k,encoder.encode(JSON.stringify(data)));return{version:1,revision:crypto.randomUUID(),salt,iv,ciphertext};}
async function open(v,k){if(v.version!==1)throw new Error('Versão incompatível.');return JSON.parse(decoder.decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:v.iv},k,v.ciphertext)));}
function valid(data){return data?.version===1&&typeof data.owner==='string'&&typeof data.farm?.id==='string'&&typeof data.farm.nome==='string'&&Number.isFinite(Date.parse(data.downloadedAt))&&Array.isArray(data.animals)&&Array.isArray(data.lots)&&(!('drafts' in data)||Array.isArray(data.drafts))&&(!('milkDrafts' in data)||Array.isArray(data.milkDrafts))&&(!('milkReviewed' in data)||Array.isArray(data.milkReviewed))&&(!('expenseDrafts' in data)||Array.isArray(data.expenseDrafts))&&(!('expenseReviewed' in data)||Array.isArray(data.expenseReviewed))&&(!('centers' in data)||Array.isArray(data.centers))&&(!('feedPlans' in data)||Array.isArray(data.feedPlans))&&(!('feedStock' in data)||Array.isArray(data.feedStock))&&(!('feedDrafts' in data)||Array.isArray(data.feedDrafts))&&(!('feedReviewed' in data)||Array.isArray(data.feedReviewed))&&(!('silageSilos' in data)||Array.isArray(data.silageSilos))&&(!('silageDrafts' in data)||Array.isArray(data.silageDrafts))&&(!('silageReviewed' in data)||Array.isArray(data.silageReviewed))&&(!('noteDrafts' in data)||Array.isArray(data.noteDrafts))&&(!('noteReviewed' in data)||Array.isArray(data.noteReviewed));}
function clearReview(){reviewId=null;$('review').hidden=true;$('review-detail').textContent='';$('review-confirm').value='';$('review-status').textContent='';}
function lock(){trusted=false;clearTimeout(autoTimer);window.resetOfflineCalculators?.();$('note-sync-status').textContent='';$('note-reviewed').replaceChildren();clearNoteXml();clearNoteEditor();$('note-qr-camera-file').value='';$('note-qr-gallery-file').value='';$('note-qr-status').textContent='';$('notes').hidden=true;for(const id of ['supplier','number','reference','day','description','amount','category','due','paid'])$('note-'+id).value='';$('note-mode').value='';$('note-state').value='';$('note-center').replaceChildren();$('note-destination').value='revisar';$('note-confirm').checked=false;for(const id of ['note-feedback','note-pending'])$(id).textContent='';$('note-drafts').replaceChildren();$('silage-auto-sync').checked=false;$('silage-sync-status').textContent='';$('silage-reviewed').replaceChildren();$('silage').hidden=true;$('silage-silo').replaceChildren();$('silage-lot').replaceChildren();for(const id of ['day','kg','heads','note'])$('silage-'+id).value='';$('silage-destination').value='revisar';$('silage-confirm').checked=false;for(const id of ['silage-info','silage-feedback','silage-pending'])$(id).textContent='';$('silage-drafts').replaceChildren();$('silage-balances').replaceChildren();$('inventory').hidden=true;$('inventory-filter').value='';$('inventory-rows').replaceChildren();$('inventory-status').textContent='';$('feed-auto-sync').checked=false;$('feed-sync-status').textContent='';$('feed-reviewed').replaceChildren();$('feed').hidden=true;$('feed-plan').replaceChildren();for(const id of ['day','kg','heads','note'])$('feed-'+id).value='';$('feed-destination').value='revisar';$('feed-confirm').checked=false;for(const id of ['feed-info','feed-feedback','feed-pending'])$(id).textContent='';$('feed-drafts').replaceChildren();$('expense-auto-sync').checked=false;$('expense-sync-status').textContent='';$('expense-reviewed').replaceChildren();$('milk-auto-sync').checked=false;$('milk-sync-status').textContent='';$('milk-reviewed').replaceChildren();$('expense-feedback').textContent='';$('milk-feedback').textContent='';$('expenses').hidden=true;for(const id of ['description','amount','day','category','supplier','due','paid'])$('expense-'+id).value='';$('expense-status').value='pago';$('expense-destination').value='revisar';$('expense-center').replaceChildren();$('expense-drafts').replaceChildren();$('expense-pending').textContent='';$('milk').hidden=true;$('milk-day').value='';$('milk-liters').value='';$('milk-price').value='';$('milk-drafts').replaceChildren();$('milk-pending').textContent='';clearReview();generation++;snapshot=null;unlockedKey=null;vault=null;$('weighings').hidden=true;$('auto-sync').checked=false;$('sync-status').textContent='';$('drafts').replaceChildren();$('reviewed').replaceChildren();$('pending').textContent='';$('animal').replaceChildren();$('weight').value='';$('note').value='';$('day').value='';$('password').value='';$('filter').value='';$('records').hidden=true;$('animals').replaceChildren();$('farm').textContent='';$('snapshot').textContent='';$('count').textContent='';trustControls();}
function render(){if(!snapshot)return;const q=$('filter').value.toLocaleLowerCase('pt-BR').trim(),lots=new Map(snapshot.lots.map(l=>[l.id,l.nome])),rows=snapshot.animals.filter(a=>[a.identificacao,a.nome,lots.get(a.lote_id)].some(v=>String(v??'').toLocaleLowerCase('pt-BR').includes(q)));$('farm').textContent=snapshot.farm.nome;$('snapshot').textContent='Cópia de '+new Date(snapshot.downloadedAt).toLocaleString('pt-BR')+' — '+snapshot.animals.length+' animais e '+snapshot.lots.length+' lotes. Dados podem ter mudado no servidor.';const fragment=document.createDocumentFragment();for(const a of rows.slice(0,500)){const tr=document.createElement('tr');for(const value of [[a.identificacao,a.nome].filter(Boolean).join(' · ')||'—',lots.get(a.lote_id)||'—',a.peso_atual??'—',a.status||'—']){const td=document.createElement('td');td.textContent=String(value);tr.append(td);}fragment.append(tr);}$('animals').replaceChildren(fragment);$('count').textContent=rows.length+' resultado(s)'+(rows.length>500?' — exibindo 500; refine a busca.':'');$('records').hidden=false;renderDrafts();renderMilk();renderExpenses();renderFeed();renderInventory();renderSilage();renderNotes();}
const conflictLabel=code=>({identificador_reutilizado:'identificador já utilizado',registro_alterado_ou_excluido:'registro alterado ou excluído no servidor',animal_ou_lote_alterado:'animal ou lote mudou',pesagem_na_data:'já existe pesagem nessa data',dados_invalidos:'dados precisam de revisão'})[code]||'verifique no sistema online';
function renderDrafts(){const selected=$('animal').value,eligible=snapshot.animals.filter(a=>a.sistema==='corte'&&a.status==='ativo');$('animal').replaceChildren(new Option('Selecione o animal',''),...eligible.map(a=>new Option([a.identificacao,a.nome].filter(Boolean).join(' · ')||'Animal sem brinco',a.id)));if(eligible.some(a=>a.id===selected))$('animal').value=selected;const drafts=snapshot.drafts||[];$('pending').textContent=drafts.length+' pesagem(ns) pendente(s) de sincronização.';$('drafts').replaceChildren(...drafts.map(d=>{const li=document.createElement('li');const a=snapshot.animals.find(a=>a.id===d.animal_id);li.textContent=(a?.identificacao||d.animal_id)+' · '+d.data_pesagem+' · '+d.peso_kg+' kg · '+(d.conflict?'Revisão necessária: '+conflictLabel(d.conflict):!Object.hasOwn(d,'lote_id')?'Revisão necessária: lote original não registrado':'Pendente');if(d.conflict||!Object.hasOwn(d,'lote_id')){const button=document.createElement('button');button.type='button';button.textContent='Revisar';button.disabled=busy;button.addEventListener('click',()=>{if(busy)return;reviewId=d.id;$('review-detail').textContent=(a?.identificacao||d.animal_id)+' · '+d.data_pesagem+' · '+d.peso_kg+' kg · '+(d.observacoes||'Sem observações');$('review-confirm').value='';$('review-status').textContent='';$('review').hidden=false;});li.append(' ',button);}return li;}));$('reviewed').replaceChildren(...(snapshot.reviewed||[]).map(d=>{const li=document.createElement('li'),a=snapshot.animals.find(a=>a.id===d.animal_id);li.textContent=(a?.identificacao||d.animal_id)+' · '+d.data_pesagem+' · '+d.peso_kg+' kg · '+(d.observacoes||'Sem observações')+' · encerrada localmente';return li;}));$('weighings').hidden=false;connection();}
function show(data,k,v,g){if(g!==generation||document.hidden)return;snapshot=data;unlockedKey=k;vault=v;render();trustControls();}
const dynamicButtons='#drafts button,#milk-drafts button,#expense-drafts button,#feed-drafts button,#silage-drafts button,#note-drafts button,#note-item-fields button';
function setOperationControls(disabled){
 buttons.forEach(id=>$(id).disabled=disabled);
 document.querySelectorAll(dynamicButtons).forEach(button=>button.disabled=disabled);
}
async function run(action){
 if(busy)return;busy=true;setOperationControls(true);
 try{await action();}
 catch{lock();status('Não foi possível concluir. Confira a senha, a conexão e o espaço no aparelho. A cópia anterior não é substituída se a atualização falhar.');}
 finally{$('password').value='';busy=false;setOperationControls(false);connection();scheduleTrusted();}
}
$('download').addEventListener('click',()=>run(async()=>{const password=$('password').value;if(password.length<12){status('Use pelo menos 12 caracteres.');return;}if(!ready||!navigator.onLine)throw new Error('Offline');status('Atualizando a cópia protegida…');const g=generation,previous=await read(),salt=previous?.salt||crypto.getRandomValues(new Uint8Array(16)),k=await key(password,salt);let old=null;if(previous)old=await open(previous,k);const r=await fetch('/api/offline/rebanho',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:'{}'});if(!r.ok){status('Não foi possível atualizar. Entre na conta online e tente novamente.');return;}const data=await r.json();if(!valid(data))throw new Error('Cópia inválida');if(old&&(old.owner!==data.owner||old.farm.id!==data.farm.id)){lock();status('Outra conta ou fazenda. Apague a cópia anterior antes de baixar uma nova.');return;}data.drafts=old?.drafts||[];data.reviewed=old?.reviewed||[];data.milkDrafts=old?.milkDrafts||[];data.milkReviewed=old?.milkReviewed||[];data.expenseDrafts=old?.expenseDrafts||[];data.expenseReviewed=old?.expenseReviewed||[];data.feedDrafts=old?.feedDrafts||[];data.feedReviewed=old?.feedReviewed||[];data.silageDrafts=old?.silageDrafts||[];data.silageReviewed=old?.silageReviewed||[];data.noteDrafts=old?.noteDrafts||[];data.noteReviewed=old?.noteReviewed||[];const next=await seal(data,k,salt);await write(next,previous);show(data,k,next,g);status('Cópia protegida salva no aparelho.');}));
$('unlock').addEventListener('click',()=>run(async()=>{const g=generation,password=$('password').value,v=await read();if(!v){status('Nenhuma cópia salva. Baixe enquanto estiver online.');return;}if(password.length<12)throw new Error('Senha');const k=await key(password,v.salt),data=await open(v,k);if(!valid(data))throw new Error('Cópia inválida');show(data,k,v,g);status('Consulta local desbloqueada.');}));
$('save-weight').addEventListener('click',()=>run(async()=>{if(!snapshot||!unlockedKey||!vault)throw new Error('Cópia bloqueada');const g=generation,k=unlockedKey,previous=vault,data=snapshot,animal=$('animal').value,day=$('day').value,weight=Number($('weight').value),note=$('note').value.trim();const validDay=/^\d{4}-\d{2}-\d{2}$/.test(day)&&Number.isFinite(Date.parse(day+'T00:00:00Z'))&&new Date(day+'T00:00:00Z').toISOString().slice(0,10)===day;if(!data.animals.some(a=>a.id===animal&&a.status==='ativo'&&a.sistema==='corte')||!validDay||!Number.isFinite(weight)||weight<0.01||weight>3000||Math.abs(weight*100-Math.round(weight*100))>1e-7||note.length>500){status('Confira o animal, a data e o peso.');return;}const drafts=data.drafts||[];if(drafts.length>=10000){status('Limite de pesagens pendentes. Não apague os dados.');return;}if(drafts.some(d=>d.animal_id===animal&&d.data_pesagem===day&&d.peso_kg===weight)){status('Pesagem local idêntica já guardada.');return;}const updated={...data,drafts:[...drafts,{id:crypto.randomUUID(),animal_id:animal,lote_id:data.animals.find(a=>a.id===animal).lote_id??null,data_pesagem:day,peso_kg:weight,observacoes:note,createdAt:new Date().toISOString()}]};const next=await seal(updated,k,previous.salt);await write(next,previous);show(updated,k,next,g);$('weight').value='';$('note').value='';status('Pesagem guardada no aparelho. Ainda não enviada ao servidor.');}));
// Date validation must not depend on the locale-specific ordering of Intl.format().
function farmDay(now=new Date()){
 const parts=new Intl.DateTimeFormat('pt-BR',{timeZone:'America/Belem',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now);
 const values=Object.fromEntries(parts.map(p=>[p.type,p.value]));
 return values.year+'-'+values.month+'-'+values.day;
}
const milkDescription=d=>d.data_producao+' · '+d.litros.toLocaleString('pt-BR')+' L'+(d.preco_litro===null?'':' · R$ '+d.preco_litro.toFixed(2).replace('.',',')+'/L');
const milkReasons=['identificador_reutilizado','registro_alterado_ou_excluido','producao_na_data','dados_invalidos'];
const milkConflict=c=>({identificador_reutilizado:'identificador reutilizado',registro_alterado_ou_excluido:'registro alterado ou excluído',producao_na_data:'já existe produção nesta data',dados_invalidos:'dados inválidos'})[c]||'conferir no sistema online';
function renderMilk(){
 $('milk-day').max=farmDay();if(!$('milk-day').value)$('milk-day').value=farmDay();
 const rows=snapshot.milkDrafts||[];
 $('milk-pending').textContent=rows.length+' registro(s) de leite pendente(s) no aparelho.';
 $('milk-drafts').replaceChildren(...rows.map(d=>{const li=document.createElement('li');li.textContent=milkDescription(d)+' · '+(d.conflict?'Revisão necessária: '+milkConflict(d.conflict):'Pendente');if(d.conflict){const b=document.createElement('button');b.type='button';b.textContent='Revisar leite';b.disabled=busy;b.addEventListener('click',()=>reviewMilk(d.id));li.append(' ',b);}return li;}));
 $('milk-reviewed').replaceChildren(...(snapshot.milkReviewed||[]).map(d=>{const li=document.createElement('li');li.textContent=milkDescription(d)+' · '+(d.resolution==='confirmado'?'Confirmado pelo servidor':'Encerrado localmente após revisão');return li;}));
 connection();
 $('milk').hidden=false;
}
const milkStatus=message=>{status(message);$('milk-feedback').textContent=message;};
$('save-milk').addEventListener('click',()=>run(async()=>{
 if(!snapshot||!unlockedKey||!vault)throw new Error('Cópia bloqueada');
 const data=snapshot,previous=vault,k=unlockedKey,g=generation,day=$('milk-day').value,liters=Number($('milk-liters').value),rawPrice=$('milk-price').value,price=rawPrice===''?null:Number(rawPrice);
 const validDay=/^\d{4}-\d{2}-\d{2}$/.test(day)&&Number.isFinite(Date.parse(day+'T00:00:00Z'))&&new Date(day+'T00:00:00Z').toISOString().slice(0,10)===day;
 const today=farmDay();
 const cents=v=>Number.isFinite(v)&&Math.abs(v*100-Math.round(v*100))<1e-7;
 if(!validDay||day>today){milkStatus('Confira a data do leite: informe uma data válida, até '+today+'.');return;}if(!cents(liters)||liters<=0||liters>100000){milkStatus('Confira os litros: quantidade positiva com até duas casas decimais.');return;}if(price!==null&&(!cents(price)||price<0||price>100)){milkStatus('Confira o preço do leite: valor entre zero e R$ 100 com até duas casas decimais.');return;}
 const drafts=data.milkDrafts||[];
 if(drafts.length>=10000){milkStatus('Limite de registros locais de leite atingido. Não apague os dados.');return;}
 if(drafts.some(d=>d.data_producao===day)||(data.milkReviewed||[]).some(d=>d.data_producao===day&&d.resolution==='confirmado')){milkStatus('Já existe um total diário de leite nesta data no aparelho. Confira o lançamento existente.');return;}
 const updated={...data,milkDrafts:[...drafts,{id:crypto.randomUUID(),animal_id:null,turno:'total_dia',data_producao:day,litros:liters,preco_litro:price,createdAt:new Date().toISOString()}]};
 const next=await seal(updated,k,previous.salt);await write(next,previous);show(updated,k,next,g);
 $('milk-liters').value='';$('milk-price').value='';milkStatus('Produção de leite guardada no aparelho. Ainda não enviada ao servidor.');
}));
const expenseDestinations={venda:'Recuperar na venda do gado',outra_receita:'Coberto por outra receita',investimento:'Investimento / benfeitoria',fora_venda:'Fora do custo da venda',revisar:'A classificar'};
const brl=cents=>(cents/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const expenseDescription=d=>d.descricao+' · '+brl(d.valor_centavos)+' · '+d.data_competencia+' · '+(d.status==='pago'?'Pago':'A pagar em '+d.data_vencimento)+' · '+(d.centro_nome||'Sem centro')+' · '+expenseDestinations[d.destino_custo_venda];
const expenseReasons=['identificador_reutilizado','registro_alterado_ou_excluido','centro_custo_indisponivel','despesa_semelhante','dados_invalidos'];
const expenseConflict=c=>({identificador_reutilizado:'identificador reutilizado',registro_alterado_ou_excluido:'registro alterado ou excluído',centro_custo_indisponivel:'centro de custo indisponível',despesa_semelhante:'despesa semelhante no financeiro',dados_invalidos:'dados inválidos'})[c]||'conferir no sistema online';
function renderExpenses(){
 if(!$('expense-day').value)$('expense-day').value=farmDay();
 const selected=$('expense-center').value,centers=(snapshot.centers||[]).filter(c=>c.ativo===true);
 $('expense-center').replaceChildren(new Option('A classificar / sem centro',''),...centers.map(c=>new Option(c.nome,c.id)));
 if(centers.some(c=>c.id===selected))$('expense-center').value=selected;
 const rows=snapshot.expenseDrafts||[],paid=rows.filter(d=>d.status==='pago').reduce((s,d)=>s+d.valor_centavos,0),pending=rows.filter(d=>d.status==='pendente').reduce((s,d)=>s+d.valor_centavos,0);
 $('expense-pending').textContent=rows.length+' despesa(s) local(is) · Pagas: '+brl(paid)+' · A pagar: '+brl(pending);
 $('expense-drafts').replaceChildren(...rows.map(d=>{const li=document.createElement('li');li.textContent=expenseDescription(d)+' · '+(d.conflict?'Revisão necessária: '+expenseConflict(d.conflict):'Não enviado');if(d.conflict){const b=document.createElement('button');b.type='button';b.textContent='Revisar despesa';b.disabled=busy;b.addEventListener('click',()=>reviewExpense(d.id));li.append(' ',b);}return li;}));
 $('expense-reviewed').replaceChildren(...(snapshot.expenseReviewed||[]).map(d=>{const li=document.createElement('li');li.textContent=expenseDescription(d)+' · '+(d.resolution==='confirmado'?'Confirmado pelo servidor':'Encerrado localmente após revisão');return li;}));
 connection();
 $('expenses').hidden=false;
}
$('expense-status').addEventListener('change',()=>{if($('expense-status').value==='pendente')$('expense-paid').value='';});
const expenseStatus=message=>{status(message);$('expense-feedback').textContent=message;};
$('save-expense').addEventListener('click',()=>run(async()=>{
 if(!snapshot||!unlockedKey||!vault)throw new Error('Cópia bloqueada');
 const data=snapshot,previous=vault,k=unlockedKey,g=generation;
 const field=name=>$('expense-'+name).value.trim(),description=field('description'),amount=Number(field('amount')),day=field('day'),category=field('category'),center=field('center'),supplier=field('supplier'),state=field('status'),due=field('due'),paid=field('paid'),destination=field('destination');
 const validDay=v=>/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+'T00:00:00Z'))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;
 const cents=Math.round(amount*100),centerRow=(data.centers||[]).find(c=>c.id===center&&c.ativo===true);
 if(!description||description.length>180||!category||category.length>120||!Number.isSafeInteger(cents)||cents<1||amount>100000000||Math.abs(amount*100-cents)>1e-5||!validDay(day)||due&&!validDay(due)||paid&&!validDay(paid)||!['pago','pendente'].includes(state)||state==='pendente'&&(!due||paid)||supplier.length>180||center&&!centerRow||!Object.hasOwn(expenseDestinations,destination)){expenseStatus('Confira descrição, valor, datas, categoria e classificação da despesa.');return;}
 const drafts=data.expenseDrafts||[];
 if(drafts.length>=10000){expenseStatus('Limite de despesas locais atingido. Não apague os registros.');return;}
 const candidate={tipo:'despesa',descricao:description,valor_centavos:cents,data_competencia:day,categoria:category,centro_custo_id:center||null,centro_nome:centerRow?.nome||null,fornecedor_cliente:supplier||null,status:state,data_vencimento:due||null,data_pagamento:paid||null,destino_custo_venda:destination};
 if([...drafts,...(data.expenseReviewed||[]).filter(d=>d.resolution==='confirmado')].some(d=>Object.keys(candidate).filter(key=>key!=='centro_nome').every(key=>d[key]===candidate[key]))){expenseStatus('Despesa local idêntica já guardada. Confira antes de lançar novamente.');return;}
 const updated={...data,expenseDrafts:[...drafts,{...candidate,id:crypto.randomUUID(),createdAt:new Date().toISOString()}]};
 const next=await seal(updated,k,previous.salt);await write(next,previous);show(updated,k,next,g);
 $('expense-description').value='';$('expense-amount').value='';$('expense-supplier').value='';expenseStatus('Despesa guardada no aparelho. Ainda não enviada ao financeiro.');
}));
const feedDestinations={venda:'Recuperar na venda',fora_venda:'Fora da venda',outra_receita:'Outra atividade',revisar:'A revisar'};
const feedDate=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+'T00:00:00Z'))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;
const feedEligible=data=>{
 if(data.feedAvailable!==true)return [];
 const stock=new Map((data.feedStock||[]).filter(s=>s.ativo===true&&String(s.unidade).trim().toLowerCase()==='kg').map(s=>[s.id,s]));
 const lots=new Map(data.lots.map(l=>[l.id,l]));
 return (data.feedPlans||[]).filter(p=>lots.has(p.lote_id)&&stock.has(p.estoque_id)&&feedDate(p.inicio)&&Number.isInteger(p.dias)&&p.dias>0).map(p=>({...p,stock:stock.get(p.estoque_id),lot:lots.get(p.lote_id)}));
};
const feedQuantity=n=>Number(n).toLocaleString('pt-BR',{maximumFractionDigits:3});
const feedDescription=d=>d.lote_nome+' · '+d.estoque_nome+' · '+d.data_consumo+' · '+feedQuantity(d.quantidade_gramas/1000)+' kg · '+d.cabecas+' cabeças · '+feedQuantity(d.quantidade_gramas/1000/d.cabecas)+' kg/cabeça · '+feedDestinations[d.destino_custo_venda];
const feedReasons=['identificador_reutilizado','registro_alterado_ou_excluido','plano_alterado','estoque_indisponivel','consumo_na_data','movimento_posterior','dados_invalidos'];
const feedConflict=c=>({identificador_reutilizado:'identificador reutilizado',registro_alterado_ou_excluido:'registro alterado, excluído ou estornado',plano_alterado:'plano, lote ou insumo alterado',estoque_indisponivel:'estoque insuficiente ou indisponível',consumo_na_data:'já existe consumo nesta data',movimento_posterior:'há movimentação posterior no estoque',dados_invalidos:'dados inválidos'})[c]||'conferir no sistema online';
const feedStatus=m=>{$('feed-feedback').textContent=m;status(m);};
function renderInventory(){
 if(!snapshot)return;
 const available=snapshot.stockAvailable===true||(snapshot.stockAvailable===undefined&&snapshot.feedAvailable===true);
 $('inventory').hidden=false;
 $('inventory-rows').replaceChildren();
 if(!available){$('inventory-status').textContent='Estoque indisponível nesta cópia. Atualize com internet; saldo não presumido como zero.';return;}
 const query=$('inventory-filter').value.trim().toLocaleLowerCase('pt-BR');
 const stock=(snapshot.feedStock||[]).filter(s=>s.ativo===true&&String(s.nome||'').toLocaleLowerCase('pt-BR').includes(query));
 const format=v=>v===null||v===undefined||v===''||!Number.isFinite(Number(v))?'Indisponível':feedQuantity(v);
 const pending=new Map();
 for(const d of snapshot.feedDrafts||[]){const old=pending.get(d.estoque_id)||{grams:0,conflicts:0};old.grams+=d.quantidade_gramas;old.conflicts+=d.conflict?1:0;pending.set(d.estoque_id,old);}
 const fragment=document.createDocumentFragment();
 for(const s of stock.slice(0,500)){
  const tr=document.createElement('tr'),p=pending.get(s.id),unit=String(s.unidade||'').trim();
  const values=[String(s.nome||'Sem nome'),format(s.quantidade_atual)+' '+unit,unit.toLowerCase()==='kg'?feedQuantity((p?.grams||0)/1000)+' kg'+(p?.conflicts?' · '+p.conflicts+' em revisão':''):'—'];
  for(const value of values){const td=document.createElement('td');td.textContent=value;tr.append(td);}fragment.append(tr);
 }
 $('inventory-rows').append(fragment);
 $('inventory-status').textContent=stock.length+' item(ns) ativo(s)'+(stock.length>500?' — exibindo 500; refine a busca.':'')+' · Cópia de '+new Date(snapshot.downloadedAt).toLocaleString('pt-BR')+'.';
}
$('inventory-filter').addEventListener('input',renderInventory);
function renderFeed(){
 const chosen=$('feed-plan').value,plans=feedEligible(snapshot),rows=snapshot.feedDrafts||[];
 $('feed-plan').replaceChildren(new Option('Selecione plano e insumo',''),...plans.map(p=>new Option(p.lot.nome+' · '+p.stock.nome+' · '+p.inicio,p.id)));
 if(plans.some(p=>p.id===chosen))$('feed-plan').value=chosen;
 $('feed-day').max=farmDay();if(!$('feed-day').value)$('feed-day').value=farmDay();
 $('feed-info').textContent=snapshot.feedAvailable!==true?'Planos e estoque indisponíveis nesta cópia. Atualize quando houver internet.':plans.length?'Saldo da última cópia é apenas referência, não reserva nem baixa oficial.':'Nenhum plano com estoque ativo em kg nesta cópia.';
 $('feed-pending').textContent=rows.length+' consumo(s) local(is) · '+feedQuantity(rows.reduce((sum,d)=>sum+d.quantidade_gramas,0)/1000)+' kg pendentes.';
 $('feed-drafts').replaceChildren(...rows.map(d=>{const li=document.createElement('li');li.textContent=feedDescription(d)+' · '+(d.conflict?'Revisão necessária: '+feedConflict(d.conflict):'Não enviado');if(d.conflict){const b=document.createElement('button');b.type='button';b.textContent='Revisar consumo';b.disabled=busy;b.addEventListener('click',()=>reviewFeed(d.id));li.append(' ',b);}return li;}));
 $('feed-reviewed').replaceChildren(...(snapshot.feedReviewed||[]).map(d=>{const li=document.createElement('li');li.textContent=feedDescription(d)+' · '+(d.resolution==='confirmado'?'Confirmado pelo servidor':'Encerrado localmente após revisão');return li;}));
 connection();
 $('feed').hidden=false;
}
$('save-feed').addEventListener('click',()=>run(async()=>{
 if(!snapshot||!unlockedKey||!vault)throw new Error('Cópia bloqueada');
 const data=snapshot,k=unlockedKey,previous=vault,g=generation,plan=feedEligible(data).find(p=>p.id===$('feed-plan').value),day=$('feed-day').value,kg=Number($('feed-kg').value),grams=Math.round(kg*1000),heads=Number($('feed-heads').value),note=$('feed-note').value.trim(),destination=$('feed-destination').value;
 const delta=plan&&feedDate(day)?(Date.parse(day+'T00:00:00Z')-Date.parse(plan.inicio+'T00:00:00Z'))/86400000:NaN;
 const msg=m=>{$('feed-feedback').textContent=m;status(m);};
 if(!plan||!Number.isFinite(delta)||delta<0||delta>=plan.dias||day>farmDay()||!Number.isSafeInteger(grams)||grams<1||kg>100000000||Math.abs(kg*1000-grams)>1e-5||!Number.isInteger(heads)||heads<1||heads>100000||note.length>1000||!Object.hasOwn(feedDestinations,destination)||!$('feed-confirm').checked){msg('Confira plano, data, quantidade, cabeças e confirmação de retirada.');return;}
 const rows=data.feedDrafts||[];
 if(rows.length>=10000){msg('Limite de registros locais. Pendências preservadas.');return;}
 if([...rows,...(data.feedReviewed||[]).filter(d=>d.resolution==='confirmado')].some(d=>d.lote_id===plan.lote_id&&d.estoque_id===plan.estoque_id&&d.data_consumo===day)){msg('Já existe consumo deste insumo para o lote nesta data no aparelho.');return;}
 const draft={id:crypto.randomUUID(),plano_id:plan.id,lote_id:plan.lote_id,estoque_id:plan.estoque_id,lote_nome:plan.lot.nome,estoque_nome:plan.stock.nome,data_consumo:day,quantidade_gramas:grams,cabecas:heads,observacoes:note,destino_custo_venda:destination,createdAt:new Date().toISOString()};
 const updated={...data,feedDrafts:[...rows,draft]},next=await seal(updated,k,previous.salt);await write(next,previous);show(updated,k,next,g);
 if(g!==generation||document.hidden)return;
 $('feed-kg').value='';$('feed-note').value='';$('feed-confirm').checked=false;msg('Consumo guardado no aparelho. Nenhuma baixa de estoque ou despesa foi criada.');
}));
const silageDescription=d=>d.silo_nome+' · '+d.lote_nome+' · '+d.data_movimento+' · '+feedQuantity(d.quantidade_gramas/1000)+' kg · '+d.cabecas+' cabeças · '+feedQuantity(d.quantidade_gramas/1000/d.cabecas)+' kg/cabeça neste silo · '+feedDestinations[d.destino_custo_venda];
const silageReasons=['identificador_reutilizado','registro_alterado_ou_excluido','silo_ou_lote_indisponivel','saldo_insuficiente','fornecimento_na_data','movimento_posterior','cabecas_divergentes','dados_invalidos'];
const silageConflict=c=>({identificador_reutilizado:'identificador reutilizado',registro_alterado_ou_excluido:'registro alterado ou excluído',silo_ou_lote_indisponivel:'silo ou lote indisponível',saldo_insuficiente:'saldo insuficiente',fornecimento_na_data:'fornecimento já registrado nesta data',movimento_posterior:'há movimento posterior no silo',cabecas_divergentes:'número de cabeças divergente',dados_invalidos:'dados inválidos'})[c]||'conferir no sistema online';
const silageStatus=m=>{$('silage-feedback').textContent=m;status(m);};
function renderSilage(){
 const data=snapshot,rows=data.silageDrafts||[],silos=data.silageAvailable===true?(data.silageSilos||[]):[],lots=data.lots;
 const selectedSilo=$('silage-silo').value,selectedLot=$('silage-lot').value;
 $('silage-silo').replaceChildren(new Option('Selecione o silo',''),...silos.map(s=>new Option(s.nome,s.id)));
 $('silage-lot').replaceChildren(new Option('Selecione o lote',''),...lots.map(l=>new Option(l.nome,l.id)));
 if(silos.some(s=>s.id===selectedSilo))$('silage-silo').value=selectedSilo;
 if(lots.some(l=>l.id===selectedLot))$('silage-lot').value=selectedLot;
 $('silage-day').max=farmDay();if(!$('silage-day').value)$('silage-day').value=farmDay();
 $('silage-info').textContent=data.silageAvailable!==true?'Silos indisponíveis nesta cópia. Atualize com internet.':'Saldo da última cópia do livro de silagem; não é medição física nem reserva.';
 $('silage-balances').replaceChildren(...silos.map(s=>{const li=document.createElement('li');const pending=rows.filter(d=>d.silo_id===s.id).reduce((a,d)=>a+d.quantidade_gramas,0);li.textContent=s.nome+' · saldo na cópia: '+feedQuantity(s.saldo_gramas/1000)+' kg · pendente: '+feedQuantity(pending/1000)+' kg';return li;}));
 $('silage-pending').textContent=rows.length+' fornecimento(s) local(is) · '+feedQuantity(rows.reduce((a,d)=>a+d.quantidade_gramas,0)/1000)+' kg pendentes.';
 $('silage-drafts').replaceChildren(...rows.map(d=>{const li=document.createElement('li');li.textContent=silageDescription(d)+' · '+(d.conflict?'Revisão necessária: '+silageConflict(d.conflict):'Não enviado');if(d.conflict){const b=document.createElement('button');b.type='button';b.textContent='Revisar fornecimento';b.disabled=busy;b.addEventListener('click',()=>reviewSilage(d.id));li.append(' ',b);}return li;}));
 $('silage-reviewed').replaceChildren(...(data.silageReviewed||[]).map(d=>{const li=document.createElement('li');li.textContent=silageDescription(d)+' · '+(d.resolution==='confirmado'?'Confirmado pelo servidor':'Encerrado localmente após revisão');return li;}));
 connection();
 $('silage').hidden=false;
}
$('save-silage').addEventListener('click',()=>run(async()=>{
 if(!snapshot||!unlockedKey||!vault)throw new Error('Cópia bloqueada');
 const data=snapshot,k=unlockedKey,previous=vault,g=generation,silo=data.silageAvailable===true&&(data.silageSilos||[]).find(s=>s.id===$('silage-silo').value),lot=data.lots.find(l=>l.id===$('silage-lot').value),day=$('silage-day').value,kg=Number($('silage-kg').value),grams=Math.round(kg*1000),heads=Number($('silage-heads').value),note=$('silage-note').value.trim(),destination=$('silage-destination').value;
 const msg=m=>{$('silage-feedback').textContent=m;status(m);};
 if(!silo||!lot||!feedDate(day)||day>farmDay()||!Number.isSafeInteger(grams)||grams<1||kg>100000000||Math.abs(kg*1000-grams)>1e-5||!Number.isInteger(heads)||heads<1||heads>100000||note.length>1000||!Object.hasOwn(feedDestinations,destination)||!$('silage-confirm').checked){msg('Confira silo, lote, data, quantidade, cabeças e confirmação de retirada.');return;}
 const rows=data.silageDrafts||[];
 if(rows.length>=10000){msg('Limite de registros locais. Pendências preservadas.');return;}
 const existing=[...rows,...(data.silageReviewed||[]).filter(d=>d.resolution==='confirmado')];
 if(existing.some(d=>d.silo_id===silo.id&&d.lote_id===lot.id&&d.data_movimento===day)){msg('Já existe fornecimento deste silo para o lote nesta data.');return;}
 if(existing.some(d=>d.lote_id===lot.id&&d.data_movimento===day&&d.cabecas!==heads)){msg('Confira o número de cabeças: existe outro fornecimento deste lote nesta data com quantidade diferente.');return;}
 const draft={id:crypto.randomUUID(),silo_id:silo.id,lote_id:lot.id,silo_nome:silo.nome,lote_nome:lot.nome,data_movimento:day,quantidade_gramas:grams,cabecas:heads,observacoes:note,destino_custo_venda:destination,createdAt:new Date().toISOString()};
 const updated={...data,silageDrafts:[...rows,draft]},next=await seal(updated,k,previous.salt);await write(next,previous);show(updated,k,next,g);
 if(g!==generation||document.hidden)return;
 $('silage-kg').value='';$('silage-note').value='';$('silage-confirm').checked=false;msg('Fornecimento guardado no aparelho. Nenhuma baixa oficial foi criada.');
}));
// The pure fiscal reference validator mirrors src/lib/fiscal-key.ts. QA compares both implementations.
const offlineFiscal=(()=>{
// Local validation only: a valid checksum does not prove SEFAZ authorization.
const STATES=new Set(['11','12','13','14','15','16','17','21','22','23','24','25','26','27','28','29','31','32','33','35','41','42','43','50','51','52','53']);
const pattern=/^[0-9]{6}[A-Z0-9]{12}[0-9]{26}$/;
function fiscalCheckDigit(base){
 if(!/^[0-9]{6}[A-Z0-9]{12}[0-9]{25}$/.test(base))return null;
 let sum=0,weight=2;
 for(let i=base.length-1;i>=0;i--){sum+=(base.charCodeAt(i)-48)*weight;weight=weight===9?2:weight+1;}
 const r=sum%11;return r<2?0:11-r;
}
function validateFiscalKey(input){
 if(typeof input!=='string'||input.length>160)return null;
 const key=input.trim().replace(/\s+/g,'').toUpperCase();
 if(!pattern.test(key))return null;
 const uf=key.slice(0,2),month=Number(key.slice(4,6)),model=key.slice(20,22);
 if(!STATES.has(uf)||month<1||month>12||(model!=='55'&&model!=='65')||/^0+$/.test(key.slice(25,34)))return null;
 if(fiscalCheckDigit(key.slice(0,-1))!==Number(key.at(-1)))return null;
 return {key,model,uf,yearMonth:key.slice(2,6),source:'key'};
}
// Never fetch, store or redirect to supplied URLs. Only extract the key from a recognized
// government-hosted URL; the QR environment marker must indicate production.
function parseFiscalReference(input){
 if(typeof input!=='string'||input.length>4096)return null;
 const direct=validateFiscalKey(input);if(direct)return direct;
 let url;try{url=new URL(input.trim());}catch{return null;}
 if(!['http:','https:'].includes(url.protocol)||url.username||url.password||url.port||url.hash||!url.hostname.endsWith('.gov.br'))return null;
 if(/(?:homolog|(?:^|[.-])hom(?:[.-]|$)|teste|sandbox)/i.test(url.hostname+url.pathname))return null;
 const p=url.searchParams.getAll('p'),names=['chNFe','chave','nfe'],other=names.flatMap(name=>url.searchParams.getAll(name));
 if(p.length===1&&!other.length){
  const parts=p[0].split('|');
  if(parts.length<3||parts.length>12||!['2','3','200','300'].includes(parts[1])||parts[2]!=='1')return null;
  const parsed=validateFiscalKey(parts[0]);return parsed?.model==='65'?{...parsed,source:'qr'}:null;
 }
 if(p.length===0&&other.length===1){
  const parsed=validateFiscalKey(other[0]);return parsed?{...parsed,source:'url'}:null;
 }
 return null;
}

// Compare with the document emission month, not payment or due date.
// An absent reference is allowed for non-fiscal receipts.
function reviewFiscalReference(input,emission){
 if(input==null||(typeof input==='string'&&!input.trim()))return {kind:'absent',key:null};
 const reference=parseFiscalReference(input);
 if(!reference)return {kind:'invalid',key:null};
 if(typeof emission==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(emission)&&emission.slice(2,4)+emission.slice(5,7)!==reference.yearMonth)return {kind:'date_mismatch',key:reference.key};
 return {kind:'valid',key:reference.key};
}

// A failed QR decode never silently changes a fiscal document into a receipt without a key.
function reviewFiscalSelection(mode,reference,emission){
 const review=reviewFiscalReference(reference,emission);
 if(mode==='sem_chave')return review.kind==='absent'?{kind:'absent',key:null}:{kind:'conflict',key:null};
 if(mode==='com_chave')return review.kind==='absent'?{kind:'required',key:null}:review;
 return {kind:'choose',key:null};
}

return {reviewFiscalSelection,parseFiscalReference};
})();
// Read a selected image in memory. No upload, vault field, external URL or image cache.
async function readNoteQr(file){
 if(!snapshot||busy||!file)return;
 await run(async()=>{
  const g=generation;let url='',canvas=null,img=null;
  const notice=m=>{if(g===generation&&!document.hidden)$('note-qr-status').textContent=m;};
  try{
   if(file.size<100||file.size>20000000||!/^image\/(jpeg|png|webp|gif|bmp|heic|heif|avif)$/i.test(file.type))throw Error('Selecione uma imagem de até 20 MB, preferencialmente JPG ou PNG.');
   if(typeof window.jsQR!=='function')throw Error('Leitor indisponível. Atualize o modo offline com internet ou cole a chave.');
   notice('Lendo QR Code no aparelho…');
   url=URL.createObjectURL(file);
   img=await new Promise((resolve,reject)=>{const i=new Image();i.onload=()=>resolve(i);i.onerror=()=>reject(Error('Não foi possível abrir a imagem. Use JPG ou PNG.'));i.src=url;});
   if(g!==generation||document.hidden)return;
   if(!img.naturalWidth||!img.naturalHeight||img.naturalWidth*img.naturalHeight>64000000)throw Error('Imagem grande demais. Fotografe apenas o QR Code.');
   const scale=Math.min(1,2048/Math.max(img.naturalWidth,img.naturalHeight));
   canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(img.naturalWidth*scale));canvas.height=Math.max(1,Math.round(img.naturalHeight*scale));
   const ctx=canvas.getContext('2d',{willReadFrequently:true});if(!ctx)throw Error('Leitura indisponível neste navegador.');
   ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height);
   const pixels=ctx.getImageData(0,0,canvas.width,canvas.height),code=window.jsQR(pixels.data,pixels.width,pixels.height,{inversionAttempts:'attemptBoth'});
   if(!code)throw Error('QR Code não localizado. Fotografe apenas o código ou cole a chave.');
   const result=offlineFiscal.parseFiscalReference(code.data);
   if(!result)throw Error('O QR Code não contém uma chave fiscal válida de produção.');
   if(g!==generation||document.hidden)return;
   $('note-mode').value='com_chave';$('note-reference').value=result.key;$('note-confirm').checked=false;
   notice('Chave extraída no aparelho. Confira a nota e a data de emissão. Nenhuma foto foi arquivada.');
  }catch(e){notice(e instanceof Error?e.message:'Falha na leitura local. Cole a chave fiscal.');}
  finally{if(canvas){canvas.width=1;canvas.height=1;}if(img)img.src='';if(url)URL.revokeObjectURL(url);}
 });
}
for(const kind of ['camera','gallery']){
 $('note-qr-'+kind).addEventListener('click',()=>{if(snapshot&&!busy)$('note-qr-'+kind+'-file').click();});
 $('note-qr-'+kind+'-file').addEventListener('change',()=>{const input=$('note-qr-'+kind+'-file'),file=input.files?.[0];input.value='';if(file)void readNoteQr(file);});
}
// Imported XML is interpreted in memory with the shared parser, never uploaded or archived.
let noteXmlPreview=null;
function clearNoteXml(preserveInput=false){
 noteXmlPreview=null;if(!preserveInput)$('note-xml-file').value='';$('note-xml-preview').hidden=true;$('note-xml-summary').textContent='';$('note-xml-items').replaceChildren();$('note-xml-warnings').replaceChildren();$('note-xml-status').textContent='';$('note-xml-state').value='';$('note-xml-due').value='';$('note-xml-paid').value='';$('note-xml-confirm').checked=false;
}
$('note-xml-file').addEventListener('change',()=>{
 const input=$('note-xml-file'),file=input.files?.[0];
 if(!file||!snapshot||busy){input.value='';return;}
 void run(async()=>{
  clearNoteXml(true);const g=generation;
  try{
   if(file.size<50||file.size>2000000)throw Error('XML vazio ou maior que 2 MB.');
   if(typeof window.offlineFiscalXml?.parse!=='function')throw Error('Interpretador indisponível. Atualize a cópia com internet.');
   const bytes=await file.arrayBuffer();if(g!==generation||document.hidden)return;
   const d=window.offlineFiscalXml.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
   if(d.emission>farmDay())throw Error('Data de emissão futura.');
   noteXmlPreview=d;
   $('note-xml-summary').textContent=d.supplier+' · '+d.number+'/'+d.series+' · '+d.emission+' · '+brl(d.totalCents)+' · Chave '+d.key;
   for(const i of d.items){const li=document.createElement('li');li.textContent=i.description+' · '+i.quantity+' '+i.unit+' · '+brl(i.netCents);$('note-xml-items').append(li);}
   for(const warning of d.warnings){const li=document.createElement('li');li.textContent=warning;$('note-xml-warnings').append(li);}
   for(const p of d.installments){const li=document.createElement('li');li.textContent='Parcela '+p.number+' · '+p.due+' · '+brl(p.valueCents);$('note-xml-warnings').append(li);}
   $('note-xml-due').value=d.installments.length===1?d.installments[0].due:'';
   $('note-xml-preview').hidden=false;
   const eligible=d.items.reduce((s,i)=>s+i.netCents,0)===d.totalCents&&d.installments.length<=1&&(!d.installments.length||d.installments[0].valueCents===d.totalCents);
   $('note-xml-status').textContent=eligible?'Confira os dados e informe a situação de pagamento.':'Documento exige revisão manual de valores ou parcelas. Não será convertido automaticamente.';
  }catch(e){if(g===generation&&!document.hidden)$('note-xml-status').textContent=e instanceof Error?e.message:'Não foi possível interpretar o XML.';}
  finally{input.value='';}
 });
});
$('note-xml-clear').addEventListener('click',()=>{if(!busy)clearNoteXml();});
$('note-xml-state').addEventListener('change',()=>{if($('note-xml-state').value!=='pago')$('note-xml-paid').value='';$('note-xml-confirm').checked=false;});
$('note-xml-save').addEventListener('click',()=>run(async()=>{
 if(!snapshot||!vault||!unlockedKey||!noteXmlPreview)return;
 const d=noteXmlPreview,data=snapshot,k=unlockedKey,previous=vault,g=generation,rows=data.noteDrafts||[],state=$('note-xml-state').value,due=$('note-xml-due').value,paid=$('note-xml-paid').value;
 const msg=m=>{$('note-xml-status').textContent=m;status(m);};
 if(d.items.reduce((s,i)=>s+i.netCents,0)!==d.totalCents||d.installments.length>1||d.installments.length===1&&(d.installments[0].valueCents!==d.totalCents||due!==d.installments[0].due)){msg('Documento exige revisão manual de valores ou parcelas.');return;}
 if(!['pago','pendente'].includes(state)||due&&(!feedDate(due)||due<d.emission)||paid&&(!feedDate(paid)||paid<d.emission||paid>farmDay())||state==='pago'&&!paid||state==='pendente'&&(!due||paid)||!$('note-xml-confirm').checked){msg('Confira pagamento, vencimento e confirmação.');return;}
 const normalize=v=>String(v||'').trim().toLocaleLowerCase('pt-BR').replace(/\s+/g,' ');
 if(rows.length>=10000){msg('Limite de documentos locais. Pendências preservadas.');return;}
 if([...rows,...(data.noteReviewed||[]).filter(x=>x.resolution==='confirmado')].some(x=>x.chave===d.key||!x.chave&&normalize(x.fornecedor)===normalize(d.supplier)&&x.data_emissao===d.emission&&x.total_centavos===d.totalCents)){msg('Documento semelhante ou chave fiscal já guardada.');return;}
 const draft={id:crypto.randomUUID(),modo_fiscal:'com_chave',chave:d.key,fornecedor:d.supplier,numero_documento:d.number+'-'+d.series,data_emissao:d.emission,descricao:'Compra XML '+d.number+'/'+d.series,total_centavos:d.totalCents,categoria:'Outros',centro_custo_id:null,centro_nome:null,status:state,vencimento:due||null,pagamento:paid||null,destino_custo_venda:'revisar',origem:'xml',itens:d.items.map(i=>({descricao:i.description,quantidade:i.quantity,unidade:i.unit,valor_centavos:i.netCents,categoria:'Outros',centro_custo_id:null,centro_nome:null,destino_custo_venda:'revisar'})),createdAt:new Date().toISOString()};
 const updated={...data,noteDrafts:[...rows,draft]},next=await seal(updated,k,previous.salt);await write(next,previous);show(updated,k,next,g);
 if(g!==generation||document.hidden)return;
 clearNoteXml();$('note-feedback').textContent='XML guardado. Revise os centros e destinos de cada item antes de lançar.';status('XML guardado. Revise os centros e destinos de cada item antes de lançar.');
}));
const noteReasons=['identificador_reutilizado','registro_alterado_ou_excluido','centro_custo_indisponivel','despesa_semelhante','documento_semelhante','dados_invalidos'];
const noteReason=c=>({identificador_reutilizado:'identificador reutilizado',registro_alterado_ou_excluido:'registro oficial alterado',centro_custo_indisponivel:'centro de custo indisponível',despesa_semelhante:'despesa semelhante no financeiro',documento_semelhante:'documento semelhante ou chave já registrada',dados_invalidos:'dados inválidos'})[c]||'conferir documento oficial';
const noteDescription=d=>d.fornecedor+' · '+d.data_emissao+' · '+brl(d.total_centavos);
function noteReady(d,data){
 if(d.conflict)return false;
 // A transmission already attempted must replay the original payload, even if a refreshed center is inactive.
 if(d.envioIniciado)return Array.isArray(d.itens)&&d.itens.length>0;
 return !!d.detalhadoEm&&Array.isArray(d.itens)&&d.itens.length>=1&&d.itens.length<=40&&d.itens.reduce((sum,i)=>sum+i.valor_centavos,0)===d.total_centavos&&d.itens.every(i=>i.categoria?.trim()&&i.categoria.length<=100&&i.destino_custo_venda!=='revisar'&&(data.centers||[]).some(c=>c.id===i.centro_custo_id&&c.ativo===true));
}
function renderNotes(){
 const data=snapshot,rows=data.noteDrafts||[],selected=$('note-center').value,centers=(data.centers||[]).filter(c=>c.ativo===true);
 $('note-center').replaceChildren(new Option('A classificar / sem centro',''),...centers.map(c=>new Option(c.nome,c.id)));
 if(centers.some(c=>c.id===selected))$('note-center').value=selected;
 $('note-day').max=farmDay();if(!$('note-day').value)$('note-day').value=farmDay();
 $('note-pending').textContent=rows.length+' documento(s) local(is) · '+brl(rows.reduce((a,d)=>a+d.total_centavos,0))+' aguardando revisão.';
 $('note-drafts').replaceChildren(...rows.map(d=>{const li=document.createElement('li');li.textContent=d.fornecedor+' · '+d.data_emissao+' · '+d.descricao+' · '+brl(d.total_centavos)+' · '+(d.chave?'Chave '+d.chave:'Sem chave')+' · '+(d.status==='pago'?'Pago':'A pagar em '+d.vencimento)+' · '+(d.centro_nome||'Sem centro')+' · '+expenseDestinations[d.destino_custo_venda]+' · '+(d.conflict?'Revisão necessária: '+noteReason(d.conflict):d.envioIniciado?'Envio iniciado — repetir sem alterar':noteReady(d,data)?'Pronto para envio':'Não lançado — detalhe e classifique');const detail=document.createElement('p');detail.textContent=Array.isArray(d.itens)&&d.itens.length?d.itens.length+' item(ns) detalhado(s)':'Resumo sem itens detalhados';const b=document.createElement('button');b.type='button';b.textContent='Detalhar itens';b.dataset.noteId=d.id;b.disabled=busy;b.addEventListener('click',()=>editNoteItems(d.id));li.append(detail);if(!d.envioIniciado&&!d.conflict)li.append(b);if(d.conflict){const review=document.createElement('button');review.type='button';review.textContent='Revisar conflito da nota';review.disabled=busy;review.addEventListener('click',()=>reviewNote(d.id));li.append(review);const link=document.createElement('a');link.href='/painel/notas/conferir';link.textContent='Consultar compras semelhantes online';li.append(link);if((d.chave||d.numero_documento)&&d.conflict==='documento_semelhante'&&!d.revisao){const distinct=document.createElement('button');distinct.type='button';distinct.textContent=d.chave?'Conferir compra com chave diferente':'Conferir recibo numerado diferente';distinct.disabled=busy;distinct.addEventListener('click',()=>reviewDistinctNote(d.id));li.append(distinct);}}if(Array.isArray(d.itens)&&d.itens.length){const list=document.createElement('ul');for(const i of d.itens){const item=document.createElement('li');item.textContent=i.descricao+' · '+(i.quantidade===null?'Quantidade não informada':feedQuantity(i.quantidade)+' '+i.unidade)+' · '+brl(i.valor_centavos)+' · '+(i.centro_nome||'Sem centro')+' · '+expenseDestinations[i.destino_custo_venda];list.append(item);}li.append(list);}return li;}));
 $('note-reviewed').replaceChildren(...(data.noteReviewed||[]).map(d=>{const li=document.createElement('li');li.textContent=noteDescription(d)+(d.numero_documento?' · Documento '+d.numero_documento:'')+' · '+(d.resolution==='confirmado'?'Confirmado no financeiro':'Encerrado localmente após revisão')+(d.revisao?' · Revisão: '+d.revisao.justificativa:'');return li;}));
 $('notes').hidden=false;connection();
}
// A summary remains a draft until the item breakdown reconciles exactly with the document total.
let noteEditingId=null;
function clearNoteEditor(){
 noteEditingId=null;$('note-editor').hidden=true;$('note-editor-title').textContent='';$('note-item-fields').replaceChildren();$('note-item-total').textContent='';$('note-item-feedback').textContent='';
}
function noteItemSum(){
 const d=(snapshot?.noteDrafts||[]).find(x=>x.id===noteEditingId);
 if(!d)return;
 let sum=0,valid=true;
 for(const row of $('note-item-fields').children){
  const raw=row.querySelector('[data-field="amount"]').value.trim(),v=Number(raw),c=Math.round(v*100);
  if(!raw||!Number.isSafeInteger(c)||c<1||c>1000000000||Math.abs(v*100-c)>1e-5){valid=false;continue;}sum+=c;
 }
 $('note-item-total').textContent='Total da nota: '+brl(d.total_centavos)+' · Soma dos itens: '+brl(sum)+' · Diferença: '+brl(d.total_centavos-sum)+(valid?'':' · Confira os valores');
}
function addNoteItem(item={}){
 if(!snapshot||!noteEditingId||$('note-item-fields').children.length>=40)return;
 const row=document.createElement('fieldset');row.className='note-item';const legend=document.createElement('legend');legend.textContent='Item da nota';row.append(legend);
 function field(label,key,value,options=null){
  const lab=document.createElement('label');lab.textContent=label;
  const el=document.createElement(options?'select':'input');el.dataset.field=key;
  if(options)el.replaceChildren(...options.map(([id,name])=>new Option(name,id)));
  else{el.type=['quantity','amount'].includes(key)?'number':'text';if(el.type==='number'){el.step=key==='amount'?'0.01':'0.000001';el.min=key==='amount'?'0.01':'0.000001';el.inputMode='decimal';}else el.maxLength=key==='description'?180:key==='unit'?40:120;}
  el.value=value??'';lab.append(el);row.append(lab);return el;
 }
 field('Descrição','description',item.descricao);
 field('Quantidade (opcional)','quantity',item.quantidade);
 field('Unidade (se houver quantidade)','unit',item.unidade);
 field('Valor total do item (R$)','amount',item.valor_centavos==null?'':String(item.valor_centavos/100));
 field('Categoria','category',item.categoria);
 const centers=(snapshot.centers||[]).filter(c=>c.ativo===true);
 const opts=[['','A classificar / sem centro'],...centers.map(c=>[c.id,c.nome])];
 if(item.centro_custo_id&&!centers.some(c=>c.id===item.centro_custo_id))opts.push([item.centro_custo_id,(item.centro_nome||'Centro anterior')+' (indisponível)']);
 field('Centro de custo','center',item.centro_custo_id,opts);
 field('Destino do custo','destination',item.destino_custo_venda||'revisar',Object.entries(expenseDestinations));
 const remove=document.createElement('button');remove.type='button';remove.textContent='Remover item';remove.addEventListener('click',()=>{if(busy)return;row.remove();noteItemSum();});row.append(remove);
 row.addEventListener('input',noteItemSum);$('note-item-fields').append(row);noteItemSum();
}
function editNoteItems(id){
 if(busy||!snapshot||!unlockedKey||!vault)return;
 if(noteEditingId&&noteEditingId!==id&&!confirm('Descartar alterações ainda não salvas nos itens?'))return;
 if(noteEditingId===id)return;
 const d=(snapshot.noteDrafts||[]).find(x=>x.id===id);if(!d||d.envioIniciado||d.conflict)return;
 clearNoteEditor();noteEditingId=id;
 $('note-editor-title').textContent='Itens de '+d.fornecedor+' · '+d.data_emissao;
 $('note-editor').hidden=false;
 const saved=d.itens||[];
 if(saved.length)saved.forEach(addNoteItem);
 else addNoteItem({descricao:d.descricao,categoria:d.categoria,centro_custo_id:d.centro_custo_id,centro_nome:d.centro_nome,destino_custo_venda:d.destino_custo_venda,valor_centavos:d.total_centavos});
 noteItemSum();
}
$('note-add-item').addEventListener('click',()=>{if(!busy)addNoteItem();});
$('note-cancel-items').addEventListener('click',()=>{if(!busy&&confirm('Fechar o detalhamento sem salvar as alterações atuais?'))clearNoteEditor();});
$('note-save-items').addEventListener('click',()=>run(async()=>{
 if(!snapshot||!vault||!unlockedKey||!noteEditingId)throw new Error('Cópia bloqueada');
 const data=snapshot,k=unlockedKey,previous=vault,g=generation,id=noteEditingId,d=(data.noteDrafts||[]).find(x=>x.id===id),rows=[...$('note-item-fields').children],items=[];
 const msg=m=>{$('note-item-feedback').textContent=m;status(m);};
 if(!d||d.envioIniciado||d.conflict||rows.length<1||rows.length>40){msg('Informe de 1 a 40 itens.');return;}
 for(const row of rows){
  const f=name=>row.querySelector('[data-field="'+name+'"]').value.trim(),description=f('description'),rawQty=f('quantity'),qty=rawQty?Number(rawQty):null,unit=f('unit'),amount=Number(f('amount')),cents=Math.round(amount*100),category=f('category'),center=f('center'),destination=f('destination'),c=(data.centers||[]).find(x=>x.id===center&&x.ativo===true);
  if(!description||description.length>180||!category||category.length>100||!Number.isSafeInteger(cents)||cents<1||cents>1000000000||Math.abs(amount*100-cents)>1e-5||qty!==null&&(!Number.isFinite(qty)||qty<0.000001||qty>1000000000||Math.abs(qty*1000000-Math.round(qty*1000000))>=0.00001||!unit)||qty===null&&unit||unit.length>40||center&&!c||!Object.hasOwn(expenseDestinations,destination)){msg('Confira os campos, valores e unidades de cada item.');return;}
  items.push({descricao:description,quantidade:qty,unidade:unit||null,valor_centavos:cents,categoria:category,centro_custo_id:center||null,centro_nome:c?.nome||null,destino_custo_venda:destination});
 }
 if(items.reduce((a,i)=>a+i.valor_centavos,0)!==d.total_centavos){msg('A soma dos itens deve ser exatamente igual ao total da nota. Confira descontos, frete e ajustes.');return;}
 const updated={...data,noteDrafts:data.noteDrafts.map(x=>x.id===id?{...x,itens:items,detalhadoEm:new Date().toISOString()}:x)},next=await seal(updated,k,previous.salt);await write(next,previous);show(updated,k,next,g);
 if(g!==generation||document.hidden)return;
 clearNoteEditor();$('note-feedback').textContent='Itens guardados. Documento continua aguardando lançamento oficial.';status('Itens guardados. Documento continua aguardando lançamento oficial.');
}));
$('note-mode').addEventListener('change',()=>{if($('note-mode').value==='sem_chave')$('note-reference').value='';});
$('note-state').addEventListener('change',()=>{if($('note-state').value!=='pago')$('note-paid').value='';});
$('save-note').addEventListener('click',()=>run(async()=>{
 if(!snapshot||!unlockedKey||!vault)throw new Error('Cópia bloqueada');
 const data=snapshot,k=unlockedKey,previous=vault,g=generation,field=n=>$('note-'+n).value.trim(),supplier=field('supplier'),number=field('number'),mode=field('mode'),reference=field('reference'),day=field('day'),description=field('description'),amount=Number(field('amount')),cents=Math.round(amount*100),category=field('category'),center=field('center'),state=field('state'),due=field('due'),paid=field('paid'),destination=field('destination');
 const msg=m=>{$('note-feedback').textContent=m;status(m);},centerRow=(data.centers||[]).find(c=>c.id===center&&c.ativo===true);
 if(!supplier||supplier.length>180||number.length>80||!description||description.length>180||!category||category.length>120||!feedDate(day)||day>farmDay()||!Number.isSafeInteger(cents)||cents<1||cents>1000000000||Math.abs(amount*100-cents)>1e-5||!['pago','pendente'].includes(state)||due&&(!feedDate(due)||due<day)||paid&&(!feedDate(paid)||paid<day||paid>farmDay())||state==='pago'&&!paid||state==='pendente'&&(!due||paid)||center&&!centerRow||!Object.hasOwn(expenseDestinations,destination)||!$('note-confirm').checked){msg('Confira fornecedor, valor, datas, classificação e confirmação.');return;}
 const fiscal=offlineFiscal.reviewFiscalSelection(mode,reference,day);
 if(!['valid','absent'].includes(fiscal.kind)){msg(fiscal.kind==='date_mismatch'?'O mês de emissão diverge da chave fiscal.':'Escolha a identificação e informe uma chave fiscal válida ou declare que não há chave.');return;}
 const rows=data.noteDrafts||[],normalize=v=>String(v||'').trim().toLocaleLowerCase('pt-BR').replace(/\s+/g,' ');
 if(rows.length>=10000){msg('Limite de documentos locais. Pendências preservadas.');return;}
 if([...rows,...(data.noteReviewed||[]).filter(x=>x.resolution==='confirmado')].some(d=>fiscal.key&&d.chave===fiscal.key||normalize(d.fornecedor)===normalize(supplier)&&d.data_emissao===day&&d.total_centavos===cents&&(!d.numero_documento||!number||normalize(d.numero_documento)===normalize(number)))){msg('Documento semelhante ou chave fiscal já guardada. Confira antes de registrar novamente.');return;}
 const draft={id:crypto.randomUUID(),modo_fiscal:mode,chave:fiscal.key,fornecedor:supplier,numero_documento:number||null,data_emissao:day,descricao:description,total_centavos:cents,categoria:category,centro_custo_id:center||null,centro_nome:centerRow?.nome||null,status:state,vencimento:due||null,pagamento:paid||null,destino_custo_venda:destination,createdAt:new Date().toISOString()};
 const updated={...data,noteDrafts:[...rows,draft]},next=await seal(updated,k,previous.salt);await write(next,previous);show(updated,k,next,g);
 if(g!==generation||document.hidden)return;
 for(const id of ['supplier','number','reference','description','amount','due','paid'])$('note-'+id).value='';$('note-mode').value='';$('note-state').value='';$('note-confirm').checked=false;msg('Documento guardado no aparelho. Nenhuma despesa ou entrada de estoque criada.');
}));
// Fiscal posting is explicit, not an automatic reconnect action. Freeze the draft before first HTTP attempt.
async function synchronizeNotes(){
 if(busy||!snapshot||!vault||!unlockedKey||!ready||!navigator.onLine||noteEditingId)return;
 const eligible=(snapshot.noteDrafts||[]).filter(d=>noteReady(d,snapshot));
 if(!eligible.length)return;
 if(!confirm('Enviar '+Math.min(eligible.length,20)+' nota(s) revisada(s) ao financeiro? A compra será lançada por item. O recebimento físico no estoque é separado.'))return;
 await run(async()=>{
  const g=generation,k=unlockedKey;let data=snapshot,previous=vault,confirmed=0;
  const feedback=m=>{if(g===generation&&!document.hidden)$('note-sync-status').textContent=m;};
  const pending=eligible.sort((a,b)=>a.data_emissao.localeCompare(b.data_emissao)||a.createdAt.localeCompare(b.createdAt)).slice(0,20);
  for(let draft of pending){
   if(g!==generation||document.hidden||!navigator.onLine)return;
   if((data.noteReviewed||[]).length>=10000){feedback('Limite do histórico local. Pendências preservadas.');return;}
   if(!draft.envioIniciado){
    draft={...draft,envioIniciado:true};const updated={...data,noteDrafts:data.noteDrafts.map(x=>x.id===draft.id?draft:x)};
    const next=await seal(updated,k,previous.salt);await write(next,previous);data=updated;previous=next;show(data,k,next,g);
   }
   if(g!==generation||document.hidden)return;
   const documento={modo_fiscal:draft.modo_fiscal,chave:draft.chave,fornecedor:draft.fornecedor,numero_documento:draft.numero_documento,data_emissao:draft.data_emissao,status:draft.status,vencimento:draft.vencimento,pagamento:draft.pagamento,total_centavos:draft.total_centavos,itens:draft.itens.map(i=>({descricao:i.descricao,categoria:i.categoria,centro_custo_id:i.centro_custo_id,destino:i.destino_custo_venda,valor_centavos:i.valor_centavos,quantidade:i.quantidade,unidade:i.unidade})),...(draft.revisao?{revisao:draft.revisao}:{})};
   let response,result;
   try{response=await fetch('/api/offline/notas',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({owner:data.owner,farm:data.farm.id,id:draft.id,documento}),signal:AbortSignal.timeout(20000)});result=await response.json();}
   catch{feedback('Envio interrompido. Pendências preservadas; repita o envio sem alterar os dados.');return;}
   if(!response.ok){feedback('Sincronização indisponível. Pendências preservadas. Confira a conta e tente novamente.');return;}
   if(!result||result.id!==draft.id||!(result.status==='confirmado'&&typeof result.reenvio==='boolean'&&typeof result.nota_id==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(result.nota_id)||result.status==='conflito'&&noteReasons.includes(result.motivo))){feedback('Resposta não confirmada. Pendências preservadas.');return;}
   if(g!==generation||document.hidden)return;
   const ok=result.status==='confirmado',updated={...data,noteDrafts:ok?data.noteDrafts.filter(x=>x.id!==draft.id):data.noteDrafts.map(x=>x.id===draft.id?{...x,conflict:result.motivo}:x),noteReviewed:ok?[...(data.noteReviewed||[]),{...draft,resolution:'confirmado',nota_id:result.nota_id,reviewedAt:new Date().toISOString()}]:data.noteReviewed||[]};
   const next=await seal(updated,k,previous.salt);await write(next,previous);data=updated;previous=next;show(data,k,next,g);
   if(!ok){feedback('Conflito: '+noteReason(result.motivo)+'. Confira o histórico fiscal antes de prosseguir.');return;}confirmed++;
  }
  feedback(confirmed+' nota(s) confirmada(s) no financeiro. '+(data.noteDrafts||[]).length+' documento(s) ainda no aparelho. Receba fisicamente os produtos no estoque online.');
 });
}
async function reviewDistinctNote(id){
 if(busy||!snapshot||!vault||!unlockedKey||!navigator.onLine)return;
 const draft=(snapshot.noteDrafts||[]).find(d=>d.id===id&&(d.chave||d.numero_documento)&&d.conflict==='documento_semelhante'&&!d.revisao);if(!draft)return;
 let comparison;
 if(draft.chave){const key=prompt('Consulte o histórico fiscal online. Digite a chave de 44 posições da outra nota que você conferiu. Não use a chave desta nota.');if(!key)return;const parsed=offlineFiscal.parseFiscalReference(key);if(!parsed||parsed.key===draft.chave){status('A outra nota deve ter chave fiscal válida e diferente.');return;}comparison={chave_comparada:parsed.key};}
 else{const id=prompt('Na consulta de compras semelhantes, copie o identificador do DOCUMENTO FISCAL sem chave com outro número de recibo. Confira os originais antes de continuar.');if(!id)return;if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id.trim())){status('Identificador inválido. Pendência preservada.');return;}comparison={nota_comparada_id:id.trim()};}
 const reason=prompt('Explique por que são compras diferentes (15 a 500 caracteres). Não informe dados bancários ou senhas.');
 if(!reason||reason.trim().length<15||reason.length>500){status('Informe uma justificativa válida. Pendência preservada.');return;}
 if(!confirm('Conferi os documentos originais: são compras distintas. A justificativa será auditada; a mesma chave continuará bloqueada.'))return;
 await run(async()=>{const data=snapshot,k=unlockedKey,previous=vault,g=generation;
  const updated={...data,noteDrafts:data.noteDrafts.map(d=>d.id===id?{...d,conflict:null,revisao:{...comparison,justificativa:reason.trim()}}:d)};
  const next=await seal(updated,k,previous.salt);await write(next,previous);show(updated,k,next,g);if(g===generation)status('Revisão guardada. Envie a nota novamente para validação oficial.');
 });
}
async function reviewNote(id){
 if(busy||!snapshot||!vault||!unlockedKey)return;
 const draft=(snapshot.noteDrafts||[]).find(d=>d.id===id&&d.conflict);if(!draft)return;
 if(prompt('Confira o histórico fiscal e o financeiro antes de encerrar '+noteDescription(draft)+'. Esta ação não altera o servidor. Digite ENCERRAR:')!=='ENCERRAR')return;
 await run(async()=>{const data=snapshot,k=unlockedKey,previous=vault,g=generation,history=data.noteReviewed||[];
  if(history.length>=10000){status('Limite do histórico local. Pendências preservadas.');return;}
  const updated={...data,noteDrafts:data.noteDrafts.filter(d=>d.id!==id),noteReviewed:[...history,{...draft,resolution:'encerrado_localmente',reviewedAt:new Date().toISOString()}]};
  const next=await seal(updated,k,previous.salt);await write(next,previous);show(updated,k,next,g);if(g===generation)status('Pendência fiscal encerrada localmente. Servidor não alterado.');
 });
}
$('note-sync').addEventListener('click',synchronizeNotes);
// Milk uses a separate queue; a disabled milk endpoint must not block weighings.
async function synchronizeMilk(){
 if(busy||!snapshot||!unlockedKey||!vault||!navigator.onLine||!ready)return;
 await run(async()=>{
  const g=generation,k=unlockedKey;let data=snapshot,previous=vault,confirmed=0,conflicts=0;
  const pending=(data.milkDrafts||[]).filter(d=>!d.conflict).slice(0,50);
  const feedback=m=>{if(g===generation&&!document.hidden)$('milk-sync-status').textContent=m;};
  for(const draft of pending){
   if(g!==generation||document.hidden||!navigator.onLine)break;
   if((data.milkReviewed||[]).length>=10000){feedback('Limite do histórico local. Pendências preservadas.');return;}
   feedback('Enviando produção de leite '+(confirmed+conflicts+1)+' de '+pending.length+'…');
   let response,result;
   try{
    response=await fetch('/api/offline/leite',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({owner:data.owner,farm:data.farm.id,id:draft.id,animal_id:null,turno:'total_dia',data_producao:draft.data_producao,litros:draft.litros,preco_litro:draft.preco_litro}),signal:AbortSignal.timeout(15000)});
    result=await response.json();
   }catch{feedback('Envio interrompido. Pendências preservadas; tente novamente.');return;}
   if(!response.ok){feedback(response.status===401||response.status===403?'Entre novamente na conta correta. Pendências preservadas.':'Sincronização indisponível. Pendências preservadas.');return;}
   if(!result||result.id!==draft.id||!(result.status==='confirmado'&&typeof result.reenvio==='boolean'||result.status==='conflito'&&milkReasons.includes(result.motivo))){feedback('Resposta não confirmada. Pendências preservadas.');return;}
   if(g!==generation||document.hidden)return;
   const ok=result.status==='confirmado';
   const updated={...data,milkDrafts:ok?data.milkDrafts.filter(d=>d.id!==draft.id):data.milkDrafts.map(d=>d.id===draft.id?{...d,conflict:result.motivo}:d),milkReviewed:ok?[...(data.milkReviewed||[]),{...draft,resolution:'confirmado',reviewedAt:new Date().toISOString()}]:data.milkReviewed||[]};
   const next=await seal(updated,k,previous.salt);await write(next,previous);
   data=updated;previous=next;show(data,k,next,g);if(ok)confirmed++;else conflicts++;
  }
  feedback(confirmed+' confirmado(s), '+conflicts+' conflito(s). '+(data.milkDrafts||[]).length+' ainda no aparelho.');
 });
}
async function reviewMilk(id){
 if(busy||!snapshot||!unlockedKey||!vault)return;
 const d=(snapshot.milkDrafts||[]).find(x=>x.id===id&&x.conflict);
 if(!d)return;
 if(prompt('Confira a produção oficial no módulo Leite antes de encerrar '+milkDescription(d)+'. Esta ação não altera o servidor. Digite ENCERRAR:')!=='ENCERRAR')return;
 await run(async()=>{
  if(!snapshot||!vault||!unlockedKey||!(snapshot.milkDrafts||[]).some(x=>x.id===id&&x.conflict))return;
  const g=generation,k=unlockedKey,previous=vault,history=snapshot.milkReviewed||[];
  if(history.length>=10000){milkStatus('Limite do histórico local. Pendências preservadas.');return;}
  const updated={...snapshot,milkDrafts:snapshot.milkDrafts.filter(x=>x.id!==id),milkReviewed:[...history,{...d,resolution:'encerrado_localmente',reviewedAt:new Date().toISOString()}]};
  const next=await seal(updated,k,previous.salt);await write(next,previous);show(updated,k,next,g);if(g===generation)milkStatus('Pendência encerrada localmente. Servidor não alterado.');
 });
}
$('milk-sync').addEventListener('click',synchronizeMilk);
$('milk-auto-sync').addEventListener('change',()=>{if($('milk-auto-sync').checked&&navigator.onLine)synchronizeMilk();});
async function synchronizeExpense(){
 if(busy||!snapshot||!unlockedKey||!vault||!navigator.onLine||!ready)return;
 await run(async()=>{
  const g=generation,k=unlockedKey;let data=snapshot,previous=vault,confirmed=0,conflicts=0;
  const pending=(data.expenseDrafts||[]).filter(d=>!d.conflict).slice(0,50);
  const feedback=m=>{if(g===generation&&!document.hidden)$('expense-sync-status').textContent=m;};
  for(const draft of pending){
   if(g!==generation||document.hidden||!navigator.onLine)break;
   if((data.expenseReviewed||[]).length>=10000){feedback('Limite do histórico local. Pendências preservadas.');return;}
   feedback('Enviando despesa '+(confirmed+conflicts+1)+' de '+pending.length+'…');
   let response,result;
   try{
    response=await fetch('/api/offline/despesas',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({owner:data.owner,farm:data.farm.id,id:draft.id,tipo:'despesa',descricao:draft.descricao,categoria:draft.categoria,valor_centavos:draft.valor_centavos,data_competencia:draft.data_competencia,data_vencimento:draft.data_vencimento,data_pagamento:draft.data_pagamento,status:draft.status,fornecedor_cliente:draft.fornecedor_cliente,centro_custo_id:draft.centro_custo_id,destino_custo_venda:draft.destino_custo_venda}),signal:AbortSignal.timeout(15000)});
    result=await response.json();
   }catch{feedback('Envio interrompido. Pendências preservadas; tente novamente.');return;}
   if(!response.ok){feedback(response.status===401||response.status===403?'Entre novamente na conta correta. Pendências preservadas.':'Sincronização indisponível. Pendências preservadas.');return;}
   if(!result||result.id!==draft.id||!(result.status==='confirmado'&&typeof result.reenvio==='boolean'||result.status==='conflito'&&expenseReasons.includes(result.motivo))){feedback('Resposta não confirmada. Pendências preservadas.');return;}
   if(g!==generation||document.hidden)return;
   const ok=result.status==='confirmado';
   const updated={...data,expenseDrafts:ok?data.expenseDrafts.filter(d=>d.id!==draft.id):data.expenseDrafts.map(d=>d.id===draft.id?{...d,conflict:result.motivo}:d),expenseReviewed:ok?[...(data.expenseReviewed||[]),{...draft,resolution:'confirmado',reviewedAt:new Date().toISOString()}]:data.expenseReviewed||[]};
   const next=await seal(updated,k,previous.salt);await write(next,previous);
   data=updated;previous=next;show(data,k,next,g);if(ok)confirmed++;else conflicts++;
  }
  feedback(confirmed+' confirmado(s), '+conflicts+' conflito(s). '+(data.expenseDrafts||[]).length+' ainda no aparelho.');
 });
}
async function reviewExpense(id){
 if(busy||!snapshot||!unlockedKey||!vault)return;
 const d=(snapshot.expenseDrafts||[]).find(x=>x.id===id&&x.conflict);
 if(!d)return;
 if(prompt('Confira a despesa oficial no módulo Financeiro antes de encerrar '+expenseDescription(d)+'. Esta ação não altera o servidor. Digite ENCERRAR:')!=='ENCERRAR')return;
 await run(async()=>{
  if(!snapshot||!vault||!unlockedKey||!(snapshot.expenseDrafts||[]).some(x=>x.id===id&&x.conflict))return;
  const g=generation,k=unlockedKey,previous=vault,history=snapshot.expenseReviewed||[];
  if(history.length>=10000){expenseStatus('Limite do histórico local. Pendências preservadas.');return;}
  const updated={...snapshot,expenseDrafts:snapshot.expenseDrafts.filter(x=>x.id!==id),expenseReviewed:[...history,{...d,resolution:'encerrado_localmente',reviewedAt:new Date().toISOString()}]};
  const next=await seal(updated,k,previous.salt);await write(next,previous);show(updated,k,next,g);if(g===generation)expenseStatus('Pendência encerrada localmente. Servidor não alterado.');
 });
}
$('expense-sync').addEventListener('click',synchronizeExpense);
$('expense-auto-sync').addEventListener('change',()=>{if($('expense-auto-sync').checked&&navigator.onLine)synchronizeExpense();});
async function synchronizeFeed(){
 if(busy||!snapshot||!unlockedKey||!vault||!navigator.onLine||!ready)return;
 await run(async()=>{
  const g=generation,k=unlockedKey;let data=snapshot,previous=vault,confirmed=0,conflicts=0;
  const pending=(data.feedDrafts||[]).filter(d=>!d.conflict).sort((a,b)=>a.data_consumo.localeCompare(b.data_consumo)||a.createdAt.localeCompare(b.createdAt)).slice(0,50);
  const feedback=m=>{if(g===generation&&!document.hidden)$('feed-sync-status').textContent=m;};
  for(const draft of pending){
   if(g!==generation||document.hidden||!navigator.onLine)break;
   if((data.feedReviewed||[]).length>=10000){feedback('Limite do histórico local. Pendências preservadas.');return;}
   feedback('Enviando consumo '+(confirmed+conflicts+1)+' de '+pending.length+'…');
   let response,result;
   try{
    response=await fetch('/api/offline/consumos',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({owner:data.owner,farm:data.farm.id,id:draft.id,plano_id:draft.plano_id,lote_id:draft.lote_id,estoque_id:draft.estoque_id,data_consumo:draft.data_consumo,quantidade_gramas:draft.quantidade_gramas,cabecas:draft.cabecas,observacoes:draft.observacoes,destino_custo_venda:draft.destino_custo_venda}),signal:AbortSignal.timeout(15000)});
    result=await response.json();
   }catch{feedback('Envio interrompido. Pendências preservadas; tente novamente.');return;}
   if(!response.ok){feedback(response.status===401||response.status===403?'Entre novamente na conta correta. Pendências preservadas.':'Sincronização indisponível. Pendências preservadas.');return;}
   if(!result||result.id!==draft.id||!(result.status==='confirmado'&&typeof result.reenvio==='boolean'||result.status==='conflito'&&feedReasons.includes(result.motivo))){feedback('Resposta não confirmada. Pendências preservadas.');return;}
   if(g!==generation||document.hidden)return;
   const ok=result.status==='confirmado';
   const updated={...data,feedDrafts:ok?data.feedDrafts.filter(d=>d.id!==draft.id):data.feedDrafts.map(d=>d.id===draft.id?{...d,conflict:result.motivo}:d),feedReviewed:ok?[...(data.feedReviewed||[]),{...draft,resolution:'confirmado',reviewedAt:new Date().toISOString()}]:data.feedReviewed||[]};
   const next=await seal(updated,k,previous.salt);await write(next,previous);
   data=updated;previous=next;show(data,k,next,g);if(ok)confirmed++;else conflicts++;
  }
  feedback(confirmed+' confirmado(s), '+conflicts+' conflito(s). '+(data.feedDrafts||[]).length+' ainda no aparelho. Atualize a cópia para consultar o saldo oficial.');
 });
}
async function reviewFeed(id){
 if(busy||!snapshot||!unlockedKey||!vault)return;
 const d=(snapshot.feedDrafts||[]).find(x=>x.id===id&&x.conflict);
 if(!d)return;
 if(prompt('Confira o consumo e estoque oficiais no módulo Alimentação antes de encerrar '+feedDescription(d)+'. Esta ação não altera o servidor. Digite ENCERRAR:')!=='ENCERRAR')return;
 await run(async()=>{
  if(!snapshot||!vault||!unlockedKey||!(snapshot.feedDrafts||[]).some(x=>x.id===id&&x.conflict))return;
  const g=generation,k=unlockedKey,previous=vault,history=snapshot.feedReviewed||[];
  if(history.length>=10000){feedStatus('Limite do histórico local. Pendências preservadas.');return;}
  const updated={...snapshot,feedDrafts:snapshot.feedDrafts.filter(x=>x.id!==id),feedReviewed:[...history,{...d,resolution:'encerrado_localmente',reviewedAt:new Date().toISOString()}]};
  const next=await seal(updated,k,previous.salt);await write(next,previous);show(updated,k,next,g);if(g===generation)feedStatus('Pendência encerrada localmente. Servidor não alterado.');
 });
}
$('feed-sync').addEventListener('click',synchronizeFeed);
$('feed-auto-sync').addEventListener('change',()=>{if($('feed-auto-sync').checked&&navigator.onLine)synchronizeFeed();});
async function synchronizeSilage(){
 if(busy||!snapshot||!unlockedKey||!vault||!navigator.onLine||!ready)return;
 await run(async()=>{
  const g=generation,k=unlockedKey;let data=snapshot,previous=vault,confirmed=0,conflicts=0;
  const pending=(data.silageDrafts||[]).filter(d=>!d.conflict).sort((a,b)=>a.data_movimento.localeCompare(b.data_movimento)||a.createdAt.localeCompare(b.createdAt)).slice(0,50);
  const feedback=m=>{if(g===generation&&!document.hidden)$('silage-sync-status').textContent=m;};
  for(const draft of pending){
   if(g!==generation||document.hidden||!navigator.onLine)break;
   if((data.silageReviewed||[]).length>=10000){feedback('Limite do histórico local. Pendências preservadas.');return;}
   feedback('Enviando fornecimento '+(confirmed+conflicts+1)+' de '+pending.length+'…');
   let response,result;
   try{
    response=await fetch('/api/offline/silagem',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({owner:data.owner,farm:data.farm.id,id:draft.id,silo_id:draft.silo_id,lote_id:draft.lote_id,data_movimento:draft.data_movimento,quantidade_gramas:draft.quantidade_gramas,cabecas:draft.cabecas,observacoes:draft.observacoes,destino_custo_venda:draft.destino_custo_venda}),signal:AbortSignal.timeout(15000)});
    result=await response.json();
   }catch{feedback('Envio interrompido. Pendências preservadas; tente novamente.');return;}
   if(!response.ok){feedback(response.status===401||response.status===403?'Entre novamente na conta correta. Pendências preservadas.':'Sincronização indisponível. Pendências preservadas.');return;}
   if(!result||result.id!==draft.id||!(result.status==='confirmado'&&typeof result.reenvio==='boolean'||result.status==='conflito'&&silageReasons.includes(result.motivo))){feedback('Resposta não confirmada. Pendências preservadas.');return;}
   if(g!==generation||document.hidden)return;
   const ok=result.status==='confirmado';
   const updated={...data,silageDrafts:ok?data.silageDrafts.filter(d=>d.id!==draft.id):data.silageDrafts.map(d=>d.id===draft.id?{...d,conflict:result.motivo}:d),silageReviewed:ok?[...(data.silageReviewed||[]),{...draft,resolution:'confirmado',reviewedAt:new Date().toISOString()}]:data.silageReviewed||[]};
   const next=await seal(updated,k,previous.salt);await write(next,previous);
   data=updated;previous=next;show(data,k,next,g);if(ok)confirmed++;else {conflicts++;break;}
  }
  feedback(confirmed+' confirmado(s), '+conflicts+' conflito(s). '+(data.silageDrafts||[]).length+' ainda no aparelho. Atualize a cópia para consultar o saldo oficial.');
 });
}
async function reviewSilage(id){
 if(busy||!snapshot||!unlockedKey||!vault)return;
 const d=(snapshot.silageDrafts||[]).find(x=>x.id===id&&x.conflict);
 if(!d)return;
 if(prompt('Confira o fornecimento e saldo oficiais no módulo Silos antes de encerrar '+silageDescription(d)+'. Esta ação não altera o servidor. Digite ENCERRAR:')!=='ENCERRAR')return;
 await run(async()=>{
  if(!snapshot||!vault||!unlockedKey||!(snapshot.silageDrafts||[]).some(x=>x.id===id&&x.conflict))return;
  const g=generation,k=unlockedKey,previous=vault,history=snapshot.silageReviewed||[];
  if(history.length>=10000){silageStatus('Limite do histórico local. Pendências preservadas.');return;}
  const updated={...snapshot,silageDrafts:snapshot.silageDrafts.filter(x=>x.id!==id),silageReviewed:[...history,{...d,resolution:'encerrado_localmente',reviewedAt:new Date().toISOString()}]};
  const next=await seal(updated,k,previous.salt);await write(next,previous);show(updated,k,next,g);if(g===generation)silageStatus('Pendência encerrada localmente. Servidor não alterado.');
 });
}
$('silage-sync').addEventListener('click',synchronizeSilage);
$('silage-auto-sync').addEventListener('change',()=>{if($('silage-auto-sync').checked&&navigator.onLine)synchronizeSilage();});
// Never clear a draft before the exact operation UUID is acknowledged and the local transaction commits.
async function synchronize(){
 if(busy||!snapshot||!unlockedKey||!vault||!navigator.onLine||!ready)return;
 await run(async()=>{
  const g=generation,k=unlockedKey;let data=snapshot,previous=vault,confirmed=0,conflicts=0;
  const pending=(data.drafts||[]).filter(d=>!d.conflict&&Object.hasOwn(d,'lote_id')).slice(0,50);
  for(const draft of pending){
   if(g!==generation||document.hidden||!navigator.onLine)break;
   $('sync-status').textContent='Enviando '+(confirmed+conflicts+1)+' de '+pending.length+'…';
   let response,result;
   try{
    response=await fetch('/api/offline/pesagens',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({owner:data.owner,farm:data.farm.id,id:draft.id,animal_id:draft.animal_id,lote_id:draft.lote_id,data_pesagem:draft.data_pesagem,peso_kg:draft.peso_kg,observacoes:draft.observacoes}),signal:AbortSignal.timeout(15000)});
    result=await response.json();
   }catch{$('sync-status').textContent='Envio interrompido. Pendências preservadas; tente novamente.';return;}
   if(!response.ok){$('sync-status').textContent=response.status===401||response.status===403?'Entre novamente na conta correta. Pendências preservadas.':'Servidor indisponível ou sincronização ainda não habilitada. Pendências preservadas.';return;}
   if(result.id!==draft.id||!['confirmado','conflito'].includes(result.status)){ $('sync-status').textContent='Resposta não confirmada. Pendências preservadas.';return;}
   if(result.status==='conflito'&&!['identificador_reutilizado','registro_alterado_ou_excluido','animal_ou_lote_alterado','pesagem_na_data','dados_invalidos'].includes(result.motivo)){ $('sync-status').textContent='Resposta não reconhecida. Pendências preservadas.';return;}
   // If the user locks the vault in flight, keep the operation for safe replay later.
   if(g!==generation||document.hidden)return;
   const updated={...data,drafts:result.status==='confirmado'?data.drafts.filter(d=>d.id!==draft.id):data.drafts.map(d=>d.id===draft.id?{...d,conflict:result.motivo}:d),lastSyncAt:new Date().toISOString()};
   const next=await seal(updated,k,previous.salt);
   await write(next,previous);
   data=updated;previous=next;show(data,k,next,g);
   if(result.status==='confirmado')confirmed++;else conflicts++;
  }
  if(g===generation)$('sync-status').textContent=confirmed+' confirmada(s), '+conflicts+' conflito(s). '+(data.drafts||[]).length+' ainda no aparelho. Atualize a cópia para consultar os pesos oficiais.';
 });
}
$('review-cancel').addEventListener('click',clearReview);
$('review-close').addEventListener('click',()=>run(async()=>{
 if(!snapshot||!vault||!unlockedKey||!reviewId)return;
 if($('review-confirm').value.trim()!=='ENCERRAR'){$('review-status').textContent='Digite ENCERRAR para confirmar a revisão.';return;}
 const draft=(snapshot.drafts||[]).find(d=>d.id===reviewId&&(d.conflict||!Object.hasOwn(d,'lote_id')));
 if(!draft){clearReview();return;}
 const g=generation,k=unlockedKey,previous=vault;
 // Retain an encrypted local review history; never silently resend with a new UUID.
 const history=snapshot.reviewed||[];
 if(history.length>=10000){$('review-status').textContent='Limite de histórico local atingido. Não apague a cópia.';return;}
 const updated={...snapshot,drafts:snapshot.drafts.filter(d=>d.id!==draft.id),reviewed:[...history,{...draft,reviewedAt:new Date().toISOString(),resolution:'encerrado_localmente'}]};
 const next=await seal(updated,k,previous.salt);await write(next,previous);
 clearReview();show(updated,k,next,g);status('Pendência encerrada localmente. Histórico preservado; servidor não alterado.');
}));
$('sync').addEventListener('click',synchronize);
$('auto-sync').addEventListener('change',()=>{if($('auto-sync').checked&&navigator.onLine)synchronize();});
$('trust-device').addEventListener('click',()=>run(async()=>{
 if(!snapshot||!unlockedKey||!vault||!navigator.onLine)return;
 const g=generation,data=snapshot,k=unlockedKey,v=vault,remote=await identityOnline();
 if(remote.denied||remote.owner!==data.owner||remote.farm?.id!==data.farm.id){status('Entre na mesma conta para confiar no aparelho.');return;}
 if(g!==generation||document.hidden)return;
 await saveTrust({version:1,id:crypto.randomUUID(),owner:data.owner,farm:data.farm.id,key:k},v);
 if(g!==generation)return;
 trusted=true;trustControls();$('trust-status').textContent='Abertura e sincronização automáticas ativadas. Use Bloquear para revogar.';status('Aparelho de confiança ativado.');
}));
$('untrust-device').addEventListener('click',()=>run(async()=>{await revokeTrust();lock();status('Confiança revogada. A senha local recupera os dados e pendências.');}));
$('lock').addEventListener('click',()=>run(async()=>{await revokeTrust();lock();status('Cópia bloqueada.');}));
$('erase').addEventListener('click',()=>run(async()=>{const existing=await read();if(existing){if(!snapshot||!vault||!same(existing,vault)){status('Desbloqueie a cópia antes de apagá-la para conferir as pendências.');return;}if((snapshot.drafts||[]).length||(snapshot.milkDrafts||[]).length||(snapshot.expenseDrafts||[]).length||(snapshot.feedDrafts||[]).length||(snapshot.silageDrafts||[]).length||(snapshot.noteDrafts||[]).length){status('Existem registros pendentes. A exclusão está bloqueada para evitar perda de dados.');return;}}if(!confirm('Apagar a cópia e o histórico local deste aparelho? O banco na nuvem não será alterado.'))return;await erase(existing);lock();status('Cópia local apagada.');}));
$('filter').addEventListener('input',render);
let reconnectTimer=null;
function scheduleLegacyReconnect(){
 clearTimeout(reconnectTimer);
 if(trusted||!snapshot||!navigator.onLine||document.hidden)return;
 reconnectTimer=setTimeout(async()=>{
  if(trusted||!snapshot||!navigator.onLine||document.hidden)return;
  if(busy){scheduleLegacyReconnect();return;}
  for(const [id,fn] of [['auto-sync',synchronize],['milk-auto-sync',synchronizeMilk],['expense-auto-sync',synchronizeExpense],['feed-auto-sync',synchronizeFeed],['silage-auto-sync',synchronizeSilage]]){
   if(trusted||!snapshot||!navigator.onLine||document.hidden)break;
   if($(id).checked)await fn();
  }
 },350);
}
window.addEventListener('online',()=>{connection();scheduleLegacyReconnect();});
window.addEventListener('offline',()=>{clearTimeout(reconnectTimer);connection();});
document.addEventListener('visibilitychange',()=>{if(document.hidden){if(!trusted)lock();}else if(trusted){readTrust().then(t=>{if(!snapshot||!t||t.owner!==snapshot.owner||t.farm!==snapshot.farm.id){lock();return;}if(navigator.onLine)refreshTrusted().catch(()=>{}).finally(scheduleTrusted);}).catch(()=>lock());}else{restoreTrusted().catch(()=>{});}});
window.addEventListener('pagehide',lock);
window.addEventListener('pageshow',()=>restoreTrusted().catch(()=>{}));
window.addEventListener('online',()=>{if(trusted){refreshTrusted().catch(()=>{}).finally(scheduleTrusted);}else restoreTrusted().catch(()=>{});});
window.addEventListener('storage',e=>{if(e.key==='fv-offline-trust-revoked')lock();});
setInterval(()=>autoSyncTrusted().catch(()=>{}),30000);
connection();
(async()=>{
 let stage='recursos do navegador';
 const bounded=(promise,ms)=>new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(new Error('Tempo de preparação excedido')),ms);Promise.resolve(promise).then(value=>{clearTimeout(timer);resolve(value);},error=>{clearTimeout(timer);reject(error);});});
 try{
  if(!navigator.serviceWorker||!crypto.subtle||!indexedDB)throw new Error('Sem suporte');
  stage='registro do serviço offline';
  const existing=await bounded(navigator.serviceWorker.getRegistration('/'),10000);
  const registration=existing?.active&&navigator.serviceWorker.controller?existing:await bounded(navigator.serviceWorker.register('/fv-offline-sw.js',{scope:'/'}),15000);
  stage='instalação dos arquivos offline';
  await bounded(navigator.serviceWorker.ready,25000);
  stage='controle desta página';
  if(!navigator.serviceWorker.controller)await new Promise((resolve,reject)=>{const finish=()=>{clearTimeout(timer);navigator.serviceWorker.removeEventListener('controllerchange',finish);resolve();};const timer=setTimeout(()=>{navigator.serviceWorker.removeEventListener('controllerchange',finish);reject(new Error('Controle offline indisponível'));},10000);navigator.serviceWorker.addEventListener('controllerchange',finish);if(navigator.serviceWorker.controller)finish();});
  if(!registration.active)throw new Error('Worker inativo');
  ready=true;connection();status('Modo offline preparado. Baixe ou abra sua cópia local.');await restoreTrusted();
 }catch{connection();status('Não foi possível preparar o modo offline ('+stage+'). Confira a conexão, abra no Safari ou Chrome normal e recarregue a página. Não apague a cópia local.');}
})();
