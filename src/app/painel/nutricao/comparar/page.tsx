import {validConsumptionTable} from '@/lib/valid-consumptions';
import Link from 'next/link';
import {AppShell,Heading,Card,Stat} from '@/components/app-shell';
import {farmContext,money,number,date} from '@/lib/farm';
import {closedLotEconomics} from '@/lib/lot-closed-economics';
import {LotClosedEconomics} from '@/components/lot-closed-economics';
import {feedingEconomics,planCovers} from '@/lib/feeding-economics';
export const dynamic='force-dynamic';
type Row=Record<string,unknown>;
const str=(v:unknown)=>String(v??'');
const uuid=(v:string)=>/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const fmt=(v:number|null,d=3)=>v===null?'—':number(v,d)+' kg';
export default async function Compare({searchParams}:{searchParams:Promise<{a?:string;b?:string;inicio?:string;fim?:string;preco?:string;coorte?:string}>}){
 const {db,farm,user}=await farmContext(),q=await searchParams;
 const shell=(child:React.ReactNode)=><AppShell farm={farm} active="Mais"><Link className="back-link" href="/painel/nutricao/diario">← Alimentação diária</Link><Heading eyebrow="Nutrição · Fazenda Varela IA" title="Comparar desempenho econômico"/>{child}</AppShell>;
 if(farm.proprietario_id!==user.id)return shell(<Card><p>Acesso restrito ao proprietário.</p></Card>);
 const today=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Belem',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 async function load(table:string,columns:string,lotIds?:string[],start?:string,end?:string){
  const out:Row[]=[];
  for(let offset=0;offset<20000;offset+=500){
   let query=db.from(table).select(columns).eq('fazenda_id',farm.id);
   if(lotIds)query=query.in('lote_id',lotIds);
   if(start&&end&&table==='pesagens')query=query.in('data_pesagem',[start,end]).not('animal_id','is',null);
   if(start&&end&&table===validConsumptionTable())query=query.gte('data_consumo',start).lt('data_consumo',end);
   const r=await query.order('id').range(offset,offset+499);
   if(r.error)throw Error('Consulta indisponível');
   out.push(...((r.data||[]) as unknown as Row[]));
   if((r.data||[]).length<500)return out;
  }
  throw Error('Limite de consulta excedido');
 }
 let plans:Row[],lots:Row[];
 try{[plans,lots]=await Promise.all([load('planos_suplementacao','id,fazenda_id,lote_id,inicio,dias,produto_snapshot'),load('lotes','id,fazenda_id,nome,sistema')]);}catch{return shell(<Card><p role="alert">Não foi possível consultar todos os planos e lotes.</p></Card>)}
 // Comparação de ganho de peso é destinada exclusivamente ao corte.
 const options=plans.filter(p=>lots.some(l=>l.id===p.lote_id&&l.sistema==='corte')).sort((a,b)=>str(b.inicio).localeCompare(str(a.inicio))||str(a.id).localeCompare(str(b.id)));
 const label=(p:Row)=>str(lots.find(l=>l.id===p.lote_id)?.nome||'Lote')+' · '+str((p.produto_snapshot as Row|undefined)?.nome||'Suplemento')+' · '+date(str(p.inicio));
 const a=options.find(p=>p.id===q.a),b=options.find(p=>p.id===q.b),start=q.inicio||'',end=q.fim||'',priceText=q.preco||'',price=priceText.trim()?Number(priceText):null;
 let r:ReturnType<typeof feedingEconomics>=null,problem='';
 let realized:[ReturnType<typeof closedLotEconomics>,ReturnType<typeof closedLotEconomics>]|null=null;
 if(q.a||q.b||start||end){
  if(!a||!b||!uuid(str(a.id))||!uuid(str(b.id))||a.lote_id===b.lote_id||!planCovers(a,start,end)||!planCovers(b,start,end)||end>today||price!==null&&(!/^\d{1,6}(?:\.\d{1,4})?$/.test(priceText)||!Number.isFinite(price)||price<=0||price>100000))problem='Selecione dois lotes de corte distintos, planos vigentes no mesmo intervalo e preço válido (opcional).';
  else try{
   const ids=[str(a.lote_id),str(b.lote_id)];
   const [w,c]=await Promise.all([load('pesagens','id,fazenda_id,lote_id,animal_id,data_pesagem,peso_kg',ids,start,end),load(validConsumptionTable(),'id,fazenda_id,lote_id,plano_id,estoque_id,data_consumo,quantidade_kg,cabecas,custo_total',ids,start,end)]);
   r=feedingEconomics(farm.id,start,end,[a,b],w,c,q.coorte==='sim',price);
   if(!r)problem='Dados incompatíveis com a comparação.';
   try{
    const [exits,closings,animals]=await Promise.all([load('saidas_corte','id,fazenda_id,lote_id,animal_id,tipo,data_saida,valor_venda,frete,outras_despesas,peso_final',ids),load('fechamentos_recria','*'),load('animais','id,fazenda_id,sistema,status,data_entrada,peso_entrada,valor_compra')]);
    realized=[closedLotEconomics(farm.id,ids[0],start,end,exits,closings,animals),closedLotEconomics(farm.id,ids[1],start,end,exits,closings,animals)];
   }catch{realized=null}

  }catch{problem='Não foi possível conferir todos os registros. Nenhum indicador parcial foi calculado.'}
 }
 const select=(name:string,chosen:string|undefined)=><select name={name} defaultValue={chosen||''} required><option value="">Selecione o plano</option>{options.map(p=><option key={str(p.id)} value={str(p.id)}>{label(p)}</option>)}</select>;
 return shell(<><Card title="Selecionar estratégias"><form method="get" action="/painel/nutricao/comparar" className="entry-form"><label>Plano do lote A{select('a',q.a)}</label><label>Plano do lote B{select('b',q.b)}</label><label>Pesagem inicial<input type="date" name="inicio" max={today} defaultValue={start} required/></label><label>Pesagem final<input type="date" name="fim" max={today} defaultValue={end} required/></label><label>Valor de referência do kg vivo ganho (R$, opcional)<input name="preco" type="number" min="0.0001" max="100000" step="0.0001" defaultValue={priceText}/></label><label><input type="checkbox" name="coorte" value="sim" defaultChecked={q.coorte==='sim'}/> Confirmei que as coortes pesadas são completas e permaneceram nos respectivos lotes, sem entradas ou saídas, que as pesagens antecederam o trato e todos os suplementos fornecidos no intervalo estão registrados.</label><button type="submit">Comparar estratégias</button></form><p className="section-note">Não é ensaio causal. Compare lotes semelhantes, com manejo, genética, peso inicial e condições de pasto comparáveis. Considera retiradas de todos os suplementos registrados por lote entre início (inclusive) e fim (exclusive). O plano selecionado precisa ter registro todos os dias. Confirmação da coorte é responsabilidade do usuário.</p></Card>{problem&&<p role="alert">{problem}</p>}{r&&<>{[r.a,r.b].map((v,i)=><Card key={v.id} title={'Lote '+(i===0?'A':'B')+' — '+label(i===0?a!:b!)}><div className="stat-grid"><Stat label="Animais pareados" value={v.measured.pairedHeads}/><Stat label="GMD medido" value={fmt(v.measured.gmd)+'/dia'}/><Stat label="Ganho total pareado" value={fmt(v.measured.gain,2)}/><Stat label="Dias registrados no plano" value={v.measured.registeredDays+' / '+v.measured.days}/><Stat label="Custo deste plano registrado" value={money(v.measured.cost)}/><Stat label="Custo de suplementos registrados no lote" value={money(v.allCost)}/><Stat label="Custo suplementos/cabeça/dia" value={money(v.perHeadDay)}/><Stat label="Custo suplementos/kg ganho" value={money(v.perKgGain)}/><Stat label="Valor estimado de ganho menos suplementos/cabeça/dia" value={money(v.contributionPerHeadDay)}/></div>{!v.eligible&&<p role="status">Indicadores econômicos indisponíveis: confira coorte, pesagens, registros diários, custos e quantidade de cabeças.</p>}</Card>)}
 <Card title="Diferença B menos A">{r.overlappingAnimals>0&&<p role="alert">Há animais pesados nos dois lotes. Comparação econômica bloqueada.</p>}{!r.comparable?<p>Comparação indisponível enquanto os dois lotes não atenderem aos critérios de qualidade.</p>:<><div className="stat-grid"><Stat label="Diferença de GMD" value={fmt(r.deltaGmd)+'/dia'}/><Stat label="Diferença de custo/cabeça/dia" value={money(r.deltaCost)}/><Stat label="Diferença econômica parcial/cabeça/dia" value={money(r.difference)}/><Stat label="Preço de equilíbrio do kg ganho (B vs A)" value={money(r.breakEvenPrice)}/></div><p className="section-note">Preço de equilíbrio mostrado apenas se B tiver maior GMD e maior custo. Diferença econômica parcial = valor hipotético do ganho menos custo registrado dos suplementos. Não é lucro líquido, receita realizada ou recomendação automática de dieta; exclui volumoso, pasto, sanidade, compra do animal, custos indiretos e demais despesas.</p></>}</Card><h2>Rentabilidade das saídas no período</h2>{realized?<><LotClosedEconomics name={label(a!)} result={realized[0]} start={start} end={end}/><LotClosedEconomics name={label(b!)} result={realized[1]} start={start} end={end}/></>:<Card><p role="alert">Não foi possível consultar todos os fechamentos. Os indicadores nutricionais acima continuam independentes.</p></Card>}</>}</>);
}
