import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';

// Exact isolated farm identity, verified by the administrator before enabling this suite.
// The hash is not a credential, and does not grant access. No production farm UUID is embedded.
const QA_FARM_HASH='ccfba67114c5f2baeec9ad6d1e8ea1f686f215e70367e49e8a2ea869bb23df74';
const BASE='http://127.0.0.1:3000';
const digest=value=>createHash('sha256').update(value).digest('hex');
const today=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/Belem',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
async function snapshot(context){
 const res=await context.request.get(BASE+'/api/backup/exportar',{maxRedirects:0});
 assert.equal(res.status(),200);
 assert.ok(res.headers()['cache-control']?.includes('no-store'));
 const envelope=await res.json();
 assert.equal(digest(envelope.payload),envelope.sha256);
 const data=JSON.parse(envelope.payload);
 assert.equal(data.formato,'fazenda-varela-dados-v1');
 assert.equal(data.fazenda.nome,'Fazenda teste');
 assert.equal(digest(data.fazenda.id),QA_FARM_HASH,'Unexpected farm: stop before any writes');
 assert.ok(data.dados&&Object.keys(data.dados).length>=32);
 for(const [key,rows] of Object.entries(data.dados)){
  assert.ok(Array.isArray(rows));assert.equal(rows.length,data.contagens[key]);
  assert.ok(rows.every(row=>row.fazenda_id===data.fazenda.id));
 }
 return data.dados;
}
function one(rows,predicate){const found=rows.filter(predicate);assert.equal(found.length,1);return found[0];}
function unchanged(before,after){
 for(const [table,rows] of Object.entries(before)){
  const now=new Set(after[table].map(row=>JSON.stringify(row)));
  for(const row of rows)assert.ok(now.has(JSON.stringify(row)),'Pre-existing record changed: '+table);
 }
}
export async function writeFixture({page,context,check,open,visible,layout}){
 const tag='QA-AUTO-'+randomUUID().slice(0,12),day=today();
 const previous=new Date(Date.parse(day+'T00:00:00Z')-86400000).toISOString().slice(0,10);
 let initial,lot,animal,cow,stock;
 const fill=(name,value)=>page.locator('form.entry-form [name="'+name+'"]').fill(String(value));
 const select=(name,value)=>page.locator('form.entry-form [name="'+name+'"]').selectOption(value);
 async function form(path){await open(page,path);await visible(page.locator('form.entry-form'));await layout(page);}
 async function submit(button,area,status='salvo'){
  await page.getByRole('button',{name:button,exact:false}).click();
  await page.waitForURL(url=>url.pathname==='/painel/'+area&&url.searchParams.has(status),{timeout:30000});
 }
 // The approval of this exact workflow is required. Run only once (desktop), after read tests.
 // Synthetic records are deliberately retained in the dedicated QA farm for audit; do not delete data.
 await check('gravacao: identidade exata e isolamento antes de escrever',async()=>{
  initial=await snapshot(context);
  await open(page,'/painel');await visible(page.locator('.fv-summary strong'));
  const name=await page.locator('.fv-summary strong').innerText();
  assert.equal(name.trim(),'Fazenda teste');
 });
 await check('gravacao: criar lote',async()=>{
  await form('/painel/novo/lote');await fill('nome',tag+' LOTE');await fill('categoria','Recria QA');await fill('peso_meta',390);await submit('Criar lote','rebanho');
  lot=one((await snapshot(context)).lotes,r=>r.nome===tag+' LOTE');assert.equal(Number(lot.peso_meta),390);
 });
 async function animalForm(kind,identification){
  await form('/painel/novo/'+kind);await fill('identificacao',identification);await fill('observacoes',tag+' FICTICIO');
  if(kind==='corte'){await select('lote_id',lot.id);await select('categoria','Novilha');await select('sexo','femea');await fill('peso_entrada',300);await fill('data_entrada',previous);await fill('valor_compra',3000);}
 }
 await check('gravacao: cadastrar animal de corte',async()=>{
  await animalForm('corte',tag+' CORTE');await submit('Salvar animal de corte','rebanho');
  animal=one((await snapshot(context)).animais,r=>r.identificacao===tag+' CORTE');assert.equal(animal.lote_id,lot.id);assert.equal(Number(animal.peso_entrada),300);assert.equal(Number(animal.valor_compra),3000);
 });
 await check('gravacao: rejeitar identificacao duplicada',async()=>{
  const before=await snapshot(context);await animalForm('corte',tag+' CORTE');await submit('Salvar animal de corte','rebanho','erro');
  const after=await snapshot(context);assert.deepEqual(after,before);
 });
 await check('gravacao: pesagem vinculada ao animal e lote',async()=>{
  await form('/painel/novo/pesagem');await select('target','a:'+animal.id);await fill('data_pesagem',day);await fill('peso_kg',301);await fill('observacoes',tag+' PESAGEM');await submit('Salvar pesagem','pesagens');
  const w=one((await snapshot(context)).pesagens,r=>r.animal_id===animal.id&&r.observacoes===tag+' PESAGEM');assert.equal(w.lote_id,lot.id);assert.equal(Number(w.peso_kg),301);
 });
 await check('gravacao: cadastrar estoque com custo inicial',async()=>{
  await form('/painel/novo/estoque');await fill('nome',tag+' ESTOQUE');await select('categoria','Suplementação');await fill('quantidade_atual',100);await fill('custo_medio',2);await fill('estoque_minimo',10);await submit('Cadastrar item','estoque');
  stock=one((await snapshot(context)).estoque,r=>r.nome===tag+' ESTOQUE');assert.equal(stock.unidade,'kg');assert.equal(Number(stock.quantidade_atual),100);assert.equal(Number(stock.custo_medio),2);
 });
 await check('gravacao: cadastrar vaca leiteira',async()=>{
  await animalForm('leite',tag+' LEITE');await submit('Salvar vaca leiteira','leite');
  cow=one((await snapshot(context)).animais,r=>r.identificacao===tag+' LEITE');assert.equal(cow.sistema,'leite');assert.equal(cow.lote_id,null);
 });
 await check('gravacao: registrar producao individual de leite',async()=>{
  await form('/painel/novo/producao');await select('animal_id',cow.id);await fill('data_producao',day);await fill('litros',15);await fill('preco_litro',2.5);await submit('Salvar produção','leite');
  const m=one((await snapshot(context)).producao_leite,r=>r.animal_id===cow.id&&r.data_producao===day);assert.equal(Number(m.litros),15);assert.equal(Number(m.preco_litro),2.5);
 });
 async function expense(amount,description){
  await open(page,'/painel/registrar');await page.locator('#registro-manual summary').click();await visible(page.locator('#registro-manual form'));
  await select('tipo','despesa');await fill('descricao',description);await fill('categoria','Sanidade');await fill('data_competencia',day);await select('lote_id',lot.id);await select('destino_custo_venda','venda');await select('status','pendente');
  if(amount<0)await page.locator('form.entry-form [name="valor"]').evaluate(el=>el.removeAttribute('min'));
  await fill('valor',amount);
 }
 await check('gravacao: lancamento financeiro pendente classificado',async()=>{
  await expense(25,tag+' DESPESA');await submit('Salvar lançamento manual','registrar');
  const t=one((await snapshot(context)).transacoes,r=>r.descricao===tag+' DESPESA');assert.equal(Number(t.valor),25);assert.equal(t.status,'pendente');assert.equal(t.destino_custo_venda,'venda');assert.equal(t.lote_id,lot.id);assert.equal(t.data_pagamento,null);
 });
 await check('gravacao: rejeitar valor negativo no servidor',async()=>{
  const before=await snapshot(context);await expense(-1,tag+' INVALIDO');await submit('Salvar lançamento manual','registrar','erro');
  const after=await snapshot(context);assert.deepEqual(after,before);
 });
 await check('gravacao: preservar registros anteriores e validar exportacao final',async()=>{
  const after=await snapshot(context);unchanged(initial,after);
  assert.equal(after.lotes.length,initial.lotes.length+1);assert.equal(after.animais.length,initial.animais.length+2);
  assert.equal(after.estoque.length,initial.estoque.length+1);assert.equal(after.producao_leite.length,initial.producao_leite.length+1);
  assert.equal(after.transacoes.length,initial.transacoes.length+1);
  assert.equal(after.pesagens.length,initial.pesagens.length+1);
 });
}
