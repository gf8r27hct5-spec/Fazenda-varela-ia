/* eslint-disable @next/next/no-html-link-for-pages -- integrated local-first route serves a standalone document; use full navigation, not RSC. */
import {validConsumptionTable} from '@/lib/valid-consumptions';
import Link from 'next/link';
import {AppShell,Heading,Card,Stat} from '@/components/app-shell';
import {farmContext,money,number,date} from '@/lib/farm';
import {feedingDashboard} from '@/lib/feeding-dashboard';
export const dynamic='force-dynamic';
const kg=(v:number|null)=>v===null?'—':number(v,3)+' kg';
export default async function DailyFeeding(){
 const {db,farm,user}=await farmContext();
 const shell=(child:React.ReactNode)=><AppShell farm={farm} active="Mais"><Link className="back-link" href="/painel/nutricao">← Nutrição</Link><Heading eyebrow="Nutrição · Fazenda Varela IA" title="Painel diário de alimentação"/>{child}</AppShell>;
 if(farm.proprietario_id!==user.id)return shell(<Card><p>Acesso restrito ao proprietário.</p></Card>);
 const today=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Belem',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 const month=today.slice(0,7)+'-01';
 async function load(table:string,columns:string){
  const rows:Record<string,unknown>[]=[];
  for(let offset=0;offset<20000;offset+=500){
   let q=db.from(table).select(columns).eq('fazenda_id',farm.id);
   if(table==='planos_suplementacao')q=q.lte('inicio',today);
   if(table===validConsumptionTable())q=q.gte('data_consumo',month).lte('data_consumo',today);
   const result=await q.order('id').range(offset,offset+499);
   if(result.error)throw Error('Consulta indisponível');
   rows.push(...((result.data||[]) as unknown as Record<string,unknown>[]));
   if((result.data||[]).length<500)return rows;
  }
  throw Error('Limite de consulta excedido');
 }
 let data:ReturnType<typeof feedingDashboard>;
 try{
  const [lots,plans,actual,stock]=await Promise.all([load('lotes','id,fazenda_id,nome,sistema,ativo'),load('planos_suplementacao','id,fazenda_id,lote_id,suplemento_id,inicio,dias,cabecas,peso_referencia,produto_snapshot'),load(validConsumptionTable(),'id,fazenda_id,plano_id,lote_id,estoque_id,data_consumo,quantidade_kg,cabecas,custo_total'),load('estoque','id,fazenda_id,nome,unidade,quantidade_atual,custo_medio,ativo')]);
  data=feedingDashboard(farm.id,today,lots,plans,actual,stock);
 }catch{data=null}
 if(!data)return shell(<Card><p role="alert">Não foi possível conferir os dados completos. Nenhum total parcial foi apresentado.</p></Card>);
 return shell(<><div className="module-quick-actions"><a className="module-action" href="/painel/consumo-suplementos">Registrar retirada de ração</a><Link className="module-action" href="/painel/suplementos">Revisar planos</Link><Link className="module-action" href="/painel/nutricao/comparar">Comparar desempenho econômico</Link></div>
 <Card title={'Resumo de '+date(today)}><div className="stat-grid"><Stat label="Retirada registrada hoje" value={kg(data.today.kg)}/><Stat label="Custo registrado hoje" value={money(data.today.cost)}/><Stat label="Retirada no mês até hoje" value={kg(data.month.kg)}/><Stat label="Custo registrado no mês" value={money(data.month.cost)}/><Stat label="Planos/grupos sem registro hoje" value={data.missingRecords}/></div><p className="section-note">Somente retiradas registradas de suplementos e rações; não mede ingestão, pasto, silagem ou custo integral da dieta. Ausência de registro não significa ausência de trato. Custo desconhecido se houver lançamento sem custo; valores históricos não usam o preço atual.</p>{data.month.missingCost>0&&<p role="alert">{data.month.missingCost} registro(s) do mês sem custo informado.</p>}</Card>
 <Card title="Acompanhamento dos lotes">{data.byLot.map(l=><details className="app-card" key={l.id} open={l.active}><summary><strong>{l.name}</strong> · {l.system==='leite'?'Leite':l.system==='corte'?'Corte':'Sem sistema'}{!l.active?' · Inativo':''}</summary><div className="stat-grid"><Stat label="Retirada registrada hoje" value={kg(l.today.kg)}/><Stat label="Custo hoje" value={money(l.today.cost)}/><Stat label="Retirada no mês" value={kg(l.month.kg)}/><Stat label="Custo no mês" value={money(l.month.cost)}/></div>{l.comparisons.map(c=><section className="app-card" key={c.planIds.join(':')}><h3>{c.name}</h3>{c.overlap?<p role="alert">Planos simultâneos para o mesmo lote e insumo. Meta não somada; revise os planos.</p>:<p>Planejado: {kg(c.planned)}/dia · {kg(c.plannedPerHead)}/cabeça · {c.plannedHeads??'—'} cabeças previstas</p>}<p>Retirada: {c.actual===null?'Sem registro correspondente':kg(c.actual)+' · '+c.heads+' cabeças informadas · '+kg(c.actualPerHead)+'/cabeça'}</p>{c.delta!==null&&<p>Diferença de quantidade: {c.delta>0?'+':''}{kg(c.delta)} · custo {money(c.cost)}</p>}{!c.stock&&<p className="section-note">Plano sem estoque vinculado.</p>}</section>)}{l.unplanned.map((c,i)=><p key={i}>{c.name}: {kg(c.kg)} retirados, {c.heads} cabeças, {money(c.cost)} — sem correspondência com plano ativo exibido.</p>)}{!l.comparisons.length&&!l.unplanned.length&&<p className="section-note">Sem plano ativo ou retirada registrada hoje.</p>}</details>)}{!data.byLot.length&&<p>Nenhum lote disponível.</p>}</Card>
 <Card title="Previsão de duração dos estoques"><p className="section-note">Demanda dos planos ativos de hoje, agregada por insumo em todos os lotes. Cenário de ritmo constante a partir do saldo atual, sem entradas futuras nem mudança de planos. Necessidade para 7 dias e custo para 30 dias são estimativas, não compromissos. O saldo pode ser compartilhado com outras atividades.</p>{data.inventory.map(e=><section className="app-card" key={e.id}><h3>{e.name}</h3><p>{e.lots} lote(s) · saldo {kg(e.balance)} · previsão {kg(e.rate)}/dia</p>{e.uncertain?<p role="alert">Demanda incerta: revise planos sobrepostos ou inválidos.</p>:<div className="stat-grid"><Stat label="Duração estimada (dias)" value={number(e.days,1)}/><Stat label="Falta para 7 dias" value={kg(e.shortage7)}/><Stat label="Custo estimado em 30 dias" value={money(e.projection30)}/></div>}{e.shortage7!==null&&e.shortage7>0&&<p role="status">Atenção: saldo menor que a demanda de sete dias.</p>}</section>)}{!data.inventory.length&&<p>Nenhum insumo com plano vinculado.</p>}{data.unlinkedPlans>0&&<p role="status">{data.unlinkedPlans} grupo(s) sem vínculo de estoque, fora da previsão.</p>}{data.warnings.length>0&&<p role="alert">{data.warnings.length} plano(s) com período inválido; revise o cadastro.</p>}</Card></>);
}
