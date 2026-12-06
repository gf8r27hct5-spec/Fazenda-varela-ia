import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import ts from 'typescript';
const src=await readFile(new URL('../src/lib/silage-harvest.ts',import.meta.url),'utf8');
const js=ts.transpileModule(src,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;
const {silageHarvest}=await import('data:text/javascript;base64,'+Buffer.from(js).toString('base64'));
const r=silageHarvest(10,300000,30,15,48000);
assert.equal(r.tonnes,300);assert.equal(r.yield,30);assert.equal(r.usable,255);assert.equal(r.dm,90);assert.equal(r.usableDM,76.5);assert.equal(r.costHa,4800);assert.equal(r.costGross,160);assert.equal(r.costUsable,48000/255);assert.equal(r.costUsableDM,48000/76.5);assert.equal(silageHarvest(10,300000,null,null,null).costGross,null);assert.equal(silageHarvest(10,300000,30,null,48000).usable,null);assert.equal(silageHarvest(0,300000,30,15,48000),null);assert.equal(silageHarvest(10,300000,30,100,48000),null);
console.log('SILAGE_HARVEST_TEST: PASS (13 assertions)');
