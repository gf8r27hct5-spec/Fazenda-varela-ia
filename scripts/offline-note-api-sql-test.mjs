import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {spawnSync,spawn} from 'node:child_process';
import {createRequire} from 'node:module';
import ts from 'typescript';
if(process.env.PGDATABASE!=='fazenda_offline_note_qa'||process.env.PGHOST!=='127.0.0.1')throw Error('Disposable fiscal QA database required');
const require=createRequire(import.meta.url);
function psql(sql,allowError=false){
 const p=spawnSync('psql',['-X','-qAt','-v','ON_ERROR_STOP=1','-v','VERBOSITY=verbose'],{input:sql,encoding:'utf8',timeout:15000});
 if(p.status!==0&&!allowError)throw Error(p.stderr||String(p.error));return p;
}
const fixtures=readFileSync('scripts/sql/qa-sync-nota-offline.sql','utf8').split("select set_config('request.jwt.claim.sub'",1)[0]
 .replaceAll('\\ir ','\\i scripts/sql/').replace('\\i :receipt_functions','');
psql(fixtures+'\ncommit;');
const farm='10000000-0000-4000-8000-000000000001',owner='20000000-0000-4000-8000-000000000001',center='30000000-0000-4000-8000-000000000001',id='40000000-0000-4000-8000-000000000021';
const today=psql("select (now() at time zone 'America/Belem')::date::text;").stdout.trim();
const due=psql("select ((now() at time zone 'America/Belem')::date+7)::text;").stdout.trim();
let session=owner,rpcCalls=0,authCalls=0,forceResult=null;
const quote=v=>v===null?'NULL':"'"+String(v).replaceAll("'","''")+"'";
const prefix=()=> "begin;set local role authenticated;select set_config('request.jwt.claim.sub',"+quote(session)+",true);";
const sqlFor=p=>"select public.sincronizar_nota_offline("+[p.p_fazenda,p.p_operacao,JSON.stringify(p.p_dados)].map(quote).join(',')+");";
const db={auth:{async getUser(){authCalls++;return {data:{user:session?{id:session}:null},error:null};}},async rpc(name,p){
 rpcCalls++;assert.equal(name,'sincronizar_nota_offline');if(forceResult)return forceResult;
 const result=psql(prefix()+sqlFor(p)+"commit;",true);
 if(result.status!==0)return {data:null,error:{code:result.stderr.match(/ERROR:\s+([0-9A-Z]{5}):/)?.[1]}};
 return {data:JSON.parse(result.stdout.split('\n').find(l=>l.startsWith('{'))),error:null};
}};
function load(path,imports){
 const mod={exports:{}};const js=ts.transpileModule(readFileSync(path,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 new Function('require','module','exports',js)(name=>Object.hasOwn(imports,name)?imports[name]:require(name),mod,mod.exports);return mod.exports;
}
const origin=load('src/lib/same-browser-origin.ts',{}),fiscal=load('src/lib/fiscal-key.ts',{});
const {POST}=load('src/app/api/offline/notas/route.ts',{'@/lib/supabase/server':{createClient:async()=>db},'@/lib/same-browser-origin':origin,'@/lib/fiscal-key':fiscal});
const doc={modo_fiscal:'sem_chave',chave:null,fornecedor:"Fornecedor d'água QA",numero_documento:'API-1',data_emissao:today,status:'pendente',vencimento:due,pagamento:null,total_centavos:25000,itens:[{descricao:'Milho',categoria:'Racao',centro_custo_id:center,destino:'venda',valor_centavos:17000,quantidade:100,unidade:'kg'},{descricao:'Soja',categoria:'Racao',centro_custo_id:center,destino:'venda',valor_centavos:8000,quantidade:2,unidade:'sc'}]};
const payload={owner,farm,id,documento:doc};
const {NextRequest}=require('next/server');
async function request(body=payload,headers={}){
 const req=new NextRequest('http://farm.qa/api/offline/notas',{method:'POST',headers:{host:'farm.qa',origin:'http://farm.qa','sec-fetch-site':'same-origin','content-type':'application/json',...headers},body:typeof body==='string'?body:JSON.stringify(body)});
 const res=await POST(req);assert.equal(res.headers.get('cache-control'),'private, no-store');return {status:res.status,body:await res.json()};
}
delete process.env.OFFLINE_NOTE_SYNC_ENABLED;
assert.equal((await request()).status,503);assert.equal(authCalls,0);
process.env.OFFLINE_NOTE_SYNC_ENABLED='true';
assert.equal((await request(payload,{origin:'http://evil.qa','sec-fetch-site':'cross-site'})).status,403);assert.equal(authCalls,0);
session=null;assert.equal((await request()).status,401);session=owner;
assert.equal((await request({...payload,owner:'20000000-0000-4000-8000-000000000002'})).status,403);
for(const bad of [null,'bad json',{...payload,id:'invalid'},...[
 {total_centavos:25001},{data_emissao:'2026-02-30'},{modo_fiscal:'com_chave',chave:null},{itens:[]},{itens:[{...doc.itens[0],valor_centavos:25000,destino:'revisar'}]},{itens:[{...doc.itens[0],valor_centavos:25000,quantidade:1.0000001}]}
].map(d=>({...payload,documento:{...doc,...d}}))])assert.equal((await request(bad)).status,400);
assert.equal((await request('x'.repeat(100001))).status,413);assert.equal(rpcCalls,0);
const first=await request();assert.equal(first.status,200);assert.equal(first.body.status,'confirmado');assert.equal(first.body.reenvio,false);
const again=await request();assert.deepEqual(again.body,{...first.body,reenvio:true});
assert.equal((await request({...payload,documento:{...doc,fornecedor:'Outro'}})).body.motivo,'identificador_reutilizado');
assert.equal((await request({...payload,id:'40000000-0000-4000-8000-000000000022'})).body.motivo,'documento_semelhante');
assert.equal((await request({...payload,farm:'10000000-0000-4000-8000-000000000002'})).status,403);
forceResult={data:{id,status:'confirmado',reenvio:true,nota_id:'bad'},error:null};assert.equal((await request()).status,503);forceResult=null;
assert.equal(psql('select count(*) from public.notas_fiscais;').stdout.trim(),'1');assert.equal(psql('select count(*) from public.transacoes;').stdout.trim(),'2');assert.equal(Number(psql('select sum(valor) from public.transacoes;').stdout.trim()),250);
assert.equal(psql('select count(*) from public.movimentacoes_estoque;').stdout.trim(),'0');
console.log('OFFLINE_NOTE_API_SQL_QA PASS real Next route and PostgreSQL RPC; simulated auth adapter; validation, replay, tenant scope, no additional stock or expense');
// Two independent sessions competing for a single purchase. The first explicitly holds the shared farm lock.
// Neither concurrent writer can leave a duplicate or partially inserted note.
psql('grant insert on public.transacoes to authenticated;');
function asyncSql(sql){return new Promise((resolve,reject)=>{const p=spawn('psql',['-X','-qAt','-v','ON_ERROR_STOP=1','-v','VERBOSITY=verbose']);let stdout='',stderr='';p.stdout.on('data',b=>stdout+=b);p.stderr.on('data',b=>stderr+=b);p.on('error',reject);p.on('close',status=>resolve({status,stdout,stderr}));p.stdin.end(sql);});}
const raceDoc={...doc,fornecedor:'Fornecedor concorrencia QA',numero_documento:'RACE-1'},raceId='40000000-0000-4000-8000-000000000023';
const manual=(supplier)=>"insert into public.transacoes(fazenda_id,tipo,status,valor,origem,data_competencia,fornecedor_cliente) values("+[farm,'despesa','pago',250,'manual',today,supplier].map(quote).join(',')+");";
const raceSql=sqlFor({p_fazenda:farm,p_operacao:raceId,p_dados:raceDoc});
const [a,b]=await Promise.all([asyncSql(prefix()+manual(raceDoc.fornecedor)+"select pg_sleep(0.2);commit;"),asyncSql(prefix()+raceSql+"commit;")]);
const notes=Number(psql("select count(*) from public.notas_fiscais where fornecedor="+quote(raceDoc.fornecedor)+";").stdout.trim());
const manuals=Number(psql("select count(*) from public.transacoes where origem='manual' and fornecedor_cliente="+quote(raceDoc.fornecedor)+";").stdout.trim());
assert.equal(notes+manuals,1,JSON.stringify({a,b}));assert.equal(Number(psql("select sum(valor) from public.transacoes where fornecedor_cliente="+quote(raceDoc.fornecedor)+";").stdout.trim()),250);
assert.ok(a.status===0||/23505/.test(a.stderr));assert.equal(b.status,0);assert.match(b.stdout,/"status": "(confirmado|conflito)"/);
console.log('OFFLINE_PURCHASE_RACE_QA PASS two simultaneous writers, one purchase, exact total');

const reviewSql=(f,supplier,cents)=>"select public.conferir_compra_semelhante("+[f,today,cents,supplier].map(quote).join(',')+");";
const reviewResult=psql(prefix()+reviewSql(farm,doc.fornecedor,25000)+"commit;");
const candidates=JSON.parse(reviewResult.stdout.split('\n').find(l=>l.startsWith('{'))).candidatos;
assert.equal(candidates.length,1);assert.equal(candidates[0].tipo,'nota');assert.equal(candidates[0].id,first.body.nota_id);
const itemReview=psql(prefix()+reviewSql(farm,doc.fornecedor,17000)+"commit;");
assert.equal(JSON.parse(itemReview.stdout.split('\n').find(l=>l.startsWith('{'))).candidatos[0].tipo,'transacao');
const otherReview=psql(prefix()+reviewSql(farm,'Outro fornecedor',25000)+"commit;");
assert.deepEqual(JSON.parse(otherReview.stdout.split('\n').find(l=>l.startsWith('{'))).candidatos,[]);
const external=psql(prefix()+reviewSql('10000000-0000-4000-8000-000000000002',doc.fornecedor,25000)+"commit;",true);
assert.notEqual(external.status,0);assert.match(external.stderr,/42501/);
console.log('PURCHASE_REVIEW_QA PASS document and item candidates, supplier distinction and farm isolation');

const fiscalKey=num=>{const base='15'+today.slice(2,4)+today.slice(5,7)+'12345678000195'+'55'+'001'+String(num).padStart(9,'0')+'1'+'12345678';return base+fiscal.fiscalCheckDigit(base);};
const keyed={...doc,modo_fiscal:'com_chave',chave:fiscalKey(131),fornecedor:'Fornecedor chaves distintas QA',numero_documento:'131'},keyed2={...keyed,chave:fiscalKey(132),numero_documento:'132'};
const p1={...payload,id:'40000000-0000-4000-8000-000000000031',documento:keyed},p2={...payload,id:'40000000-0000-4000-8000-000000000032',documento:keyed2};
assert.equal((await request(p1)).body.status,'confirmado');
assert.equal((await request(p2)).body.motivo,'documento_semelhante');
const review={chave_comparada:keyed.chave,justificativa:'Conferi os originais: duas compras e entregas distintas.'};
assert.equal((await request({...p2,documento:{...keyed2,revisao:{...review,chave_comparada:fiscalKey(133)}}})).body.motivo,'documento_semelhante');
const revised={...p2,documento:{...keyed2,revisao:review}},k2=await request(revised);
assert.equal(k2.body.status,'confirmado');assert.equal(k2.body.reenvio,false);assert.deepEqual((await request(revised)).body,{...k2.body,reenvio:true});
assert.equal((await request({...revised,id:'40000000-0000-4000-8000-000000000033'})).body.motivo,'documento_semelhante');
assert.equal((await request({...revised,documento:{...keyed2,revisao:{...review,justificativa:'Justificativa alterada depois do envio.'}}})).body.motivo,'identificador_reutilizado');
assert.equal(psql('select count(*) from offline_internal.notas_revisoes_distintas;').stdout.trim(),'1');
assert.equal(Number(psql("select sum(valor) from public.transacoes where fornecedor_cliente="+quote(keyed.fornecedor)+";").stdout.trim()),500);
const privateRead=psql(prefix()+'select * from offline_internal.notas_revisoes_distintas;commit;',true);assert.match(privateRead.stderr,/42501/);
console.log('DISTINCT_KEY_REVIEW_QA PASS distinct keys, justification, exact replay and private audit');

// Exercise the exact server action and its pure helper declarations, with only Next context/navigation adapters replaced.
const protectedReceipt=readFileSync('scripts/sql/prototipo-protecao-estoque-nao-aplicar.sql','utf8').split('-- Trigger existente valida usuário')[0];
psql(protectedReceipt);
const cornStock='50000000-0000-4000-8000-000000000011',soyStock='50000000-0000-4000-8000-000000000012',pack='60000000-0000-4000-8000-000000000011';
psql("insert into public.estoque(id,fazenda_id,nome,unidade,quantidade_atual,custo_medio) values("+[cornStock,farm,'Milho QA','kg',100,2].map(quote).join(',')+"),("+[soyStock,farm,'Soja QA','kg',0,0].map(quote).join(',')+");");
psql("insert into public.conversoes_embalagem_fiscal(id,fazenda_id,estoque_id,descricao_fiscal,unidade_embalagem,unidade_estoque,fator,criado_por) values("+[pack,farm,soyStock,'soja','sc','kg',10,owner].map(quote).join(',')+");");
const originalTransactions=psql('select count(*)||\'|\'||sum(valor) from public.transacoes;').stdout.trim();
const itemId=name=>psql("select transacao_id from public.itens_nota_fiscal where nota_id="+quote(first.body.nota_id)+" and descricao="+quote(name)+";").stdout.trim();
const source=ts.createSourceFile('actions.ts',readFileSync('src/app/actions.ts','utf8'),ts.ScriptTarget.ESNext,true);
const wanted=['field','amount','validDate','uuid','done','receiveStockPurchase'];
const picked=source.statements.filter(st=>ts.isFunctionDeclaration(st)&&wanted.includes(st.name?.text)||ts.isVariableStatement(st)&&st.declarationList.declarations.some(d=>ts.isIdentifier(d.name)&&wanted.includes(d.name.text)));
assert.equal(picked.length,wanted.length);
const code=ts.transpileModule(picked.map(st=>st.getText(source)).join('\n'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
let receiptRPCs=0,forceReceipt=null;const revalidated=[];
const receiptDb={async rpc(name,p){receiptRPCs++;assert.ok(['receber_compra_estoque','receber_compra_estoque_embalagem'].includes(name));if(forceReceipt)return forceReceipt;
 const args=[p.p_fazenda,p.p_transacao,p.p_estoque,p.p_quantidade,p.p_data,...(name.endsWith('embalagem')?[p.p_conversao]:[])].map(quote).join(',');
 const result=psql(prefix()+"select public."+name+"("+args+");commit;",true);
 if(result.status!==0)return {data:null,error:{code:result.stderr.match(/ERROR:\s+([0-9A-Z]{5}):/)?.[1],message:result.stderr}};
 return {data:JSON.parse(result.stdout.split('\n').find(l=>l.startsWith('{'))),error:null};
}};
const mod={exports:{}},redirectTo=path=>{throw Object.assign(Error('QA redirect'),{path});};
new Function('exports','context','redirect','revalidatePath',code)(mod.exports,async()=>({db:receiptDb,id:farm}),redirectTo,p=>revalidated.push(p));
const action=mod.exports.receiveStockPurchase;
const makeForm=(overrides={})=>{const f=new FormData();for(const [k,v] of Object.entries({transacao_id:itemId('Milho'),estoque_id:cornStock,quantidade:'100',data_recebimento:today,confirmacao:'sim',documento_digital:'sim',...overrides}))f.set(k,v);return f;};
async function receive(overrides={}){try{await action(makeForm(overrides));throw Error('Expected redirect');}catch(e){if(!e.path)throw e;return e.path;}}
delete process.env.FISCAL_DOCUMENTS_ENABLED;
assert.equal(await receive(),'/painel/estoque?erro=recebimento');assert.equal(receiptRPCs,0);
process.env.FISCAL_DOCUMENTS_ENABLED='true';
for(const bad of [{confirmacao:''},{quantidade:'0'},{quantidade:'1.0001'},{transacao_id:'invalid'}])assert.equal(await receive(bad),'/painel/estoque?erro=recebimento-dados');
assert.equal(receiptRPCs,0);
assert.equal(await receive({quantidade:'50'}),'/painel/estoque?erro=recebimento-dados');
assert.equal(await receive(),'/painel/estoque?salvo=1');
assert.ok(revalidated.includes('/painel/financeiro')&&revalidated.includes('/painel/notas/historico'));
assert.equal(await receive(),'/painel/estoque?erro=recebimento-duplicado');
const soyForm={transacao_id:itemId('Soja'),estoque_id:soyStock,quantidade:'20'};
assert.equal(await receive(soyForm),'/painel/estoque?erro=recebimento-dados');
assert.equal(await receive({...soyForm,conversao_id:pack}),'/painel/estoque?salvo=1');
assert.equal(await receive({...soyForm,conversao_id:pack}),'/painel/estoque?erro=recebimento-duplicado');
assert.equal(psql('select count(*) from public.movimentacoes_estoque;').stdout.trim(),'2');
const balances=psql("select json_agg(json_build_array(quantidade_atual,custo_medio) order by id) from public.estoque where id in ("+[cornStock,soyStock].map(quote).join(',')+");").stdout.trim();
assert.deepEqual(JSON.parse(balances),[[200,1.85],[20,4]]);
assert.equal(psql('select count(*)||\'|\'||sum(valor) from public.transacoes;').stdout.trim(),originalTransactions);
forceReceipt={data:null,error:null};assert.equal(await receive(),'/painel/estoque?erro=recebimento');forceReceipt=null;
console.log('FISCAL_RECEIPT_ACTION_SQL_QA PASS actual server action and protected PostgreSQL receipt RPC, precision, gate, confirmation, packaging, duplicate and no extra expense');

const unkeyed1={...doc,fornecedor:'Recibos numerados QA',numero_documento:'REC-001'},unkeyed2={...unkeyed1,numero_documento:'REC-002'};
const u1={...payload,id:'40000000-0000-4000-8000-000000000041',documento:unkeyed1},u2={...payload,id:'40000000-0000-4000-8000-000000000042',documento:unkeyed2};
const old=await request(u1);assert.equal(old.body.status,'confirmado');
assert.equal((await request(u2)).body.motivo,'documento_semelhante');
const decision={nota_comparada_id:old.body.nota_id,justificativa:'Dois recibos numerados diferentes conferidos no original.'};
assert.equal((await request({...u2,documento:{...unkeyed2,numero_documento:'rec 001',revisao:decision}})).body.motivo,'documento_semelhante');
assert.equal((await request({...u2,documento:{...unkeyed2,numero_documento:null,revisao:decision}})).status,400);
assert.equal((await request({...u2,documento:{...unkeyed2,revisao:{...decision,nota_comparada_id:first.body.nota_id}}})).body.motivo,'documento_semelhante');
const reviewedUnkeyed={...u2,documento:{...unkeyed2,revisao:decision}},unkeyedResult=await request(reviewedUnkeyed);
assert.equal(unkeyedResult.body.status,'confirmado');assert.deepEqual((await request(reviewedUnkeyed)).body,{...unkeyedResult.body,reenvio:true});
assert.equal(psql("select count(*) from offline_internal.notas_revisoes_distintas where chave_comparada is null and numero_comparado='REC-001';").stdout.trim(),'1');
assert.equal(Number(psql("select sum(valor) from public.transacoes where fornecedor_cliente="+quote(unkeyed1.fornecedor)+";").stdout.trim()),500);
assert.equal((await request({...reviewedUnkeyed,id:'40000000-0000-4000-8000-000000000043'})).body.motivo,'documento_semelhante');
console.log('DISTINCT_NUMBERED_RECEIPT_QA PASS distinct document numbers, exact replay, unrelated and repeated reference rejected, audit');
