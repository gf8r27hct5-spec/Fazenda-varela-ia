// One integration check on a synthetic receipt. Never logs a key, photo or personal data.
import {readFile} from 'node:fs/promises';
import ts from 'typescript';
import sharp from 'sharp';
const source=await readFile(new URL('../src/lib/receipt-vision.ts',import.meta.url),'utf8');
const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;
const {receiptPayload,normalizeReceipt}=await import('data:text/javascript;base64,'+Buffer.from(js).toString('base64'));
const lines=['AGROPECUARIA TESTE','ORDEM DE ENTREGA','DATA: 05/12/26','RACAO CRESCIMENTO 30KG','2 SC X 140,00 = 280,00','P.PAG: A PRAZO 30 DIAS','SUBTOTAL: 280,00','DESCONTO 10%: 28,00','TOTAL: 252,00','PAGO: 252,00','CREDIARIO: 252,00'];
const svg='<svg xmlns="http://www.w3.org/2000/svg" width="820" height="650"><rect width="820" height="650" fill="white"/>'+lines.map((line,i)=>'<text x="40" y="'+(52+i*50)+'" font-size="30" font-family="monospace" fill="black">'+line+'</text>').join('')+'</svg>';
const image=await sharp(Buffer.from(svg)).png().toBuffer();
const safe=v=>typeof v==='string'&&/^[a-zA-Z0-9_.\[\]-]{1,100}$/.test(v)?v:'unknown';
if(!process.env.OPENAI_API_KEY){console.error('RECEIPT_SMOKE missing_key');process.exit(1)}
let approved=false;
for(const model of [process.env.OPENAI_RECEIPT_MODEL||'gpt-4.1-mini']){
 try{
  const r=await fetch('https://api.openai.com/v1/responses',{method:'POST',headers:{Authorization:'Bearer '+process.env.OPENAI_API_KEY,'Content-Type':'application/json'},body:JSON.stringify(receiptPayload('data:image/png;base64,'+image.toString('base64'),model)),signal:AbortSignal.timeout(40000)});
  const b=await r.json();
  if(!r.ok){console.log('RECEIPT_SMOKE upstream',JSON.stringify({model,status:r.status,code:safe(b.error?.code||b.error?.type),param:safe(b.error?.param)}));if([401,429].includes(r.status))break;continue}
  const output=b.output?.flatMap(x=>x.content||[]).find(x=>x.type==='output_text')?.text;
  if(!output){console.log('RECEIPT_SMOKE no_output',model);continue}
  const d=normalizeReceipt(JSON.parse(output)),pass=d.total===252&&d.status==='pendente'&&d.data==='2026-12-05'&&d.vencimento==='2027-01-04'&&d.itens?.length===1&&d.itens[0].valor===252&&d.itens[0].quantidade===2;
  console.log('RECEIPT_SMOKE',JSON.stringify({model,pass,total:d.total,status:d.status,date:d.data,due:d.vencimento,items:d.itens?.length,net:d.itens?.[0]?.valor,quantity:d.itens?.[0]?.quantidade,subtotal:d.subtotal_impresso,discount:d.desconto_geral_impresso,gross:d.itens?.[0]?.total_bruto_impresso,unit:d.itens?.[0]?.preco_unitario_bruto_impresso}));if(pass){approved=true;break;}
 }catch(e){console.log('RECEIPT_SMOKE failure',model,safe(e?.name))}
}

// A missing key, rejected request, malformed extraction or failed assertion is never a pass.
if(!approved){console.error('RECEIPT_SMOKE failed');process.exitCode=1;}
