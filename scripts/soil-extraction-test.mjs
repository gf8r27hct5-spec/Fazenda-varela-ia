import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import ts from 'typescript';
function load(p,deps={}){const e={};new Function('require','module','exports',ts.transpileModule(readFileSync(new URL(p,import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(k=>deps[k],{exports:e},e);return e}
const {normalizeSoilDraft,soilPayload,canonicalSoilUnit}=load('../src/lib/soil-extraction.ts',{'@/lib/soil-analysis':load('../src/lib/soil-analysis.ts')});
const sample={amostra:'QA',coleta:'2026-12-01',inicio:0,fim:20,resultados:[{analyte:'k',unit:'mg/dm³',method:'Mehlich 1',status:'measured',value:11.75},{analyte:'ca',unit:'mg/dm³',method:'',status:'measured',value:2},{analyte:'p_mehlich',unit:'mg/dm³',method:'Mehlich 1',status:'measured',value:0}]};
const d=normalizeSoilDraft({amostras:[sample,{...sample,amostra:'QA2',inicio:20,fim:40}]});assert.equal(d.length,2);assert.equal(d[0].resultados[0].value,11.75);assert.equal(d[0].resultados.length,2);assert.equal(d[0].resultados[1].value,0);assert.equal(d[1].inicio,20);assert.equal(normalizeSoilDraft({amostras:[{...sample,resultados:[sample.resultados[0],sample.resultados[0]]} ]})[0].resultados.length,0);assert.equal(soilPayload('data:application/pdf;base64,QQ==','application/pdf','test').input[0].content[1].type,'input_file');assert.equal(soilPayload('data:image/png;base64,QQ==','image/png','test').store,false);console.log('SOIL_IMPORT_QA: PASS (samples, zero, missing units, ambiguity, payload)');

assert.equal(canonicalSoilUnit('mg/dm3'),'mg/dm³');assert.equal(canonicalSoilUnit('mg / dm^3'),'mg/dm³');assert.equal(canonicalSoilUnit('cmol(c)/dm3'),'cmolc/dm³');assert.equal(canonicalSoilUnit('mg/kg'),'mg/kg');const ascii=normalizeSoilDraft({amostras:[{...sample,resultados:[{analyte:'p_mehlich',unit:'mg/dm3',method:'Mehlich 1',status:'measured',value:12},{analyte:'k',unit:'mg/kg',method:'Mehlich 1',status:'measured',value:42}]}]})[0];assert.equal(ascii.resultados.length,1);assert.equal(ascii.resultados[0].value,12);assert.equal(ascii.resultados[0].unit,'mg/dm³');assert.ok(ascii.avisos.some(x=>x.includes('incompatível')));assert.ok(ascii.avisos.some(x=>x.includes('Campos essenciais')));console.log('SOIL_UNIT_QA: PASS (typographic aliases, incompatible units refused, missing fields warned)');

const ctc=(analyte,method,value)=>({analyte,method,value,status:'measured',unit:'cmolc/dm3'});
const ctcResult=(results)=>normalizeSoilDraft({amostras:[{...sample,resultados:results}]})[0];
assert.deepEqual(ctcResult([ctc('ctc_ph7','pH 7',4),ctc('ctc_efetiva','efetiva',2)]).resultados.map(x=>[x.analyte,x.value]),[['ctc_T',4],['ctc_t',2]]);
assert.equal(ctcResult([ctc('ctc_t','pH 7',4)]).resultados[0].analyte,'ctc_T');
assert.equal(ctcResult([ctc('ctc_T','CTC efetiva',2)]).resultados[0].analyte,'ctc_t');
assert.equal(ctcResult([ctc('ctc_t','',4)]).resultados.length,0);
assert.equal(ctcResult([ctc('ctc_ph7','efetiva',4)]).resultados.length,0);
assert.equal(ctcResult([ctc('ctc_efetiva','pH 7',4)]).resultados.length,0);
assert.equal(ctcResult([ctc('ctc_ph7','pH 7',4),ctc('ctc_t','pH 7',5)]).resultados.length,0);
assert.ok(ctcResult([ctc('ctc_ph7','efetiva',4)]).avisos.some(x=>x.includes('ambíguo')));
const schema=soilPayload('data:application/pdf;base64,QQ==','application/pdf','test').text.format.schema.properties.amostras.items.properties.resultados.items.properties.analyte.enum;assert.ok(schema.includes('ctc_ph7')&&schema.includes('ctc_efetiva'));assert.ok(!schema.includes('ctc_t')&&!schema.includes('ctc_T'));
console.log('SOIL_CTC_QA: PASS (distinct extraction identifiers, explicit legacy qualifier, ambiguity and duplicate rejection)');
