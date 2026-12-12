import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import {writeFixture} from './homologacao-gravacao.mjs';
const requireBrowser=createRequire(process.env.QA_BROWSER_PACKAGE_JSON || import.meta.url);
const {chromium}=requireBrowser('playwright');
const base='http://127.0.0.1:3000';
const authenticated=process.argv.includes('--authenticated');
const writes=process.argv.includes('--write-fixture');
assert.ok(!writes||authenticated,'Write suite requires authenticated QA.');
const sizes=[{name:'celular',width:390,height:844},{name:'tablet',width:768,height:1024},{name:'desktop',width:1440,height:900}];
const browser=await chromium.launch({headless:true});
let current='inicialização',detail='início',passed=0;
const stage=s=>{detail=s;};
async function check(name,fn){current=name;detail='início';await fn();passed++;console.log('PASS '+name);}
async function visible(locator){await locator.first().waitFor({state:'visible',timeout:20000});}
async function open(page,path){const response=await page.goto(base+path,{waitUntil:'domcontentloaded',timeout:30000});assert.ok(response&&response.status()<400);assert.equal(new URL(page.url()).origin,base);}
async function layout(page){await page.evaluate(()=>document.fonts.ready);const dimensions=await page.evaluate(()=>({scroll:document.documentElement.scrollWidth,width:document.documentElement.clientWidth}));assert.ok(dimensions.scroll<=dimensions.width+2);}
async function loginPage(page){await visible(page.getByRole('heading',{name:'Bom ter você de volta.'}));await visible(page.locator('input[autocomplete="current-password"]'));await visible(page.getByRole('button',{name:/Entrar na fazenda/}));}
async function protectedPage(page,path){await open(page,path);await loginPage(page);assert.equal(await page.locator('.app-header').count(),0);}
try{
 if(authenticated){
  assert.ok(process.env.QA_EMAIL&&process.env.QA_PASSWORD&&process.env.QA_FARM_NAME,'Configure the dedicated QA environment.');
 }
 for(const size of sizes){
  const context=await browser.newContext({viewport:{width:size.width,height:size.height},locale:'pt-BR',acceptDownloads:false});
  const page=await context.newPage();
  const errors=[];page.on('pageerror',e=>errors.push(e.name));
  try{
   await check(size.name+' login e responsividade',async()=>{await open(page,'/');await loginPage(page);await layout(page);});
   await check(size.name+' cadastro e recuperação',async()=>{
    await page.getByRole('link',{name:'Criar conta',exact:true}).click();await visible(page.getByRole('heading',{name:'Comece por aqui.'}));await layout(page);
    await page.getByRole('link',{name:'Entrar',exact:true}).click();await loginPage(page);
    await page.getByRole('link',{name:'Esqueci minha senha'}).click();await visible(page.getByRole('heading',{name:'Recupere seu acesso.'}));await layout(page);
   });
   await check(size.name+' rotas privadas sem sessão',async()=>{
    for(const path of ['/painel','/painel/financeiro','/painel/custo-animal','/painel/simular-compra','/painel/inteligencia-pecuaria','/painel/assistente','/painel/notas','/painel/notas/historico','/painel/nutricao/diario','/painel/nutricao/comparar','/painel/nutricao/receitas','/painel/nutricao/fabricacao','/painel/nutricao/fabricacao/custeio','/painel/adubacao','/painel/solo'])await protectedPage(page,path);
    const res=await context.request.get(base+'/api/backup/exportar',{maxRedirects:0});assert.equal(res.status(),401);
    stage('proteção de origem das APIs de IA');
    for(const path of ['/api/assistant/ask','/api/assistant/speech','/api/ai/transcribe','/api/ai/receipt','/api/ai/soil']){
     const denied=await context.request.post(base+path,{headers:{origin:'https://foreign.example','sec-fetch-site':'cross-site'},data:{question:'QA sem sessão'}});assert.equal(denied.status(),403);
     const anonymous=await context.request.post(base+path,{headers:{origin:base,'sec-fetch-site':'same-origin'},data:{question:'QA sem sessão'}});assert.equal(anonymous.status(),401);
    }
   });
   if(authenticated){
    await check(size.name+' login e isolamento da fazenda de teste',async()=>{
     await open(page,'/');
     await page.locator('input[autocomplete="username"]').fill(process.env.QA_EMAIL);
     await page.locator('input[autocomplete="current-password"]').fill(process.env.QA_PASSWORD);
     await page.getByRole('button',{name:/Entrar na fazenda/}).click();
     await page.waitForURL('**/painel',{timeout:30000});
     await visible(page.getByRole('heading',{name:'Visão geral da fazenda'}));
     const farm=page.locator('.fv-summary strong');
     await visible(farm);assert.equal((await farm.innerText()).trim(),process.env.QA_FARM_NAME.trim(),'Wrong farm: stop immediately.');
     await layout(page);
    });
    await check(size.name+' navegação por gestão',async()=>{
     await page.getByRole('navigation',{name:'Navegação principal'}).getByRole('link',{name:'Gestão'}).click();
     await visible(page.getByRole('heading',{name:'Gestão da propriedade'}));await layout(page);
     await page.getByRole('link',{name:'Custos por animal',exact:true}).click();
     await visible(page.getByRole('heading',{name:'Custo por animal'}));await layout(page);
     await visible(page.getByRole('heading',{name:'Conciliação e rateio — prévia'}));
     await visible(page.getByRole('heading',{name:'Fechamento conferido por venda'}));
    });
    await check(size.name+' filtros e validação do período',async()=>{
     await page.locator('select[name="periodo"]').selectOption('personalizado');
     await page.locator('input[name="inicio"]').fill('2026-01-01');
     await page.locator('input[name="fim"]').fill('2025-12-31');
     await page.getByRole('button',{name:'Calcular custo por animal'}).click();
     await visible(page.getByRole('alert').filter({hasText:'Período inválido'}));
     await page.locator('input[name="inicio"]').fill('2025-12-01');
     await page.locator('input[name="fim"]').fill('2025-12-31');
     await page.getByRole('button',{name:'Calcular custo por animal'}).click();
     await visible(page.getByRole('heading',{name:'Custo médio por cabeça'}));
     assert.equal(await page.getByRole('alert').filter({hasText:'Período inválido'}).count(),0);
     await layout(page);
    });
    await check(size.name+' simulador de compra sem gravação',async()=>{
     stage('link de acesso');
     const access=page.getByRole('link',{name:'Simular compra de gado',exact:true});await visible(access);assert.equal(await access.getAttribute('href'),'/painel/simular-compra');await access.click();
     stage('título da calculadora');await visible(page.getByRole('heading',{name:'Simular compra de gado',exact:true}));
     const fill=async(label,value)=>{stage('preenchimento: '+label);const field=page.getByLabel(label,{exact:true});await visible(field);await field.fill(value);assert.equal(await field.inputValue(),value);};
     await fill('Quantidade de cabeças','40');
     await fill('Peso de compra por cabeça (kg)','340');
     await fill('Preço por kg vivo (R$)','10');
     await fill('Duração do ciclo (dias)','100');
     await fill('Ganho médio diário (kg/dia)','1');
     await fill('Concentrado (% do peso vivo/dia)','0.5');
     await fill('Concentrado (R$/kg)','2');
     await fill('Equipe total (R$/mês)','4000');
     await fill('Total de cabeças para diluir os custos fixos','200');
     await fill('Preço esperado da arroba (R$)','345');
     await fill('Rendimento de carcaça (%)','51');
     stage('resultado matemático esperado');await visible(page.getByRole('heading',{name:/52\.181,33 de resultado do lote/}));
     stage('preço máximo de compra');await visible(page.getByText('Preço máximo de aquisição',{exact:false}).or(page.getByText('Compra máxima para retorno desejado',{exact:true})));
     stage('confirmação das premissas');await page.getByLabel('Conferi todos os custos e os campos com valor zero.',{exact:true}).check();
     assert.equal(await page.getByText('Estimativa preliminar:',{exact:false}).count(),0);
     await layout(page);
     const originalTheme=await page.evaluate(()=>document.documentElement.getAttribute('data-theme'));
     for(const theme of ['light','dark','system-dark']){
      await page.emulateMedia({colorScheme:theme==='system-dark'?'dark':'light'});
      await page.evaluate(t=>{if(t==='system-dark')document.documentElement.removeAttribute('data-theme');else document.documentElement.setAttribute('data-theme',t)},theme);
      for(const label of ['Preço por kg vivo (R$)','Forma de compra']){
       stage('contraste: '+theme+' / '+label);const field=page.getByLabel(label,{exact:true});await visible(field);await field.focus();
       const contrast=await field.evaluate(el=>{
        const style=getComputedStyle(el),parse=v=>v.match(/[\d.]+/g).slice(0,3).map(Number);
        const lum=v=>parse(v).map(n=>{const x=n/255;return x<=.04045?x/12.92:((x+.055)/1.055)**2.4}).reduce((s,n,i)=>s+n*[.2126,.7152,.0722][i],0);
        const a=lum(style.color),b=lum(style.backgroundColor);return (Math.max(a,b)+.05)/(Math.min(a,b)+.05);
       });
       assert.ok(contrast>=4.5,'insufficient field contrast: '+theme+' '+label+' '+contrast);
      }
     }
     await page.evaluate(t=>{if(t===null)document.documentElement.removeAttribute('data-theme');else document.documentElement.setAttribute('data-theme',t)},originalTheme);
     await page.emulateMedia({colorScheme:null});
     await fill('Total de cabeças para diluir os custos fixos','39');
     await visible(page.getByRole('alert').filter({hasText:'O total de cabeças para rateio'}));
     await fill('Total de cabeças para diluir os custos fixos','200');
     await fill('Preço esperado da arroba (R$)','1');
     await visible(page.getByText('Resultado negativo neste cenário.',{exact:false}));
     await fill('Quantidade de cabeças','0');
     await visible(page.getByText('Preencha os preços e todos os campos com valores válidos para obter a projeção.',{exact:true}));
     assert.equal(await page.getByRole('heading',{name:'5. Resultado projetado'}).count(),0);
    });
    await check(size.name+' inteligência pecuária protegida e editável',async()=>{
     await open(page,'/painel/inteligencia-pecuaria');await visible(page.getByRole('heading',{name:'Inteligência Pecuária',exact:true}));await visible(page.getByRole('heading',{name:'Plantel de corte · dados registrados'}));await layout(page);
     const horizon=page.getByLabel('Horizonte máximo (dias, até 365)',{exact:true});
     if(await horizon.count()){await horizon.fill('200');await page.getByLabel('Peso usado na simulação (kg)',{exact:true}).fill('350');await page.getByLabel('Preço da arroba hoje (R$)',{exact:true}).fill('345');
      const current=page.locator('details').filter({has:page.locator('summary').filter({hasText:'Manejo atual'})}).first();await current.getByLabel('GMD inicial (kg/dia)',{exact:true}).fill('1');await current.getByLabel('Custo evitável inicial (R$/cabeça/dia)',{exact:true}).fill('6');await visible(page.getByText('Melhor dia dentro do horizonte',{exact:true}));stage('horizonte da projeção');await visible(page.getByText('200 dias',{exact:true}));await layout(page);}
    });
    await check(size.name+' assistente: consulta direta e modos de voz',async()=>{
     stage('abrir assistente');await open(page,'/painel/assistente');await visible(page.getByRole('heading',{name:'Assistente da Fazenda',exact:true}));
     stage('hidratação da interface');await visible(page.locator('.assistant-layout[aria-busy="false"]'));
     const mode=page.getByRole('group',{name:'Modo de resposta'});await visible(mode);
     stage('selecionar modo texto');await mode.getByRole('button',{name:'Texto',exact:true}).click();
     await visible(mode.getByRole('button',{name:'Texto',exact:true,pressed:true}));
     assert.equal(await mode.getByRole('button',{name:'Texto',exact:true}).getAttribute('aria-pressed'),'true');
     const query=page.getByLabel('Pergunta sobre a fazenda',{exact:true});
     const direct=page.waitForResponse(r=>r.url().endsWith('/api/assistant/ask')&&r.request().method()==='POST');
     stage('enviar consulta direta de corte');await query.fill('Quantos animais de corte tenho?');await page.getByRole('button',{name:'Perguntar',exact:true}).click();
     const reply=await direct;const responseBody=await reply.json().catch(()=>({}));const reason=responseBody.error==='Origem inválida.'?'origem':responseBody.error==='Fazenda indisponível para esta conta.'?'conta':'outro';stage('resposta HTTP consulta direta: '+reply.status()+(reply.status()===403?' / '+reason:''));assert.equal(reply.status(),200);stage('marcador de rota direta');assert.match(reply.headers()['server-timing']||'',/^direct;dur=/);
     stage('resposta de corte exibida');await visible(page.getByText(/Você tem \d+ animais ativos cadastrados no gado de corte/));
     stage('comparação financeira da pergunta real do iPhone');
     const financeReply=page.waitForResponse(r=>r.url().endsWith('/api/assistant/ask')&&r.request().method()==='POST');
     await query.fill('Comparem meus gastos com o mês anterior.');await page.getByRole('button',{name:'Perguntar',exact:true}).click();
     const fr=await financeReply;assert.equal(fr.status(),200);assert.match(fr.headers()['server-timing']||'',/^direct;dur=/);
     const fa=await fr.json();assert.match(fa.answer,/Comparação das despesas registradas por competência/);assert.match(fa.answer,/Mês atual .*R\$/);assert.match(fa.answer,/Mês anterior .*R\$/);
     await visible(page.getByText(/Comparação das despesas registradas por competência/));
     const pcm=Buffer.alloc(44+16000*2*2);pcm.write('RIFF',0);pcm.writeUInt32LE(pcm.length-8,4);pcm.write('WAVEfmt ',8);pcm.writeUInt32LE(16,16);pcm.writeUInt16LE(1,20);pcm.writeUInt16LE(1,22);pcm.writeUInt32LE(16000,24);pcm.writeUInt32LE(32000,28);pcm.writeUInt16LE(2,32);pcm.writeUInt16LE(16,34);pcm.write('data',36);pcm.writeUInt32LE(pcm.length-44,40);
     await page.route('**/api/assistant/speech',route=>route.fulfill({status:200,contentType:'audio/wav',body:pcm}));
     stage('selecionar modo voz');await mode.getByRole('button',{name:'Voz',exact:true}).click();await visible(mode.getByRole('button',{name:'Voz',exact:true,pressed:true}));
     const speech=page.waitForRequest(r=>r.url().endsWith('/api/assistant/speech'));
     stage('consulta em voz e chamada de áudio');await query.fill('Quantos animais tenho?');await page.getByRole('button',{name:'Perguntar',exact:true}).click();await speech;
     stage('áudio decodificado no navegador');await visible(page.getByRole('button',{name:'Parar áudio',exact:true}).or(page.getByRole('button',{name:'Repetir áudio',exact:true})));stage('transcrição da resposta');await visible(page.getByText('Ver resposta escrita',{exact:true}));
     await page.getByText('Ver resposta escrita',{exact:true}).click();
     await visible(page.getByText(/Você tem \d+ animais ativos cadastrados\./));
     stage('selecionar texto e voz');await mode.getByRole('button',{name:'Texto + voz',exact:true}).click();await visible(mode.getByRole('button',{name:'Texto + voz',exact:true,pressed:true}));
     assert.equal(await mode.getByRole('button',{name:'Texto + voz',exact:true}).getAttribute('aria-pressed'),'true');
     stage('persistência do modo texto e voz');await page.unroute('**/api/assistant/speech');await page.reload({waitUntil:'domcontentloaded'});
     await visible(page.locator('.assistant-layout[aria-busy="false"]'));await visible(mode.getByRole('button',{name:'Texto + voz',exact:true,pressed:true}));
     stage('modo automático');await mode.getByRole('button',{name:'Automático',exact:true}).click();await visible(mode.getByRole('button',{name:'Automático',exact:true,pressed:true}));await layout(page);
    });
    await check(size.name+' módulos principais',async()=>{
     for(const path of ['/painel/financeiro','/painel/rebanho','/painel/estoque','/painel/consumo-suplementos','/painel/silos','/painel/leite']){
      await open(page,path);await visible(page.locator('.app-header'));await visible(page.locator('h1'));await layout(page);
     }
    });
    await check(size.name+' nutrição, fiscal e rotas desativadas com segurança',async()=>{
     for(const path of ['/painel/notas','/painel/notas/historico','/painel/nutricao','/painel/nutricao/diario','/painel/nutricao/comparar','/painel/desempenho-nutricional','/painel/suplementos','/painel/nutricao/receitas','/painel/nutricao/fabricacao','/painel/nutricao/fabricacao/custeio']){
      await open(page,path);await visible(page.locator('.app-header'));await visible(page.locator('h1'));await layout(page);
     }
     // The real production schema is intentionally unchanged. Gate tests must not activate prototypes.
     await open(page,'/painel/nutricao/receitas');await visible(page.getByText('Receitas permanentes ainda indisponíveis',{exact:true}));assert.equal(await page.getByRole('button',{name:'Salvar versão da receita'}).count(),0);
     await open(page,'/painel/nutricao/fabricacao');await visible(page.getByText('Fabricação ainda indisponível',{exact:true}));assert.equal(await page.getByRole('button',{name:'Confirmar fabricação e movimentar estoque'}).count(),0);
     await open(page,'/painel/nutricao/fabricacao/custeio');await visible(page.getByText('Custeio ainda indisponível.',{exact:true}));assert.equal(await page.getByRole('button',{name:'Confirmar custeio gerencial'}).count(),0);
    });
    await check(size.name+' adubação: calagem e NPK sem gravação',async()=>{
     await open(page,'/painel/adubacao');await visible(page.getByRole('heading',{name:'Calculadora agronômica',exact:true}));
     const calculator=page.locator('#calculadora-agronomica');const fill=async(label,value,scope=calculator)=>{stage('campo '+label);const field=scope.getByLabel(label,{exact:true});await visible(field);await field.fill(value);};
     await fill('Área (ha)','13');await fill('CTC a pH 7 (cmolc/dm³)','4');await fill('V atual (%)','20');await fill('V alvo (%)','50');await fill('PRNT (%)','80');
     stage('calagem: 1,5 t/ha e 19,5 t total');await visible(calculator.getByText('1,5 t/ha · 19,5 t na área',{exact:true}));await layout(page);
     await fill('PRNT (%)','0');assert.equal(await page.getByText('1,5 t/ha · 19,5 t na área',{exact:true}).count(),0);await fill('PRNT (%)','80');
     await fill('K atual (mg/dm³)','5');await fill('K alvo (mg/dm³)','10');await visible(page.getByText(/5 mg\/dm³ de diferença = 12,05 kg de K₂O\/ha equivalentes/));
     const individual=page.locator('#adubo-individual');await visible(individual);
     await fill('Meta do nutriente (kg/ha)','90',individual);stage('campo preço por saco, identificador estável');const priceField=individual.getByTestId('adubo-preco-saco');assert.equal(await priceField.count(),1);await visible(priceField);await priceField.fill('150');assert.equal(await priceField.inputValue(),'150');
     const metric=async(label,expected)=>{const stat=individual.locator('.stat').filter({has:page.getByText(label,{exact:true})});await visible(stat.getByText(expected,{exact:true}));};
     stage('ureia: 200 kg/ha, 2600 kg, 52 sacos, R$ 7800');await metric('Produto por hectare','200 kg');await metric('Produto na área','2.600 kg');await metric('Sacos a comprar','52');await metric('Primeira aplicação','1.560 kg');await metric('Segunda aplicação','1.040 kg');
     assert.match(await individual.locator('.stat').filter({has:page.getByText('Custo da compra',{exact:true})}).innerText(),/7\.800,00/);
     await priceField.fill('');assert.equal(await priceField.inputValue(),'');await metric('Custo da compra','Não informado');
     await individual.getByLabel('Produto',{exact:true}).selectOption('kcl');await fill('Meta do nutriente (kg/ha)','100',individual);await fill('Nutriente já fornecido (kg/ha)','40',individual);await metric('Produto por hectare','100 kg');await metric('Produto na área','1.300 kg');
     await fill('N alvo (kg/ha)','100');await fill('P₂O₅ alvo (kg/ha)','60');await fill('K₂O alvo (kg/ha)','100');await fill('NPK dose (kg/ha)','200');await fill('NPK N (%)','4');await fill('NPK P₂O₅ (%)','30');await fill('NPK K₂O (%)','10');await fill('Ureia N (%)','46');
     await visible(page.getByText('Ureia: 200 kg/ha · 2.600 kg total',{exact:true}));await visible(page.getByText('Fonte fosfatada sem N/K: 0 kg/ha · 0 kg total',{exact:true}));await visible(calculator.getByText(/Custo de consumo total: Incompleto/));await layout(page);
     stage('referência de pastagem e reinicialização de metas');await fill('Argila (%)','20');await calculator.getByLabel('Classe P (Mehlich-1)',{exact:true}).selectOption('baixa');await calculator.getByLabel('Classe K (Mehlich-1)',{exact:true}).selectOption('baixa');await calculator.getByRole('button',{name:'Usar doses de referência na simulação'}).click();assert.equal(await calculator.getByLabel('N alvo (kg/ha)',{exact:true}).inputValue(),'60');assert.equal(await calculator.getByLabel('P₂O₅ alvo (kg/ha)',{exact:true}).inputValue(),'30');assert.equal(await calculator.getByLabel('K₂O alvo (kg/ha)',{exact:true}).inputValue(),'100');await calculator.getByLabel('Fase',{exact:true}).selectOption('formacao');assert.equal(await calculator.getByLabel('N alvo (kg/ha)',{exact:true}).inputValue(),'');assert.equal(await calculator.getByLabel('P₂O₅ alvo (kg/ha)',{exact:true}).inputValue(),'');
    });
    await check(size.name+' leitura de laudo: prévia simulada, revisão e troca de amostra',async()=>{
     await open(page,'/painel/solo');const section=page.locator('#importar-laudo');await visible(section.getByRole('heading',{name:'Anexar análise de solo',exact:true}));
     const baseDraft={laboratorio:'LAB QA',cultura:'Mombaça',coleta:'2026-12-01',entrada_lab:'',emissao:'',avisos:[]};
     const results=(value)=>[{analyte:'k',unit:'mg/dm³',method:'Mehlich 1',status:'measured',value}];
     let calls=0;
     await page.route('**/api/ai/soil',async route=>{calls++;assert.equal(route.request().method(),'POST');await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({drafts:[{...baseDraft,amostra:'QA-A',inicio:0,fim:20,resultados:results(11.75)},{...baseDraft,amostra:'QA-B',inicio:20,fim:40,resultados:results(42)}]})})});
     try{
      assert.ok(await section.getByRole('button',{name:'Ler com IA',exact:true}).isDisabled());
      await section.locator('input[type="file"]').setInputFiles({name:'qa-ficticio.pdf',mimeType:'application/pdf',buffer:Buffer.from('%PDF-1.4\nQA fixture: mocked response only\n%%EOF')});
      await section.getByRole('button',{name:'Ler com IA',exact:true}).click();
      stage('primeira amostra');await visible(section.getByLabel('Amostra extraída',{exact:true}));assert.equal(await section.locator('[name="amostra"]').inputValue(),'QA-A');assert.equal(await section.locator('[name="k_value"]').inputValue(),'11.75');assert.equal(await section.locator('[name="k_unit"]').inputValue(),'mg/dm³');
      await section.locator('[name="k_value"]').fill('12.5');await section.getByLabel('Amostra extraída',{exact:true}).selectOption('1');
      stage('segunda amostra');assert.equal(await section.locator('[name="inicio"]').inputValue(),'20');assert.equal(await section.locator('[name="fim"]').inputValue(),'40');assert.equal(await section.locator('[name="k_value"]').inputValue(),'42');
      await section.getByLabel('Amostra extraída',{exact:true}).selectOption('0');assert.equal(await section.locator('[name="k_value"]').inputValue(),'12.5');assert.equal(await section.locator('[name="inicio"]').inputValue(),'0');
      assert.equal(await section.locator('[name="confirmacao"]').isChecked(),false);assert.equal(calls,1);await layout(page);
      // Deliberately never submit the server action or mutate the dedicated QA farm.
     }finally{await page.unroute('**/api/ai/soil');}
    });
    await check(size.name+' integridade do backup sem armazenar conteúdo',async()=>{
     const res=await context.request.get(base+'/api/backup/exportar',{maxRedirects:0});
     assert.equal(res.status(),200);assert.ok(res.headers()['cache-control'].includes('no-store'));
     const envelope=await res.json();assert.equal(createHash('sha256').update(envelope.payload).digest('hex'),envelope.sha256);
    });
    if(writes&&size.name==='desktop')await writeFixture({page,context,check,open,visible,layout});
    await check(size.name+' logout e proteção restaurada',async()=>{
     await page.getByTitle('Sair da conta').click();await loginPage(page);await protectedPage(page,'/painel/custo-animal');
    });
   }
   await check(size.name+' ausência de erros JavaScript não tratados',async()=>assert.equal(errors.length,0));
  }finally{await context.close();}
 }
 console.log('HOMOLOGACAO_BROWSER: PASS ('+passed+' verificações; '+(writes?'autenticado com gravacao QA':authenticated?'autenticado somente leitura':'sem sessão')+')');
}catch(e){
 // Never dump Playwright errors, URLs, credentials, HTML, storage state or private farm data.
 console.error('HOMOLOGACAO_BROWSER: FAIL em '+current+'; '+passed+' verificações aprovadas; etapa: '+detail+'; tipo: '+(e?.name==='TimeoutError'?'TimeoutError':e?.name==='AssertionError'?'AssertionError':'Erro')+'.');
 process.exitCode=1;
}finally{await browser.close();}
