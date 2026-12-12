import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {createRequire} from 'node:module';
import ts from 'typescript';
if(process.env.PGDATABASE!=='fazenda_offline_api_qa'||process.env.PGHOST!=='127.0.0.1')throw Error('Disposable QA database required');
const require=createRequire(import.meta.url);
function psql(sql,allowError=false){
 const p=spawnSync('psql',['-X','-qAt','-v','ON_ERROR_STOP=1','-v','VERBOSITY=verbose'],{input:sql,encoding:'utf8',timeout:15000});
 if(p.status!==0&&!allowError)throw Error(p.stderr||String(p.error));
 return p;
}
const fixtures=readFileSync('scripts/sql/qa-sync-pesagem-offline.sql','utf8').split('set local role authenticated;',1)[0].replace('\\ir prototipo-sync-pesagem-offline-nao-aplicar.sql','\\i scripts/sql/prototipo-sync-pesagem-offline-nao-aplicar.sql');
psql(fixtures+'\ncommit;');
const farm='10000000-0000-4000-8000-000000000001',owner='20000000-0000-4000-8000-000000000001',animal='30000000-0000-4000-8000-000000000001',lot='40000000-0000-4000-8000-000000000001',id='50000000-0000-4000-8000-000000000021';
const today=psql("select ((now() at time zone 'America/Belem')::date-1)::text;").stdout.trim();
let session=owner,rpcCalls=0,authCalls=0,forceResult=null;
const quote=v=>v===null?'NULL':"'"+String(v).replaceAll("'","''")+"'";
const db={auth:{async getUser(){authCalls++;return {data:{user:session?{id:session}:null},error:null};}},async rpc(name,p){
 rpcCalls++;assert.equal(name,'sincronizar_pesagem_offline');
 if(forceResult)return forceResult;
 const args=[p.p_fazenda,p.p_operacao,p.p_animal,p.p_lote,p.p_data,p.p_peso,p.p_observacoes].map(quote).join(',');
 const result=psql("begin;set local role authenticated;select set_config('request.jwt.claim.sub',"+quote(session)+",true);select public.sincronizar_pesagem_offline("+args+");commit;",true);
 if(result.status!==0){const code=result.stderr.match(/ERROR:\s+([0-9A-Z]{5}):/)?.[1];return {data:null,error:{code}};}
 return {data:JSON.parse(result.stdout.split('\n').find(l=>l.startsWith('{'))),error:null};
}};
function load(path,imports){
 const mod={exports:{}};
 const js=ts.transpileModule(readFileSync(path,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 new Function('require','module','exports',js)(name=>Object.hasOwn(imports,name)?imports[name]:require(name),mod,mod.exports);
 return mod.exports;
}
const origin=load('src/lib/same-browser-origin.ts',{});
const {POST}=load('src/app/api/offline/pesagens/route.ts',{'@/lib/supabase/server':{createClient:async()=>db},'@/lib/same-browser-origin':origin});
const payload={owner,farm,id,animal_id:animal,lote_id:lot,data_pesagem:today,peso_kg:423.25,observacoes:"QA d'água"};
const {NextRequest}=require('next/server');
async function request(body=payload,options={}){
 const req=new NextRequest('http://farm.qa/api/offline/pesagens',{method:'POST',headers:{host:'farm.qa',origin:'http://farm.qa','sec-fetch-site':'same-origin','content-type':'application/json',...options.headers},body:typeof body==='string'?body:JSON.stringify(body)});
 const res=await POST(req);assert.equal(res.headers.get('cache-control'),'private, no-store');return {status:res.status,body:await res.json()};
}
delete process.env.OFFLINE_WEIGHING_SYNC_ENABLED;
assert.equal((await request()).status,503);assert.equal(authCalls,0);
process.env.OFFLINE_WEIGHING_SYNC_ENABLED='true';
assert.equal((await request(payload,{headers:{origin:'http://evil.qa','sec-fetch-site':'cross-site'}})).status,403);assert.equal(authCalls,0);
session=null;assert.equal((await request()).status,401);session=owner;
assert.equal((await request({...payload,owner:'20000000-0000-4000-8000-000000000002'})).status,403);
for(const bad of [{...payload,peso_kg:-1},{...payload,peso_kg:1.001},{...payload,data_pesagem:'2026-02-30'},{...payload,lote_id:undefined},{...payload,id:'x'},{...payload,observacoes:'x'.repeat(501)},'not json',null])assert.equal((await request(bad)).status,400);
assert.equal((await request('x'.repeat(9000))).status,413);
assert.equal((await request(payload,{headers:{'content-length':'9000'}})).status,413);
assert.equal(rpcCalls,0);
const first=await request();assert.deepEqual(first,{status:200,body:{id,status:'confirmado',reenvio:false}});
const replay=await request();assert.deepEqual(replay,{status:200,body:{id,status:'confirmado',reenvio:true}});
assert.equal((await request({...payload,peso_kg:425})).body.motivo,'identificador_reutilizado');
assert.equal((await request({...payload,id:'50000000-0000-4000-8000-000000000022'})).body.motivo,'pesagem_na_data');
const foreign=await request({...payload,farm:'10000000-0000-4000-8000-000000000002',animal_id:'30000000-0000-4000-8000-000000000002',lote_id:null});assert.equal(foreign.status,403);
forceResult={data:{id:'different',status:'confirmado',reenvio:false},error:null};assert.equal((await request()).status,503);
forceResult={data:{id,status:'confirmado'},error:null};assert.equal((await request()).status,503);
forceResult={data:{id,status:'conflito',motivo:'unknown'},error:null};assert.equal((await request()).status,503);
forceResult=null;
assert.equal(psql('select count(*) from public.pesagens;').stdout.trim(),'1');
assert.equal(psql('select count(*) from private.pesagens_offline_recibos;').stdout.trim(),'1');
psql("delete from public.pesagens where id="+quote(id)+";");
assert.equal((await request()).body.motivo,'registro_alterado_ou_excluido');
assert.equal(psql('select count(*) from public.pesagens;').stdout.trim(),'0');
console.log('OFFLINE_SYNC_API_SQL_QA PASS real Next handler + PostgreSQL RPC; mocked session adapter only; gate, origin, owner, validation, replay, conflict, deletion and malformed acknowledgment');
