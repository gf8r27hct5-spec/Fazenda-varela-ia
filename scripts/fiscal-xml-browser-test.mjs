import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import ts from 'typescript';
const requireBrowser=createRequire(process.env.QA_BROWSER_PACKAGE_JSON||import.meta.url);
const {chromium}=requireBrowser('playwright');
const compile=p=>ts.transpileModule(readFileSync(new URL(p,import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const fixture="<nfeProc xmlns=\"http://www.portalfiscal.inf.br/nfe\" versao=\"4.00\"><NFe><infNFe Id=\"NFe15261212345678000195650010000001231123456781\" versao=\"4.00\"><ide><cUF>15</cUF><mod>65</mod><serie>1</serie><nNF>123</nNF><dhEmi>2026-12-08T10:00:00-03:00</dhEmi><tpAmb>1</tpAmb></ide><emit><xNome>Fornecedor QA</xNome></emit><det nItem=\"1\"><prod><xProd>Milho</xProd><uCom>KG</uCom><qCom>100.0000</qCom><vProd>180.00</vProd><vDesc>10.00</vDesc><indTot>1</indTot></prod></det><det nItem=\"2\"><prod><xProd>Soja</xProd><uCom>KG</uCom><qCom>20.0000</qCom><vProd>80.00</vProd><indTot>1</indTot></prod></det><total><ICMSTot><vProd>260.00</vProd><vDesc>10.00</vDesc><vNF>250.00</vNF></ICMSTot></total><cobr><dup><nDup>001</nDup><dVenc>2027-01-07</dVenc><vDup>250.00</vDup></dup></cobr></infNFe></NFe><protNFe><infProt><tpAmb>1</tpAmb><chNFe>15261212345678000195650010000001231123456781</chNFe><cStat>100</cStat></infProt></protNFe></nfeProc>";
const browser=await chromium.launch({headless:true});
try{
 const page=await browser.newPage();
 const r=await page.evaluate(({keySource,xmlSource,fixture})=>{
  const key={exports:{}},xml={exports:{}};
  new Function('exports','require','module',keySource)(key.exports,()=>{throw Error('unexpected require')},key);
  new Function('exports','require','module',xmlSource)(xml.exports,n=>{if(n!=='./fiscal-key')throw Error('unexpected require');return key.exports},xml);
  const parse=xml.exports.parseFiscalXml;
  const d=parse(fixture);
  const ok=[d.totalCents===25000,d.items.length===2,d.items[0].netCents===17000,d.items[1].quantity===20,d.installments[0].valueCents===25000,d.key==='15261212345678000195650010000001231123456781',d.warnings.length===2,parse(fixture.replace('<vNF>250.00','<vNF>260.00')).warnings.some(w=>w.includes('soma líquida'))];
  const invalid=[fixture.replace('<tpAmb>1','<tpAmb>2'),fixture.replace('<vDesc>10.00</vDesc><vNF>','<vDesc>9.00</vDesc><vNF>'),fixture.replace('nItem="2"','nItem="1"'),fixture.replace('<nNF>123','<nNF>124'),fixture.replace('2026-12-08T','2026-11-08T'),fixture.replace('<cStat>100','<cStat>110'),fixture.replace('<vProd>180.00','<vProd>-180.00'),fixture.replace('nfeProc xmlns','nfeProc xmlns:x'),'<DOCTYPE>'+fixture,'<!DOCTYPE nfeProc [<!ENTITY x SYSTEM "file:///etc/passwd">]>'+fixture,fixture.replace('<NFe>','<NFe><NFe/>'),fixture.replace('<nDup>001','<nDup>'),fixture.slice(0,-5)];
  for(const x of invalid){try{parse(x);ok.push(false)}catch{ok.push(true)}}
  return ok;
 },{keySource:compile('../src/lib/fiscal-key.ts'),xmlSource:compile('../src/lib/fiscal-xml.ts'),fixture});
 assert.ok(r.every(Boolean),'Fiscal XML assertions failed: '+r.map((v,i)=>v?null:i+1).filter(Boolean).join(','));
 console.log('FISCAL_XML_BROWSER_QA: PASS ('+r.length+' assertions)');
}finally{await browser.close()}
