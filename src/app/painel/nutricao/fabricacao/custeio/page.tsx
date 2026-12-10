import Link from 'next/link';
import {randomUUID} from 'node:crypto';
import {AppShell,Heading,Card,Stat,Empty} from '@/components/app-shell';
import {farmContext,money,number,date} from '@/lib/farm';
import {recipeUuid} from '@/lib/feed-recipe';
import {expenseOptions,overheadEstimate,overheadCategories,type OverheadItem} from '@/lib/feed-overhead';
import {FeedOverheadForm} from '@/components/feed-overhead-form';
export const dynamic='force-dynamic';
export default async function Overhead({searchParams}:{searchParams:Promise<{fabricacao?:string}>}){
 const {db,farm,user}=await farmContext(),q=await searchParams;
 const shell=(child:React.ReactNode)=><AppShell farm={farm} active="Mais"><Link className="back-link" href="/painel/nutricao/fabricacao">← Fabricações</Link><Heading eyebrow="Nutrição · Fazenda Varela IA" title="Custeio gerencial da fabricação"/>{child}</AppShell>;
 const unavailable=(message:string)=>shell(<Card><p role="alert">{message}</p></Card>);
 if(process.env.FEED_RECIPES_ENABLED!=='true'||process.env.FEED_MANUFACTURING_ENABLED!=='true'||process.env.FEED_OVERHEAD_ENABLED!=='true')return unavailable('Custeio ainda indisponível.');
 if(farm.proprietario_id!==user.id)return unavailable('Acesso restrito ao proprietário.');
 if(!q.fabricacao||!recipeUuid(q.fabricacao))return unavailable('Selecione uma fabricação no histórico.');
 const [fr,cr]=await Promise.all([db.from('fabricacoes_racao').select('id,data_producao,peso_produzido_kg,custo_ingredientes').eq('fazenda_id',farm.id).eq('id',q.fabricacao).maybeSingle(),db.from('custeios_fabricacao_racao').select('id,preco_pronto_kg,referencia_pronto,data_referencia_pronto,criado_em').eq('fazenda_id',farm.id).eq('fabricacao_id',q.fabricacao).maybeSingle()]);
 if(fr.error||!fr.data||cr.error)return unavailable('Não foi possível consultar a fabricação ou o custeio.');
 if(process.env.FEED_REVERSAL_ENABLED==='true'){const er=await db.from('estornos_fabricacao_racao').select('id').eq('fazenda_id',farm.id).eq('fabricacao_id',q.fabricacao).maybeSingle();if(er.error||er.data)return unavailable(er.data?'Fabricação estornada; custeio indisponível.':'Não foi possível conferir estornos.');}
 const f=fr.data,kg=Number(f.peso_produzido_kg),ingredients=Number(f.custo_ingredientes);
 if(!Number.isFinite(kg)||kg<=0||!Number.isFinite(ingredients)||ingredients<=0)return unavailable('Peso ou custo de ingredientes inválido.');
 const summary=<Card title={"Fabricação de "+date(f.data_producao)}><div className="stat-grid"><Stat label="Produção efetiva" value={number(kg,3)+' kg'}/><Stat label="Ingredientes" value={money(ingredients)}/><Stat label="Custo de ingredientes/kg" value={money(ingredients/kg)}/></div><p className="section-note">Identificador: {f.id}. O custeio é gerencial; não altera a valorização do estoque nem cria despesas.</p></Card>;
 if(cr.data){
  const c=cr.data,ir=await db.from('itens_custeio_fabricacao_racao').select('id,categoria,origem,transacao_id,valor,valor_despesa_snapshot,descricao').eq('fazenda_id',farm.id).eq('custeio_id',c.id).order('id').limit(21);
  if(ir.error||(ir.data||[]).length>20)return unavailable('Itens do custeio indisponíveis.');
  const rows=ir.data||[],items:OverheadItem[]=rows.map(i=>({categoria:i.categoria,origem:i.origem,transacao_id:i.transacao_id,valor:Number(i.valor),descricao:i.descricao}));
  const est=overheadEstimate(ingredients,kg,items,c.preco_pronto_kg===null?null:Number(c.preco_pronto_kg));
  if(!est)return unavailable('Custeio inconsistente.');
  return shell(<>{summary}<Card title="Ficha registrada"><p className="section-note">Fechamento em {date(c.criado_em)}. Não editável neste fluxo.</p><div className="stat-grid"><Stat label="Rateios financeiros" value={money(est.financial)}/><Stat label="Estimativas" value={money(est.estimates)}/><Stat label="Custo gerencial total" value={money(est.total)}/><Stat label="Custo gerencial/kg" value={money(est.perKg)}/><Stat label="Diferença frente à compra" value={money(est.saving)}/></div>{c.preco_pronto_kg!==null&&<p>Referência: {money(Number(c.preco_pronto_kg))}/kg · {c.referencia_pronto} · {date(c.data_referencia_pronto)}</p>}{rows.map(i=><div className="data-row" key={i.id}><div><strong>{overheadCategories[i.categoria as keyof typeof overheadCategories]||i.categoria}</strong><small>{i.descricao} · {i.origem}{i.transacao_id?' · despesa '+i.transacao_id:''}</small></div><b>{money(Number(i.valor))}</b></div>)}<p className="section-note">Rateios e estimativas são históricos; não devem ser somados novamente às despesas do DRE.</p></Card></>);
 }
 const tr=await db.from('transacoes').select('id,descricao,data_competencia,valor').eq('fazenda_id',farm.id).eq('tipo','despesa').in('status',['pago','pendente']).is('animal_id',null).is('lote_id',null).eq('aquisicao_animal',false).gt('valor',0).order('data_competencia',{ascending:false}).order('id').limit(200);
 if(tr.error)return unavailable('Consulta de despesas indisponível; nenhum rateio foi apresentado.');
 const expenses=tr.data||[],alloc:{transacao_id:string;valor:number|string}[]=[],linked:string[]=[];
 for(let i=0;i<expenses.length;i+=50){
  const ids=expenses.slice(i,i+50).map(t=>t.id);
  const mr=await db.from('movimentacoes_estoque').select('transacao_id').eq('fazenda_id',farm.id).in('transacao_id',ids).limit(1000);
  if(mr.error||(mr.data||[]).length>=1000)return unavailable('Não foi possível conferir os vínculos com estoque.');
  linked.push(...(mr.data||[]).map(m=>m.transacao_id));
  for(let offset=0;offset<20000;offset+=500){
   const ar=await db.from('itens_custeio_fabricacao_racao').select('transacao_id,valor').eq('fazenda_id',farm.id).in('transacao_id',ids).order('id').range(offset,offset+499);
   if(ar.error)return unavailable('Não foi possível conferir todos os rateios anteriores.');
   alloc.push(...(ar.data||[]));if((ar.data||[]).length<500)break;if(offset===19500)return unavailable('Volume de rateios excede o limite de consulta.');
  }
 }
 const today=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Belem',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 return shell(<>{summary}<Card title="Fechar custeio"><p className="section-note">Seleção entre as 200 despesas recentes elegíveis consultadas. Saldos de rateio são referências; o banco revalida no momento da gravação.</p><FeedOverheadForm id={randomUUID()} batch={f.id} ingredients={ingredients} kg={kg} expenses={expenseOptions(expenses,alloc,linked)} today={today}/></Card>{expenses.length===0&&<Card><Empty title="Sem despesas elegíveis" description="Você pode informar estimativas justificadas ou consultar o financeiro." href="/painel/financeiro" label="Abrir financeiro"/></Card>}</>);
}
