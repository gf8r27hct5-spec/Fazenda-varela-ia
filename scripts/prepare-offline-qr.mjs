// Reuse the pinned, lockfile-verified jsqr dependency; no remote script or CDN.
import {createRequire} from 'node:module';
import {readFile,writeFile} from 'node:fs/promises';
import {dirname,join} from 'node:path';
const require=createRequire(import.meta.url),entry=require.resolve('jsqr'),root=dirname(dirname(entry));
const meta=JSON.parse(await readFile(join(root,'package.json'),'utf8'));
if(meta.version!=='1.4.0')throw Error('Unexpected offline QR decoder version');
const source=await readFile(entry,'utf8'),license=await readFile(join(root,'LICENSE'),'utf8');
if(!source.includes('jsQR'))throw Error('Invalid jsQR browser bundle');
await writeFile(new URL('../public/offline-jsqr.js',import.meta.url),source);
await writeFile(new URL('../public/offline-jsqr.LICENSE.txt',import.meta.url),license);
console.log('OFFLINE_QR_ASSET_READY');

// Compile the same audited TypeScript modules used by the online form into a self-contained browser script.
const ts=(await import('typescript')).default;
const compile=async name=>ts.transpileModule(await readFile(new URL('../src/lib/'+name+'.ts',import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const keyCode=await compile('fiscal-key'),xmlCode=await compile('fiscal-xml');
const bundle='(function(){"use strict";const key={exports:{}},xml={exports:{}};\n(function(exports,require,module){\n'+keyCode+'\n})(key.exports,()=>{throw Error("Unexpected dependency")},key);\n(function(exports,require,module){\n'+xmlCode+'\n})(xml.exports,n=>{if(n!=="./fiscal-key")throw Error("Unexpected dependency");return key.exports},xml);\nwindow.offlineFiscalXml=Object.freeze({parse:xml.exports.parseFiscalXml});\n})();\n';
await writeFile(new URL('../public/offline-fiscal-xml.js',import.meta.url),bundle);
console.log('OFFLINE_XML_ASSET_READY');

// Calculator code is generated from the same pure modules as the online calculators.
const calcModules=['purchase-simulator','supplement-plan','silo-capacity','agronomy-calculator','feed-recipe','recria-economics','nutrition-plan','nutrition-stock','silage-harvest','feed-overhead','animal-cost'];
let calcBundle='(function(){"use strict";const modules={};\n';
for(const name of calcModules){const code=await compile(name);calcBundle+='modules['+JSON.stringify(name)+']={exports:{}};\n(function(exports,require,module){\n'+code+'\n})(modules['+JSON.stringify(name)+'].exports,()=>{throw Error("Unexpected calculator dependency")},modules['+JSON.stringify(name)+']);\n';}
calcBundle+='window.offlineCalculators=Object.freeze(Object.assign({},...Object.values(modules).map(m=>m.exports)));\n})();\n';
await writeFile(new URL('../public/offline-calculator-core.js',import.meta.url),calcBundle);
console.log('OFFLINE_CALCULATORS_ASSET_READY');
