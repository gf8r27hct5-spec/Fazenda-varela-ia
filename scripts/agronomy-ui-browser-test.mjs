// Render the actual client components in Chromium with the pinned React dependencies.
// No server credentials, database, external APIs, or production writes.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {dirname,resolve} from 'node:path';
import ts from 'typescript';
import {verifyAgronomyUI,verifySoilImportUI} from './agronomy-ui-assertions.mjs';
const require=createRequire(import.meta.url),requireBrowser=createRequire(process.env.QA_BROWSER_PACKAGE_JSON||import.meta.url),{chromium}=requireBrowser('playwright');
const packageSource=(pkg,file,req=require)=>readFileSync(resolve(dirname(req.resolve(pkg+'/package.json')),file),'utf8');
const compile=p=>ts.transpileModule(readFileSync(new URL(p,import.meta.url),'utf8'),{fileName:p,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText;
const sources={
 'react':packageSource('react','cjs/react.production.js'),
 'react/jsx-runtime':packageSource('react','cjs/react-jsx-runtime.production.js'),
 'react-dom':packageSource('react-dom','cjs/react-dom.production.js'),
 'react-dom/client':packageSource('react-dom','cjs/react-dom-client.production.js'),
 'scheduler':packageSource('scheduler','cjs/scheduler.production.js',createRequire(require.resolve('react-dom/client'))),
 '@/lib/agronomy-calculator':compile('../src/lib/agronomy-calculator.ts'),
 '@/lib/soil-analysis':compile('../src/lib/soil-analysis.ts'),
 '@/components/fertilizer-calculators':compile('../src/components/fertilizer-calculators.tsx'),
 '@/components/agronomy-calculator':compile('../src/components/agronomy-calculator.tsx'),
 '@/components/soil-import':compile('../src/components/soil-import.tsx'),
 '@/components/fiscal-stock-receipt':compile('../src/components/fiscal-stock-receipt.tsx'),
 '@/lib/fiscal-stock-receipt':compile('../src/lib/fiscal-stock-receipt.ts'),
 './fiscal-purchase-prices':compile('../src/lib/fiscal-purchase-prices.ts'),
 './fiscal-history':compile('../src/lib/fiscal-history.ts'),
 '@/lib/fiscal-purchase-prices':compile('../src/lib/fiscal-purchase-prices.ts'),
 '@/app/actions':"exports.receiveStockPurchase=async form=>{window.receiptCalls.push(Object.fromEntries(form))};exports.saveFiscalPackagingRule=async form=>{window.packagingCalls.push(Object.fromEntries(form))}",
 'next/link':"module.exports={default:function Link(props){return require('react').createElement('a',{href:props.href},props.children)}}",
 '@/app/painel/solo/actions':"exports.recordSoil=()=>{throw Error('Unexpected write in QA')}"
};
// Keep all application layout rules, but omit external font imports in this offline fixture.
const css=readFileSync(new URL('../src/app/globals.css',import.meta.url),'utf8').replace(/^\s*@import\s+[^;]+;[^\n]*\n/gm,'');
const browser=await chromium.launch({headless:true});let current='',detail='';
const visible=async locator=>locator.first().waitFor({state:'visible',timeout:5000});
const stage=x=>{detail=x;};
const layout=async page=>{const d=await page.evaluate(()=>({width:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth}));assert.ok(d.scroll<=d.width+2,'Horizontal overflow: '+JSON.stringify(d));};
try{
 for(const size of [{name:'celular',width:390,height:844},{name:'tablet',width:768,height:1024},{name:'desktop',width:1440,height:900}]){
  const page=await browser.newPage({viewport:{width:size.width,height:size.height},locale:'pt-BR'});const errors=[];page.on('pageerror',e=>errors.push(e.message));
  try{
   await page.route('**/*',async route=>{if(route.request().url()==='http://127.0.0.1:3000/qa-isolated'){await route.fulfill({status:200,contentType:'text/html',body:'<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head><body><main class="app-main" id="root"></main></body></html>'})}else await route.abort()});
   async function mount(mode){await page.goto('http://127.0.0.1:3000/qa-isolated');await page.evaluate(css=>{const style=document.createElement('style');style.textContent=css;document.head.appendChild(style);},css);await page.evaluate(({sources,mode})=>{const cache={};function load(name){if(cache[name])return cache[name].exports;if(!Object.hasOwn(sources,name))throw Error('Unknown module '+name);const mod={exports:{}};cache[name]=mod;new Function('require','module','exports','process',sources[name])(load,mod,mod.exports,{env:{NODE_ENV:'production'}});return mod.exports;}const React=load('react'),root=load('react-dom/client').createRoot(document.getElementById('root'));window.receiptCalls=[];window.packagingCalls=[];const stock={id:'corn',name:'Milho QA',unit:'kg',quantity:100,average:2},soy={id:'soy',name:'Soja QA',unit:'kg',quantity:0,average:null},bad={id:'oil',name:'Óleo QA',unit:'L',quantity:10,average:4};const Receipt=load('@/components/fiscal-stock-receipt').FiscalStockReceipt;root.render(mode==='receipt'?React.createElement(React.Fragment,null,React.createElement(Receipt,{line:{id:'corn-line',description:'Milho QA',value:170,date:'2026-12-01',supplier:'Fornecedor QA',quantity:100,unit:'kg',digital:true},stocks:[stock,bad],today:'2026-12-13'}),React.createElement(Receipt,{line:{id:'soy-line',description:'Soja QA',value:80,date:'2026-12-01',supplier:'Fornecedor QA',quantity:2,unit:'sc',digital:true},stocks:[soy,bad],today:'2026-12-13',rules:[{id:'pack10',stockId:'soy',description:'soja qa',packageUnit:'sc',stockUnit:'kg',factor:10},{id:'pack20',stockId:'soy',description:'soja qa',packageUnit:'sc',stockUnit:'kg',factor:20}]})):mode==='agronomy'?React.createElement(load('@/components/agronomy-calculator').AgronomyCalculator,{reports:[]}):React.createElement(load('@/components/soil-import').SoilImport,{areas:[{id:'qa',nome:'Área fictícia'}]}));},{sources,mode});}
   current=size.name+' adubação';detail='montagem';await mount('agronomy');await visible(page.getByRole('heading',{name:'Calculadora agronômica',exact:true}));await verifyAgronomyUI(page,{visible,layout,stage});console.log('AGRONOMY_UI_QA PASS '+current);
   current=size.name+' laudo';detail='montagem';await mount('soil');await verifySoilImportUI(page,{visible,layout,stage});assert.deepEqual(errors,[]);console.log('AGRONOMY_UI_QA PASS '+current);
   current=size.name+' recebimento fiscal';detail='montagem';await mount('receipt');
   const corn=page.locator('details.app-card').nth(0),soy=page.locator('details.app-card').nth(1);
   await corn.locator('summary').first().click();
   const cornSubmit=corn.getByRole('button',{name:'Receber no estoque sem nova despesa'});assert.equal(await cornSubmit.isDisabled(),true);
   const cornSelect=corn.locator('select[name="estoque_id"]');assert.equal(await cornSelect.locator('option[value="oil"]').count(),0);await cornSelect.selectOption('corn');
   assert.equal(await corn.locator('input[name="quantidade"]').inputValue(),'100');assert.match(await corn.innerText(),/200 kg.*1,85/s);assert.equal(await cornSubmit.isDisabled(),true);
   await corn.locator('input[name="confirmacao"]').check();assert.equal(await cornSubmit.isEnabled(),true);await corn.locator('input[name="data_recebimento"]').fill('2026-12-12');assert.equal(await cornSubmit.isDisabled(),true);await corn.locator('input[name="confirmacao"]').check();
   await cornSubmit.click();await page.waitForFunction(()=>window.receiptCalls.length===1);
   assert.deepEqual(await page.evaluate(()=>window.receiptCalls[0]),{transacao_id:'corn-line',documento_digital:'sim',estoque_id:'corn',quantidade:'100',data_recebimento:'2026-12-12',confirmacao:'sim'});
   await soy.locator('summary').first().click();const receipt=soy.locator('form').filter({has:page.locator('input[name="documento_digital"]')});const soySubmit=receipt.getByRole('button',{name:'Receber no estoque sem nova despesa'});
   await receipt.locator('select[name="estoque_id"]').selectOption('soy');assert.equal(await soySubmit.isDisabled(),true);assert.equal(await receipt.locator('input[name="quantidade"]').count(),0);
   await receipt.locator('select[name="conversao_id"]').selectOption('pack10');assert.equal(await receipt.locator('input[name="quantidade"]').inputValue(),'20');assert.match(await receipt.innerText(),/4,00/);await receipt.locator('input[name="confirmacao"]').check();
   await receipt.locator('select[name="conversao_id"]').selectOption('pack20');assert.equal(await soySubmit.isDisabled(),true);assert.equal(await receipt.locator('input[name="quantidade"]').inputValue(),'40');await receipt.locator('select[name="conversao_id"]').selectOption('pack10');await receipt.locator('input[name="confirmacao"]').check();await soySubmit.click();await page.waitForFunction(()=>window.receiptCalls.length===2);
   assert.deepEqual(await page.evaluate(()=>window.receiptCalls[1]),{transacao_id:'soy-line',documento_digital:'sim',estoque_id:'soy',conversao_id:'pack10',quantidade:'20',data_recebimento:'2026-12-13',confirmacao:'sim'});assert.deepEqual(await page.evaluate(()=>window.packagingCalls),[]);await layout(page);assert.deepEqual(errors,[]);console.log('FISCAL_STOCK_UI_QA PASS '+size.name+' real receipt component, units, packaging, cost and explicit confirmation');
  }finally{await page.close()}
 }
 console.log('AGRONOMY_UI_QA: PASS (9 scenarios; real client components, mock actions, no credentials)');
}catch(e){console.error('AGRONOMY_UI_QA FAIL '+current+' / '+detail);throw e;}finally{await browser.close()}
