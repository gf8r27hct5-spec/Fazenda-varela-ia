'use client';
import {useState} from 'react';
import Link from 'next/link';
import {summarize,forecast,type AnimalObservation,type Strategy,type ForecastInput} from '@/lib/herd-intelligence';
type Ref={daily:number|null;records:number;heads:number;start:string;end:string};
type Lot={id:string;name:string};
type StrategyDraft={name:string;gmd:string;cost:string;laterGmd:string;laterCost:string;setup:string};
const defaults:StrategyDraft[]=[['Manejo atual','',''],['Pasto + mineral','0.45',''],['Pasto + proteinado','0.7',''],['TIP','1',''],['Semiconfinamento','1.25',''],['Confinamento','1.5','']].map(([name,gmd,cost])=>({name,gmd,cost,laterGmd:'',laterCost:'',setup:'0'}));
const br=(x:number|null)=>x===null?'—':x.toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const fmt=(x:number|null,d=2)=>x===null?'—':x.toLocaleString('pt-BR',{maximumFractionDigits:d});
const n=(x:string)=>x.trim()===''?NaN:Number(x);
const positive=(x:number)=>Number.isFinite(x)&&x>0;
export function HerdIntelligence({animals,lots,today,reference}:{animals:AnimalObservation[];lots:Lot[];today:string;reference:Ref|null}){
 const allLots=[...lots.filter(l=>animals.some(a=>a.lotId===l.id)),...(animals.some(a=>!lots.some(l=>l.id===a.lotId))?[{id:'unassigned',name:'Sem lote identificado'}]:[])];
 const members=(id:string)=>animals.filter(a=>id==='unassigned'?!lots.some(l=>l.id===a.lotId):a.lotId===id);
 const [scope,setScope]=useState(allLots[0]?.id||''),[animalId,setAnimalId]=useState('');
 const selected=members(scope).filter(a=>!animalId||a.id===animalId),measured=summarize(selected);
 const autoWeight=measured.weighed===measured.heads&&measured.weight!==null?measured.weight.toFixed(2):'';
 const autoGmd=measured.paired===measured.heads&&measured.gmd!==null?measured.gmd.toFixed(3):'';
 const [weight,setWeight]=useState(''),[price,setPrice]=useState(''),[future,setFuture]=useState(''),[mode,setMode]=useState<'kg'|'arroba'>('arroba'),[yieldPct,setYield]=useState('51'),[fee,setFee]=useState('0'),[freight,setFreight]=useState('0'),[capital,setCapital]=useState('0'),[fixed,setFixed]=useState('0'),[past,setPast]=useState(''),[cap,setCap]=useState(''),[horizon,setHorizon]=useState('200'),[changeDay,setChangeDay]=useState('60');
 const [strategies,setStrategies]=useState(defaults),[chosen,setChosen]=useState(0),[confirmed,setConfirmed]=useState(false);
 const update=(i:number,k:keyof StrategyDraft,value:string)=>{setStrategies(a=>a.map((s,j)=>i===j?{...s,[k]:value}:s));setConfirmed(false)};
 const control=(label:string,value:string,change:(s:string)=>void,step='0.01')=><label>{label}<input type="number" inputMode="decimal" step={step} value={value} onChange={e=>{change(e.target.value);setConfirmed(false)}}/></label>;
 const weightUsed=weight===''?n(autoWeight):n(weight);
 const base:Omit<ForecastInput,'strategy'>={weight:weightUsed,heads:measured.heads,priceNow:n(price),priceLater:future===''?n(price):n(future),mode,yieldPct:n(yieldPct),saleFee:n(fee),freight:n(freight),capitalPct:n(capital),fixedDaily:n(fixed),pastCost:past.trim()===''?null:n(past),maxWeight:cap.trim()===''?2000:n(cap),horizon:n(horizon)};
 const draft=(s:StrategyDraft,i:number):Strategy=>{const gmd=s.gmd===''&&i===0?n(autoGmd):n(s.gmd),cost=n(s.cost);return {gmd,cost,laterGmd:s.laterGmd===''?gmd:n(s.laterGmd),laterCost:s.laterCost===''?cost:n(s.laterCost),changeDay:n(changeDay),setup:n(s.setup)}};
 const computed=strategies.map((s,i)=>({name:s.name,i,result:forecast({...base,strategy:draft(s,i)})}));
 const ranked=computed.filter(x=>x.result!==null).sort((a,b)=>b.result!.best.incremental-a.result!.best.incremental);
 const result=computed[chosen]?.result;
 const reset=(id:string,animal='')=>{setScope(id);setAnimalId(animal);setWeight('');setPast('');setCap('');setStrategies(defaults);setConfirmed(false)};
 return <div className="purchase-simulator sale-simulator">
 <section className="app-card"><h2>Plantel de corte · dados registrados</h2><p className="section-note">Pesos individuais com até 30 dias. GMD calculado para o mesmo animal entre as duas últimas pesagens distintas, com intervalo de 7 a 120 dias. GMD de lote é média dos animais pareados, não comparação entre grupos diferentes. Dados insuficientes ficam em branco.</p>
 <div className="stat-grid"><div className="stat"><span>Animais ativos de corte</span><strong>{animals.length}</strong></div><div className="stat"><span>GMD observado do plantel</span><strong>{fmt(summarize(animals).gmd,3)} kg/dia</strong><small>{summarize(animals).paired}/{animals.length} pareados</small></div><div className="stat"><span>Custo histórico médio por cabeça/dia</span><strong>{br(reference?.daily??null)}</strong><small>{reference?reference.records+' lançamentos · '+reference.start+' a '+reference.end:'Não consultado'}</small></div></div>
 <p className="section-note">A referência histórica considera despesas selecionadas para venda, divididas pelos animais ativos atuais e dias do período. Inclui possíveis custos fixos e compras de insumos; não equivale ao custo marginal ou ao consumo do lote. Não é adicionada automaticamente.</p>
 {allLots.map(l=>{const m=summarize(members(l.id));return <div className="app-card" key={l.id}><div className="data-row"><strong>{l.name}</strong><span>{m.heads} cabeças</span></div><div className="stat-grid"><div className="stat"><span>Peso recente médio</span><strong>{fmt(m.weight,1)} kg</strong><small>{m.weighed}/{m.heads} pesados</small></div><div className="stat"><span>GMD observado</span><strong>{fmt(m.gmd,3)} kg/dia</strong><small>{m.paired}/{m.heads} pareados</small></div></div><button type="button" onClick={()=>reset(l.id)}>Analisar este lote</button></div>})}</section>
 {!allLots.length?<p role="status">Cadastre animais ativos de corte para iniciar.</p>:<>
 <section className="app-card"><h2>1. Seleção e dados reais</h2><div className="entry-form form-grid"><label>Lote<select value={scope} onChange={e=>reset(e.target.value)}>{allLots.map(l=><option key={l.id} value={l.id}>{l.name}</option>)}</select></label><label>Animal<select value={animalId} onChange={e=>reset(scope,e.target.value)}><option value="">Todos do lote</option>{members(scope).map(a=><option key={a.id} value={a.id}>{a.label}</option>)}</select></label></div>
 <div className="stat-grid"><div className="stat"><span>Peso observado</span><strong>{fmt(measured.weight,1)} kg</strong><small>{measured.weighed}/{measured.heads} · {measured.oldest||'sem data'} a {measured.newest||'sem data'}</small></div><div className="stat"><span>GMD observado</span><strong>{fmt(measured.gmd,3)} kg/dia</strong><small>{measured.paired}/{measured.heads} pareados</small></div><div className="stat"><span>Compra média cadastrada</span><strong>{br(measured.purchase)}</strong><small>{measured.purchaseKnown}/{measured.heads} valores conhecidos</small></div></div>
 {measured.weighed!==measured.heads||measured.paired!==measured.heads?<p className="app-notice" role="status">Cobertura incompleta. Informe as premissas manualmente ou realize novas pesagens. Não extrapolamos automaticamente dados parciais.</p>:null}
 <details><summary>Ver pesagens e GMD de cada animal</summary>{selected.map(a=><div className="data-row" key={a.id}><Link href={'/animais/'+a.id}>{a.label}</Link><span>{fmt(a.weight,1)} kg · {a.weightDate||'sem data'}{!a.recent?' (sem peso recente)':''} · GMD {fmt(a.gmd,3)}</span></div>)}</details>
 </section>
 <section className="app-card"><h2>2. Premissas editáveis</h2><div className="entry-form form-grid">
 {control('Peso usado na simulação (kg)',weight||autoWeight,setWeight)}
 {autoWeight&&<button type="button" onClick={()=>{setWeight('');setConfirmed(false)}}>Restaurar peso medido</button>}
 <label>Forma de venda<select value={mode} onChange={e=>{setMode(e.target.value as 'kg'|'arroba');setPrice('');setFuture('');setConfirmed(false)}}><option value="arroba">Arroba de carcaça (15 kg)</option><option value="kg">Kg vivo</option></select></label>
 {control(mode==='arroba'?'Preço da arroba hoje (R$)':'Preço do kg vivo hoje (R$)',price,setPrice)}
 {control('Preço futuro (vazio = preço atual)',future,setFuture)}
 {mode==='arroba'&&control('Rendimento de carcaça (%)',yieldPct,setYield)}
 {control('Desconto de comercialização (%)',fee,setFee)}{control('Frete e despesas de venda por cabeça (R$)',freight,setFreight)}
 {control('Custo anual de oportunidade do capital (%)',capital,setCapital)}
 {control('Custo fixo não evitável por cabeça/dia (R$)',fixed,setFixed)}
 {control('Custo total já acumulado por cabeça (R$, opcional)',past,setPast)}
 {control('Peso máximo para esta simulação (kg, opcional)',cap,setCap)}
 {control('Horizonte máximo (dias, até 365)',horizon,setHorizon,'1')}
 {control('Alterar desempenho após quantos dias?',changeDay,setChangeDay,'1')}
 </div><p className="section-note">Informe o custo acumulado já conciliado (aquisição + operação) para projetar margem total. Sem ele mostramos apenas a diferença entre vender hoje e depois. Custo fixo que continua mesmo após a venda não entra na decisão incremental; entra na margem total projetada. Capital calculado por juros simples sobre a venda líquida de hoje. Data de referência dos registros: {today}. Preços são informados por você.</p></section>
 <section className="app-card"><h2>3. Estratégias de manejo editáveis</h2><p className="section-note">GMD das alternativas são exemplos, não medições da fazenda. O manejo atual sugere o GMD medido quando todos os animais estão pareados. Informe o custo evitável diário completo de cada alternativa, incluindo alimentação, pasto, sanidade e demais gastos que cessariam se vendesse hoje. Deixe em branco o que ainda não conhece. Campos da segunda fase em branco mantêm o valor inicial.</p>
 {strategies.map((s,i)=><details key={s.name} className="app-card" open={i===0?true:undefined}><summary><strong>{s.name}</strong> · {fmt(Number.isFinite(draft(s,i).gmd)?draft(s,i).gmd:null,3)} kg/dia</summary><div className="entry-form form-grid">
 {control('GMD inicial (kg/dia)',i===0?s.gmd||autoGmd:s.gmd,v=>update(i,'gmd',v),'0.001')}
 {i===0&&autoGmd&&<button type="button" onClick={()=>update(i,'gmd','')}>Usar GMD observado ({autoGmd})</button>}
 {control('Custo evitável inicial (R$/cabeça/dia)',s.cost,v=>update(i,'cost',v))}
 {reference?.daily!==null&&reference?.daily!==undefined&&<button type="button" onClick={()=>update(i,'cost',reference.daily!.toFixed(2))}>Copiar referência histórica {br(reference.daily)} (revisar)</button>}
 {control('GMD após mudança (kg/dia)',s.laterGmd,v=>update(i,'laterGmd',v),'0.001')}
 {control('Custo evitável após mudança (R$/cabeça/dia)',s.laterCost,v=>update(i,'laterCost',v))}
 {control('Custo inicial extra por cabeça (R$)',s.setup,v=>update(i,'setup',v))}
 </div></details>)}
 <label className="purchase-review"><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/> Revisei os custos, peso, preços, GMD e capacidade de manejo; as projeções são cenários, não garantias.</label></section>
 <section className="app-card"><h2>4. Comparação econômica</h2>{!ranked.length?<p role="status">Preencha preço, peso e custo de pelo menos uma estratégia para calcular.</p>:<>{!confirmed&&<p className="app-notice">Estimativas preliminares. Confirme as premissas antes de decidir.</p>}{ranked.map(x=><div key={x.i} className="app-card"><div className="data-row"><strong>{x.name}</strong><span>{br(x.result!.best.incremental)}/cabeça</span></div><p>{x.result!.best.day===0?'Venda hoje é a melhor opção modelada.':'Melhor dia simulado: '+x.result!.best.day}</p><p>Resultado adicional do lote: {br(x.result!.best.incremental*measured.heads)}</p><button type="button" onClick={()=>setChosen(x.i)}>Ver projeção de {x.name}</button></div>)}</>}</section>
 <section className="app-card"><h2>5. Janela econômica de venda</h2><div className="entry-form"><label>Estratégia analisada<select value={chosen} onChange={e=>setChosen(Number(e.target.value))}>{strategies.map((s,i)=><option key={s.name} value={i}>{s.name}</option>)}</select></label></div>{result?<><div className="stat-grid"><div className="stat"><span>Melhor dia dentro do horizonte</span><strong>{result.best.day===0?'Hoje':result.best.day+' dias'}</strong><small>{br(result.best.incremental)} adicionais/cabeça</small></div><div className="stat"><span>Começa a reduzir resultado</span><strong>{result.after?result.after.day+' dias':'Não observado'}</strong></div><div className="stat"><span>Fica pior que vender hoje</span><strong>{result.loss?result.loss.day+' dias':'Não observado após o pico'}</strong></div><div className="stat"><span>Prejuízo total após o pico</span><strong>{past.trim()===''?'Custo acumulado ausente':result.totalLoss?result.totalLoss.day+' dias':'Não observado'}</strong></div><div className="stat"><span>GMD mínimo inicial (kg/dia)</span><strong>{fmt(result.minGmd,3)}</strong></div><div className="stat"><span>Custo evitável máximo inicial / dia</span><strong>{br(result.maxDailyCost)}</strong></div></div>
 {result.limited&&<p role="status">Horizonte interrompido pelo limite de peso informado ou peso fisicamente inválido.</p>}
 <p className="section-note">Melhor dia calculado comparando todos os dias válidos até o horizonte. Se o resultado continua crescendo, o último dia é apenas o melhor dentro do limite, não uma data ideal definitiva. Indicadores diários excluem custo inicial extra e salto de preço entre hoje e futuro. Valores por cabeça.</p>
 {result.checkpoints.map(r=><div className="app-card" key={r.day}><strong>{r.day===0?'Venda hoje':r.day+' dias'} · {fmt(r.weight,1)} kg</strong><div className="data-row"><span>Venda líquida</span><b>{br(r.net)}</b></div><div className="data-row"><span>Custo futuro evitável + capital</span><b>{br(r.avoidable+r.opportunity)}</b></div><div className="data-row"><span>Diferença vs. vender hoje</span><b className={r.incremental<0?'negative':''}>{br(r.incremental)}</b></div><div className="data-row"><span>Margem do ciclo por cabeça</span><b>{br(r.cycleMargin)}</b></div></div>)}</>:<p>Complete as premissas da estratégia selecionada.</p>}</section>
 </>}</div>
}
