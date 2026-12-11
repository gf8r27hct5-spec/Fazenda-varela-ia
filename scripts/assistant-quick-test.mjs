import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
function load(path,deps={}){const exports={};const code=ts.transpileModule(readFileSync(new URL(path,import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;new Function('require','module','exports',code)(name=>{if(!(name in deps))throw Error(name);return deps[name]},{exports},exports);return exports}
const herd=load('../src/lib/herd-intelligence.ts');
const {quickIntent,quickAnswer}=load('../src/lib/assistant-quick.ts',{'@/lib/herd-intelligence':herd});
assert.equal(quickIntent('Quantos animais tenho?'),'herd');
assert.equal(quickIntent('Quantas cabeças de corte tenho?'),'beef');
assert.equal(quickIntent('Qual é o GMD do rebanho?'),'gmd');
for(const q of ['E quanto falta?','Quantos animais comprei em novembro?','Quantos animais vendi?','Qual é o GMD do lote 1?','Quanto lucro no confinamento?'])assert.equal(quickIntent(q),null);
const calls=[];
const db={from(table){const f={};return {select(){return this},eq(k,v){f[k]=v;return this},order(){return this},range(){assert.equal(f.fazenda_id,'qa');return Promise.resolve({data:table==='animais'?[{id:'a',identificacao:'A',sistema:'corte',status:'ativo',data_entrada:'2026-10-01'}]:[{animal_id:'a',data_pesagem:'2026-11-01',peso_kg:300},{animal_id:'a',data_pesagem:'2026-12-01',peso_kg:330}],error:null})},then(resolve){calls.push(f);resolve({count:f.sistema==='corte'?5:7,error:null})}}}};
assert.equal((await quickAnswer(db,'qa','Quantos animais tenho?','2026-12-10')).metric,'7');
assert.equal((await quickAnswer(db,'qa','Quantos animais de corte tenho?','2026-12-10')).metric,'5');
assert.deepEqual(calls,[{fazenda_id:'qa',status:'ativo'},{fazenda_id:'qa',status:'ativo',sistema:'corte'}]);
assert.match((await quickAnswer(db,'qa','Qual é o GMD do rebanho?','2026-12-10')).answer,/1 de 1 animais/);
assert.equal(await quickAnswer(db,'qa','E quanto falta?','2026-12-10'),null);
console.log('ASSISTANT_QUICK_QA: PASS (strict intent, scoped counts, measured GMD, follow-up stays with model)');
