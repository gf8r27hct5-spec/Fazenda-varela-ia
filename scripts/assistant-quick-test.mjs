import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
function load(path,deps={}){const exports={};const code=ts.transpileModule(readFileSync(new URL(path,import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;new Function('require','module','exports',code)(name=>{if(!(name in deps))throw Error(name);return deps[name]},{exports},exports);return exports}
const herd=load('../src/lib/herd-intelligence.ts');
const finance=load('../src/lib/finance-insights.ts');
const {quickIntent,quickAnswer}=load('../src/lib/assistant-quick.ts',{'@/lib/herd-intelligence':herd,'@/lib/finance-insights':finance});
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

const comparisons=['Comparem meus gastos com o mês anterior.','Compare meus gastos com o mês anterior','Compare as despesas deste mês com o mês passado','Comparar despesas do mês atual com o mês anterior'];
for(const phrase of comparisons)assert.equal(quickIntent(phrase),'finance-compare');
for(const phrase of ['Compare meus gastos de leite com o mês anterior','Compare gastos de novembro com outubro','Compare meus gastos pagos com o mês anterior'])assert.equal(quickIntent(phrase),null);
const tx=[{tipo:'despesa',valor:512,status:'pendente',data_competencia:'2026-12-05'},{tipo:'despesa',valor:200,status:'pago',data_competencia:'2026-11-05'},{tipo:'despesa',valor:80,status:'pago',data_competencia:'2026-11-20'},{tipo:'despesa',valor:900,status:'cancelado',data_competencia:'2026-12-04'},{tipo:'receita',valor:777,status:'pago',data_competencia:'2026-12-01'},{tipo:'despesa',valor:100,status:'pendente',data_competencia:'2026-12-20'}];
function financeDb(data){return {from(table){assert.equal(table,'transacoes');return {select(){return this},eq(key,value){assert.equal(key,'fazenda_id');assert.equal(value,'qa');return this},order(){return this},range(){return Promise.resolve({data,error:null})}}}}}
for(const phrase of comparisons){const {answer}=await quickAnswer(financeDb(tx),'qa',phrase,'2026-12-11');for(const value of ['512,00','200,00','312,00','156%','280,00','11/11/2026'])assert.ok(answer.includes(value),value);assert.ok(!answer.includes('900,00'));}
const empty=await quickAnswer(financeDb([]),'qa',comparisons[0],'2026-03-31');assert.match(empty.answer,/28\/02\/2026/);assert.match(empty.answer,/não comprova ausência de gastos/);assert.match(empty.answer,/Não há base positiva/);
const fall=await quickAnswer(financeDb([{tipo:'despesa',valor:50,status:'pago',data_competencia:'2026-12-05'},tx[1]]),'qa',comparisons[0],'2026-12-11');assert.match(fall.answer,/Redução.*150,00.*75%/);
console.log('ASSISTANT_FINANCE_COMPARE_QA: PASS (reported voice phrase, scoped read, comparable periods, cent arithmetic, cancelled/future exclusion, missing baseline, month length and decrease)');
