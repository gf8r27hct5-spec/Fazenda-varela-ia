// Synthetic two-sample laboratory report, no account or farm data.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
import sharp from 'sharp';
function load(p,deps={}){const e={};new Function('require','module','exports',ts.transpileModule(readFileSync(new URL(p,import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(k=>deps[k],{exports:e},e);return e}
const {normalizeSoilDraft,soilPayload}=load('../src/lib/soil-extraction.ts',{'@/lib/soil-analysis':load('../src/lib/soil-analysis.ts')});
const lines=['LABORATORIO QA - DOCUMENTO FICTICIO','Coleta: 01/12/2026 - Cultura: Mombaca','Analito / unidade / metodo | QA-A | QA-B','Profundidade (cm) | 0-20 | 20-40','P (mg/dm3), Mehlich 1 | 12 | 5','K (mg/dm3), Mehlich 1 | 11,75 | 42','Ca (cmolc/dm3), KCl | 1,5 | 0,8','Mg (cmolc/dm3), KCl | 0,5 | 0,3','CTC pH 7 (cmolc/dm3) | 4,0 | 3,0','V (%) | 50 | 40','Argila (%) | 20 | 30','S (mg/dm3) | nao solicitado | nao solicitado'];
const svg='<svg xmlns="http://www.w3.org/2000/svg" width="1100" height="750"><rect width="1100" height="750" fill="white"/>'+lines.map((x,i)=>'<text x="25" y="'+(45+i*54)+'" font-family="monospace" font-size="25" fill="black">'+x+'</text>').join('')+'</svg>';
const png=await sharp(Buffer.from(svg)).png().toBuffer();
// Minimal valid one-page vector PDF, offsets computed in bytes. ASCII only.
function pdfFixture(){
 const literal=s=>s.replace(/([\\()])/g,'\\$1');
 const stream='BT /F1 12 Tf 40 795 Td 28 TL '+lines.map((x,i)=>(i?'T* ':'')+'('+literal(x)+') Tj').join('\n')+' ET';
 const objects=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R] /Count 1 >>','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>','<< /Type /Font /Subtype /Type1 /BaseFont /Courier >>','<< /Length '+Buffer.byteLength(stream)+' >>\nstream\n'+stream+'\nendstream'];
 let text='%PDF-1.4\n';const offsets=[0];for(const [i,obj] of objects.entries()){offsets.push(Buffer.byteLength(text));text+=(i+1)+' 0 obj\n'+obj+'\nendobj\n';}const xref=Buffer.byteLength(text);
 return Buffer.from(text+'xref\n0 '+offsets.length+'\n0000000000 65535 f \n'+offsets.slice(1).map(x=>String(x).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n');
}
const model=process.env.OPENAI_SOIL_MODEL||process.env.OPENAI_RECEIPT_MODEL||'gpt-4.1-mini';
if(!process.env.OPENAI_API_KEY)throw Error('SOIL_LIVE_QA missing key');
for(const [mime,bytes] of [['image/png',png],['application/pdf',pdfFixture()]]){
 const start=performance.now();const response=await fetch('https://api.openai.com/v1/responses',{method:'POST',headers:{Authorization:'Bearer '+process.env.OPENAI_API_KEY,'Content-Type':'application/json'},body:JSON.stringify(soilPayload('data:'+mime+';base64,'+bytes.toString('base64'),mime,model)),signal:AbortSignal.timeout(45000)});
 assert.ok(response.ok,'SOIL_LIVE_QA '+mime+' HTTP '+response.status);const data=await response.json();
 assert.notEqual(data.status,'incomplete');const raw=data.output?.flatMap(x=>x.content||[]).find(x=>x.type==='output_text')?.text;assert.ok(raw);
 const parsed=JSON.parse(raw),reports=normalizeSoilDraft(parsed);console.log('SOIL_LIVE_QA synthetic diagnostic '+mime+' '+JSON.stringify({raw:parsed.amostras?.map(r=>({amostra:r.amostra,resultados:r.resultados?.map(x=>({analyte:x.analyte,unit:x.unit,method:x.method,status:x.status,value:x.value}))})),normalized:reports.map(r=>({amostra:r.amostra,analytes:r.resultados.map(x=>x.analyte),avisos:r.avisos}))}));assert.equal(reports.length,2);
 for(const [id,startDepth,endDepth,p,k,ca,mg,ctc,v,clay] of [['QA-A',0,20,12,11.75,1.5,0.5,4,50,20],['QA-B',20,40,5,42,0.8,0.3,3,40,30]]){
 const r=reports.find(x=>x.amostra===id);assert.ok(r,'Missing sample '+id);assert.equal(r.inicio,startDepth);assert.equal(r.fim,endDepth);assert.equal(r.coleta,'2026-12-01');
 for(const [analyte,value,unit] of [['p_mehlich',p,'mg/dm³'],['k',k,'mg/dm³'],['ca',ca,'cmolc/dm³'],['mg',mg,'cmolc/dm³'],['ctc_T',ctc,'cmolc/dm³'],['v',v,'%'],['argila',clay,'%']]){const x=r.resultados.find(y=>y.analyte===analyte);assert.ok(x,analyte+' missing '+id);assert.equal(x.value,value,id+' '+analyte);assert.equal(x.unit,unit);}
 for(const k of ['k','p_mehlich'])assert.match(r.resultados.find(x=>x.analyte===k).method,/mehlich\s*[-–]?\s*1/i);
 const s=r.resultados.find(x=>x.analyte==='s');assert.ok(!s||s.value===null,'Unmeasured S must not become zero');
 }
 console.log('SOIL_LIVE_QA PASS '+mime+' two samples, units, dates, decimals and depths '+Math.round(performance.now()-start)+'ms');
}
