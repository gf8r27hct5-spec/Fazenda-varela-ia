// Regression tests for the real receipt smoke runner, without API calls or credentials.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const mock = `
const scenario=process.env.QA_SCENARIO;
globalThis.fetch=async(url,options)=>{
 if(url!=='https://api.openai.com/v1/responses')throw Error('unexpected URL');
 const payload=JSON.parse(options.body);
 if(payload.model!=='qa-model'||payload.store!==false||!payload.input[0].content[1].image_url.startsWith('data:image/png;base64,'))throw Error('bad payload');
 if(scenario==='network')throw Error('network');
 if(scenario==='rejected')return {ok:false,status:401,json:async()=>({error:{code:'invalid_api_key'}})};
 if(scenario==='empty')return {ok:true,json:async()=>({output:[]})};
 const draft={data:'05/12/26',vencimento:null,prazo_dias:30,total:252,status:'pendente',itens:[{valor:252,quantidade:2}],alertas:[]};
 if(scenario==='wrong')draft.total=280;
 if(scenario==='wrong_status')draft.status='pago';
 if(scenario==='unit_confusion'||scenario==='conflicting_evidence'){draft.subtotal_impresso=280;draft.desconto_geral_impresso=28;draft.itens[0]={valor:126,quantidade:2,preco_unitario_bruto_impresso:scenario==='conflicting_evidence'?100:140,total_bruto_impresso:280};}
 if(scenario==='unit_without_evidence')draft.itens[0].valor=126;
 return {ok:true,json:async()=>({output:[{content:[{type:'output_text',text:scenario==='malformed'?'not json':JSON.stringify(draft)}]}]})};
};
`;
const preload='data:text/javascript;base64,'+Buffer.from(mock).toString('base64');
const runner=fileURLToPath(new URL('./receipt-smoke.mjs',import.meta.url));
const scenarios=['missing','rejected','empty','wrong','wrong_status','malformed','network','correct','unit_confusion','conflicting_evidence','unit_without_evidence'];
const markers={missing:'missing_key',rejected:'upstream',empty:'no_output',wrong:'"pass":false',wrong_status:'"pass":false',malformed:'SyntaxError',network:'failure',correct:'"pass":true',unit_confusion:'"pass":true',conflicting_evidence:'"pass":false',unit_without_evidence:'"pass":false'};
for(const scenario of scenarios){
 const result=spawnSync(process.execPath,['--import',preload,runner],{encoding:'utf8',timeout:30000,env:{...process.env,OPENAI_API_KEY:scenario==='missing'?'':'synthetic-test-key',OPENAI_RECEIPT_MODEL:'qa-model',QA_SCENARIO:scenario}});
 assert.ifError(result.error);
 assert.equal(result.status,['correct','unit_confusion'].includes(scenario)?0:1,scenario);
 assert.ok((result.stdout+result.stderr).includes(markers[scenario]),scenario+' diagnostic');
 console.log('PASS',scenario);
}
console.log(scenarios.length+' offline regression cases passed');
