import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import ts from 'typescript';
const mods=new Map();
function load(path){if(mods.has(path))return mods.get(path).exports;const mod={exports:{}};mods.set(path,mod);const js=ts.transpileModule(readFileSync(path,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;new Function('require','module','exports',js)(name=>{if(name==='@/lib/farm-alerts')return {getFarmAlerts:async()=>({alerts:[]})};if(name==='@/lib/supabase/server')return {};return load(name.startsWith('@/')?resolve('src',name.slice(2)+'.ts'):resolve(dirname(path),name+'.ts'));},mod,mod.exports);return mod.exports;}
const {farmAgent,runFarmTool,verifyNumbers,verifiedScenarioFallback,explicitWeightPercent,pastureFacts}=load(resolve('src/lib/farm-agent.ts'));
process.env.OPENAI_API_KEY='synthetic-test-not-a-real-key';
const farm='qa',today='2026-12-11',access=[];
const data={transacoes:[{tipo:'despesa',valor:512,status:'pendente',data_competencia:'2026-12-05'},{tipo:'despesa',valor:200,status:'pago',data_competencia:'2026-11-05'}],centros_custo:[],lotes:[],animais:[]};
const db={from(table){access.push(table);return {select(){return this},eq(k,v){assert.equal(k,'fazenda_id');assert.equal(v,farm);return this},order(){return this},range(){return Promise.resolve({data:data[table]||[],error:null})},limit(){return Promise.resolve({data:data[table]||[],error:null})}}}};
const respond=(answer,mode)=>({output:[{type:'message',content:[{type:'output_text',text:JSON.stringify({answer,mode})}]}]});
const call=(name,args)=>({output:[{type:'function_call',name,arguments:JSON.stringify(args),call_id:'qa-call'}]});
function mock(queue,inspect=()=>{}){return async(_url,opts)=>{const body=JSON.parse(opts.body);assert.equal(body.store,false);inspect(body);assert.ok(queue.length);return {ok:true,json:async()=>queue.shift()}}}
const general=await farmAgent(db,farm,'Vale a pena produzir minha ração?',[],today,mock([respond('Vale comparar os ingredientes e o custo da ração pronta. Qual preço você paga hoje?','geral')]));
assert.match(general.answer,/Vale comparar/);assert.equal(access.length,0);
const args={animais:40,peso_kg:400,percentual_pv:0.5,preco_kg:2,dias:30};
let context=false,toolResult=false;
const follow=await farmAgent(db,farm,'Meio por cento.',[{role:'user',text:'40 animais de 400 kg, ração R$ 2/kg por 30 dias.'},{role:'assistant',text:'Qual percentual do peso vivo?'}],today,mock([call('simular_concentrado',args),respond('São 80 kg por dia no lote e R$ 4.800,00 no período.','simulacao')],body=>{context ||=body.input.some(x=>x.content==='Meio por cento.');toolResult ||=body.input.some(x=>x.type==='function_call_output'&&JSON.parse(x.output).custo_periodo===4800)}));
assert.match(follow.answer,/4.800,00/);assert.ok(context&&toolResult);
const actual=await farmAgent(db,farm,'E os gastos do mês?',[],today,mock([call('consultar_registros',{dominios:['financeiro'],inicio:null,fim:null}),respond('As despesas registradas são R$ 512,00.','registros')]));
assert.match(actual.answer,/512,00/);assert.ok(access.includes('transacoes'));
const repaired=await farmAgent(db,farm,'Quanto gastei?',[],today,mock([call('consultar_registros',{dominios:['financeiro'],inicio:null,fim:null}),respond('Você gastou R$ 999,00.','registros'),respond('Você registrou R$ 512,00 em despesas.','registros')]));
assert.match(repaired.answer,/512,00/);
assert.equal(verifyNumbers('R$ 1.234,56 e 0,5%',[{valor:1234.56,p:0.5}],''),true);
assert.equal(verifyNumbers('11/12/2026',[{data:'2026-12-11'}],''),true);
assert.equal(verifyNumbers('R$ 999,00',[{valor:1234.56}],''),false);
assert.ok((await runFarmTool(db,farm,'sql',{query:'delete'},today)).erro);
assert.ok((await runFarmTool(db,farm,'simular_concentrado',{...args,animais:-1},today)).erro);
assert.ok((await runFarmTool(db,farm,'consultar_registros',{dominios:['financeiro'],inicio:'2026-02-30',fim:null},today)).erro);
assert.ok((await runFarmTool(db,farm,'calcular',{operacao:'dividir',a:1,b:0},today)).erro);
assert.equal((await runFarmTool(db,farm,'calcular_mistura',{ingredientes:[{nome:'milho',kg:60,preco_kg:1.5},{nome:'soja',kg:40,preco_kg:4}]},today)).resultado.pricePerKg,2.5);
console.log('FARM_AGENT_QA: PASS (general advice without DB, multi-turn context, real scoped facts, tools, numeric retry, validation and unauthorized tool rejection)');

const traces=[];
const fallback=await farmAgent(db,farm,'Meio por cento.',[{role:'user',text:'40 animais de 400 kg, R$ 2/kg, 30 dias.'},{role:'assistant',text:'Qual percentual?'}],today,mock([call('simular_concentrado',args),respond('O total seria R$ 999,00.','simulacao'),respond('O total seria R$ 999,00.','simulacao')]),e=>traces.push(e));
assert.match(fallback.answer,/80 kg por dia/);assert.match(fallback.answer,/4\.800,00/);assert.ok(!fallback.answer.includes('999'));assert.ok(traces.some(e=>e.evento==='fallback'&&e.sucesso));
const s1=await runFarmTool(db,farm,'simular_concentrado',args,today),s2=await runFarmTool(db,farm,'simular_concentrado',{...args,animais:50},today);
assert.equal(verifiedScenarioFallback([s1,s2]),null);assert.match(verifiedScenarioFallback([s1,s1]),/80 kg por dia/);
console.log('FARM_AGENT_FALLBACK_QA: PASS (verified calculator output retained, no fabricated amount, ambiguous multiple scenarios rejected)');

assert.equal(explicitWeightPercent('Meio por cento do peso vivo.'),0.5);
assert.equal(explicitWeightPercent('0,5% do PV'),0.5);
assert.equal(explicitWeightPercent('0.5% de PV'),0.5);
assert.equal(explicitWeightPercent('0,5 % do peso vivo'),0.5);
assert.equal(explicitWeightPercent('meio por cento do PV'),0.5);
assert.equal(explicitWeightPercent('0,5% de juros ao mês'),null);
assert.equal(explicitWeightPercent('1% e depois 0,5%'),null);
const mistaken=await farmAgent(db,farm,'Meio por cento do peso vivo.',[],today,mock([call('simular_concentrado',{...args,percentual_pv:0.005}),respond('São 80 kg por dia e R$ 4.800,00 no período.','simulacao')]));
assert.match(mistaken.answer,/4\.800,00/);
const emptyPastures=await pastureFacts(db,farm,today);assert.equal(emptyPastures.piquetes_ativos,0);assert.deepEqual(emptyPastures.maior_descanso_registrado,[]);
data.piquetes=[{id:'p1',nome:'Piquete 1',ativo:true,area_ha:2,descanso_meta_dias:24,ocupacao_meta_dias:2},{id:'p2',nome:'Piquete 2',ativo:true,area_ha:2,descanso_meta_dias:24,ocupacao_meta_dias:2},{id:'p3',nome:'Piquete 3',ativo:true,area_ha:2,descanso_meta_dias:24,ocupacao_meta_dias:2},{id:'p4',nome:'Piquete 4',ativo:true,area_ha:2,descanso_meta_dias:24,ocupacao_meta_dias:2},{id:'inactive',nome:'Inativo',ativo:false}];
data.ocupacoes_piquetes=[{id:'a',piquete_id:'p1',lote_id:'l',entrada:'2026-11-01',saida:'2026-11-03',cabecas:10},{id:'b',piquete_id:'p2',lote_id:'l',entrada:'2026-12-01',saida:'2026-12-03',cabecas:10},{id:'c',piquete_id:'p3',lote_id:'l',entrada:'2026-12-10',saida:null,cabecas:10}];
const pasture=await pastureFacts(db,farm,today);assert.equal(pasture.piquetes_ativos,4);assert.equal(pasture.ocupados,1);assert.equal(pasture.sem_historico,1);assert.equal(pasture.maior_descanso_registrado[0].nome,'Piquete 1');assert.equal(pasture.maior_descanso_registrado[0].dias_descanso,38);
const pastureReply=await farmAgent(db,farm,'Qual piquete está mais tempo sem animal?',[],today,mock([call('consultar_piquetes',{}),respond('Piquete 1, com 38 dias de descanso registrado. Piquete 4 não tem histórico.','registros')]));
assert.match(pastureReply.answer,/38 dias/);
console.log('FARM_AGENT_PERCENT_PASTURE_QA: PASS (spoken percent correction, empty data, occupied, unknown history, longest known rest, scoped queries)');

for(const p of [0.1,0.2,0.3,0.4,0.5,0.75,1,1.5,2]){assert.equal(explicitWeightPercent(String(p).replace('.',',')+'% do PV'),p);const r=await runFarmTool(db,farm,'simular_concentrado',{...args,percentual_pv:p},today);assert.ok(Math.abs(r.kg_lote_dia-160*p)<1e-8);assert.ok(Math.abs(r.custo_periodo-9600*p)<1e-8);}
assert.equal(explicitWeightPercent('zero vírgula um por cento do PV'),0.1);
assert.equal(explicitWeightPercent('zero vírgula dois por cento'),0.2);
assert.equal(explicitWeightPercent('zero vírgula três por cento'),0.3);
const calc=await runFarmTool(db,farm,'calcular_calagem',{ha:13,ctc:4,vAtual:20,vAlvo:50,prnt:80},today);assert.equal(calc.resultado.totalT,19.5);
const soil=await runFarmTool(db,farm,'equivalencia_potassio',{ha:13,atual:5,alvo:10,unidade:'mg/dm3',profundidadeCm:20},today);assert.equal(soil.resultado.kKgHa,10);
const missing=await runFarmTool(db,farm,'consultar_laudos_solo',{piquete:null},today);assert.equal(missing.laudos_encontrados,0);
data.analises_solo=[{piquete_id:'p1',amostra:'QA-A',coleta:'2026-11-20',profundidade_inicio:0,profundidade_fim:20,cultura:'Mombaça',resultados:[{analyte:'k',unit:'mg/dm³',method:'Mehlich-1',value:5,status:'measured'}]}];
const report=await runFarmTool(db,farm,'consultar_laudos_solo',{piquete:'Piquete 1'},today);assert.equal(report.laudos_encontrados,1);assert.equal(report.laudos[0].resultados[0].value,5);assert.equal((await runFarmTool(db,farm,'consultar_laudos_solo',{piquete:'Piquete 2'},today)).laudos_encontrados,0);
console.log('FARM_AGENT_AGRONOMY_QA: PASS (arbitrary nutrition percentages, voice forms, shared calculation, soil units and scoped reports)');

const cl=await runFarmTool(db,farm,'classificar_solo_mehlich',{p:12,k:11.75,argila:20,pMethod:'Mehlich 1',kMethod:'Mehlich 1'},today);assert.equal(cl.resultado.P,'media');assert.equal(cl.resultado.K,'baixa');assert.ok((await runFarmTool(db,farm,'classificar_solo_mehlich',{p:12,k:11.75,argila:20,pMethod:'Resina',kMethod:'Mehlich 1'},today)).erro);console.log('SOIL_AGENT_CLASS_QA: PASS');

assert.equal(verifyNumbers('1. Ingredientes\n2. Mão de obra\nR$ 512,00',[{valor:512}],''),true);
assert.equal(verifyNumbers('1. Ingredientes\nR$ 999,00',[{valor:512}],''),false);
const mixedAdvice=await farmAgent(db,farm,'O que devo comparar ao fabricar ração?',[],today,mock([call('consultar_registros',{dominios:['financeiro'],inicio:null,fim:null}),respond('Compare custo dos ingredientes, moagem, mistura, perdas e a qualidade nutricional da ração pronta.','geral')]));assert.match(mixedAdvice.answer,/moagem/);
const badGeneral=await farmAgent(db,farm,'Quanto gastei?',[],today,mock([call('consultar_registros',{dominios:['financeiro'],inicio:null,fim:null}),respond('Você gastou R$ 999,00.','geral'),respond('As despesas registradas são R$ 512,00.','registros')]));assert.match(badGeneral.answer,/512,00/);assert.ok(!badGeneral.answer.includes('999'));
console.log('FARM_AGENT_GENERAL_QA: PASS (qualitative mode after tools, numbered formatting and numeric guard)');
