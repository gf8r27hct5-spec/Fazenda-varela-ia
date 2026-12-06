import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import ts from 'typescript';
async function load(path){const source=await readFile(new URL('../src/lib/'+path,import.meta.url),'utf8');const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;return import('data:text/javascript;base64,'+Buffer.from(js).toString('base64'));}
const {saleCostSummary,parseSaleDestination,confirmedSaleCost}=await load('sale-cost-classification.ts');
const {animalCostSnapshot}=await load('animal-cost.ts');
const base={tipo:'despesa',status:'pendente',origem:'manual',data_competencia:'2026-12-05',centro_custo_id:'geral'};
const rows=[{...base,valor:3000,destino_custo_venda:'venda'},{...base,valor:10000,destino_custo_venda:'investimento'},{...base,valor:2000,destino_custo_venda:'outra_receita'},{...base,valor:500},{...base,valor:100,aquisicao_animal:true},{...base,valor:900,status:'cancelado'}];
const s=saleCostSummary(rows);assert.equal(s.geral,1560000);assert.equal(s.venda,300000);assert.equal(s.investimento,1000000);assert.equal(s.outra_receita,200000);assert.equal(s.revisar,50000);assert.equal(s.diretos,10000);
const r=animalCostSnapshot([{status:'ativo',sistema:'corte'},{status:'ativo',sistema:'leite'}],rows,[],{start:'2026-12-01',end:'2026-12-06',days:6},'corte','competencia','venda');assert.equal(r.heads,1);assert.equal(r.total,3000);assert.equal(r.perDay,500);
assert.equal(parseSaleDestination(undefined),'revisar');assert.equal(parseSaleDestination('investimento'),'investimento');assert.equal(parseSaleDestination('invalido'),null);assert.equal(confirmedSaleCost({...base,destino_custo_venda:'venda'}),true);assert.equal(confirmedSaleCost({...base,destino_custo_venda:'venda',aquisicao_animal:true}),false);assert.equal(confirmedSaleCost({...base,destino_custo_venda:'investimento'}),false);
console.log('SALE_COST_CLASSIFICATION_TEST: PASS (15 assertions)');
