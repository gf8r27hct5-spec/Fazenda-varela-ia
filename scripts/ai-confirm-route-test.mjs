// Actual confirmation route with synthetic session, RPC acknowledgements and HTTP requests.
// Does not call a model, real database or production server.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
const source=readFileSync(new URL('../src/app/api/ai/confirm/route.ts',import.meta.url),'utf8');
const js=ts.transpileModule(source.replace(/^import .*;\r?$/gm,''),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const id='10000000-0000-4000-8000-000000000001',op='20000000-0000-4000-8000-000000000001';
let draft,rpcResult,calls,invalidated,checked;
function reset(type='despesa'){
 draft={id,estado:'pendente',resultado:{tipo:type},criado_em:new Date().toISOString(),texto_original:'QA fictício'};
 rpcResult={data:op,error:null};calls=[];invalidated=[];checked={fields:{tipo:type},record:{tipo:type},warnings:[],canConfirm:true};
}
const chain={select:()=>chain,eq:()=>chain,maybeSingle:async()=>({data:draft,error:null})};
const db={from:()=>chain,rpc:async(name,args)=>{calls.push({name,args});return rpcResult;}};
const exports={};
new Function('exports','NextResponse','aiContext','prepare','vocabularyIssues','revalidatePath',js)(exports,{json:(body,opts)=>Response.json(body,opts)},async()=>({db,farm:{id},user:{id},animals:[]}),()=>checked,()=>[],p=>invalidated.push(p));
const POST=exports.POST;
async function send(payload,origin='https://qa.invalid',raw=false){const req=new Request('https://qa.invalid/api/ai/confirm',{method:'POST',headers:{origin,'Content-Type':'application/json'},body:raw?payload:JSON.stringify(payload)});Object.defineProperty(req,'nextUrl',{value:new URL(req.url)});const res=await POST(req);return {status:res.status,body:await res.json()};}
const body={id,action:'confirmar',fields:{tipo:'despesa'},destination:'venda'};
reset();assert.equal((await send(body,'https://outside.invalid')).status,403);assert.equal(calls.length,0);
reset();assert.equal((await send('x'.repeat(7001),'https://qa.invalid',true)).status,413);assert.equal(calls.length,0);
reset();for(const x of [null,[],{id:'-'.repeat(36),action:'confirmar'},{...body,fields:{tipo:'receita'}}])assert.equal((await send(x)).status,400);assert.equal(calls.length,0);
reset();rpcResult={data:null,error:{code:'23505',message:'Possível duplicidade com documento fiscal'}};let r=await send(body);assert.equal(r.status,409);assert.equal(r.body.code,'compra_semelhante');assert.equal(invalidated.length,0);
reset('venda');rpcResult={data:null,error:{code:'22023',message:'Saída bloqueada: carência sanitária vigente ou incompleta'}};r=await send({...body,fields:{tipo:'venda'}});assert.equal(r.status,422);assert.equal(calls.length,0);r=await send({...body,fields:{tipo:'venda'},critical:true});assert.equal(r.status,409);assert.equal(r.body.code,'carencia');assert.equal(invalidated.length,0);
reset();rpcResult={data:null,error:null};assert.equal((await send(body)).status,503);assert.equal(invalidated.length,0);
reset();r=await send(body);assert.equal(r.status,200);assert.equal(r.body.operationId,op);assert.equal(calls[0].args.p_dados.destino_custo_venda,'venda');assert.ok(invalidated.includes('/painel/financeiro'));
reset();r=await send({id,action:'cancelar'});assert.equal(r.body.status,'cancelado');assert.equal(calls[0].args.p_acao,'cancelar');assert.deepEqual(calls[0].args.p_dados,{});
reset();draft.estado='cancelado';assert.equal((await send(body)).status,409);assert.equal(calls.length,0);
console.log('AI_CONFIRM_ROUTE_QA PASS actual route, body limits, explicit authorization, conflicts, invalid acknowledgment, cancellation');
