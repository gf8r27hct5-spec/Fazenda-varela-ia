import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
const modules={};
for(const [name,path] of [['./recria-closing','../src/lib/recria-closing.ts'],['closed','../src/lib/lot-closed-economics.ts']]){
 const js=ts.transpileModule(readFileSync(new URL(path,import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,m={exports:{}};
 new Function('exports','require','module',js)(m.exports,n=>{if(!modules[n])throw Error('Unexpected import '+n);return modules[n]},m);modules[name]=m.exports;
}
const {closedLotEconomics:f}=modules.closed;
const farm='A',lot='L',start='2026-12-01',end='2026-12-09';
const a={id:'a',fazenda_id:farm,sistema:'corte',status:'vendido',data_entrada:'2026-09-07',peso_entrada:300,valor_compra:3000};
const e={id:'s',fazenda_id:farm,lote_id:lot,animal_id:'a',tipo:'venda',data_saida:'2026-12-06',valor_venda:4680,frete:100,outras_despesas:0,peso_final:390};
const c={id:'c',fazenda_id:farm,saida_id:'s',versao:1,animal_id:'a',lote_id:lot,data_entrada:a.data_entrada,data_saida:e.data_saida,peso_entrada:300,peso_final:390,aquisicao:3000,receita:4680,despesas_saida:100,suplemento:200,silagem:100,sanidade:100,mao_obra:100,demais_diretos:0,compartilhados:0};
const calc=(exits=[e],closings=[c],animals=[a])=>f(farm,lot,start,end,exits,closings,animals);
let count=0;const check=fn=>{fn();count++},close=(a,b)=>assert.ok(Math.abs(a-b)<1e-8);
const r=calc();check(()=>assert.equal(r.complete,true));check(()=>assert.equal(r.subset.total,360000));check(()=>assert.equal(r.subset.profit,108000));check(()=>assert.equal(r.subset.operating,50000));check(()=>assert.equal(r.subset.categories.suplemento,20000));check(()=>close(r.subset.margin,1080/4680*100));check(()=>close(r.subset.roi,30));check(()=>close(r.subset.operatingPerKg,500/90));check(()=>close(r.subset.operatingPerHeadDay,500/90));check(()=>assert.equal(r.subset.perHead,108000));
check(()=>assert.equal(calc([e],[c,{...c,id:'c2',versao:2,suplemento:250}]).subset.profit,103000));check(()=>assert.equal(calc([e],[]).missing,1));check(()=>assert.equal(calc([e],[]).subset,null));check(()=>assert.equal(calc([{...e,valor_venda:4700}]).stale,1));check(()=>assert.equal(calc([{...e,frete:101}]).stale,1));check(()=>assert.equal(calc([{...e,peso_final:391}]).stale,1));check(()=>assert.equal(calc([e],[c],[{...a,valor_compra:2999}]).stale,1));check(()=>assert.equal(calc([e],[c],[{...a,status:'ativo'}]).stale,1));check(()=>assert.equal(calc([e],[c],[a,a]).stale,1));check(()=>assert.equal(calc([e,e]),null));check(()=>assert.equal(calc([e,{...e,id:'s2'}]),null));check(()=>assert.equal(calc([e],[c,{...c,id:'dupe'}]),null));check(()=>assert.equal(calc([{...e,data_saida:end}]).exits,0));check(()=>assert.equal(calc([{...e,fazenda_id:'B'}]).exits,0));check(()=>assert.equal(calc([e],[{...c,fazenda_id:'B'}]).missing,1));check(()=>assert.equal(calc([e],[c],[{...a,fazenda_id:'B'}]).stale,1));check(()=>assert.equal(calc([e,{...e,id:'s2',animal_id:'b'}]).complete,false));check(()=>assert.equal(calc([e,{...e,id:'s2',animal_id:'b'}]).subset.profit,108000));check(()=>assert.equal(f(farm,lot,end,start,[e],[c],[a]),null));check(()=>assert.equal(calc([{...e,tipo:'transferencia'}]).exits,0));
console.log('LOT_CLOSED_ECONOMICS_QA: PASS ('+count+' assertions)');
