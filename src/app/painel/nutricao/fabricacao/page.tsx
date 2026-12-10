import Link from 'next/link';
import {randomUUID} from 'node:crypto';
import {AppShell,Heading,Card,Stat,Empty} from '@/components/app-shell';
import {farmContext,money,number,date} from '@/lib/farm';
import {nutritionStock} from '@/lib/nutrition-stock';
import {recipeUuid} from '@/lib/feed-recipe';
import {FeedReversalForm} from '@/components/feed-reversal-form';
import {FeedManufacturingForm} from '@/components/feed-manufacturing-form';
export const dynamic='force-dynamic';
export default async function Manufacturing({searchParams}:{searchParams:Promise<{versao?:string}>}){
 const {db,farm,user}=await farmContext(),q=await searchParams;
 const shell=(child:React.ReactNode)=><AppShell farm={farm} active="Mais"><Link className="back-link" href="/painel/nutricao/receitas">← Receitas de ração</Link><Heading eyebrow="Nutrição · Fazenda Varela IA" title="Fabricação de ração"/>{child}</AppShell>;
 if(process.env.FEED_RECIPES_ENABLED!=='true'||process.env.FEED_MANUFACTURING_ENABLED!=='true')return shell(<Card><Empty title="Fabricação ainda indisponível" description="A produção própria depende da homologação do estoque." href="/painel/nutricao" label="Abrir nutrição"/></Card>);
 if(farm.proprietario_id!==user.id)return shell(<Card><Empty title="Acesso restrito" description="Somente o proprietário pode registrar fabricações."/></Card>);
 const [hr,sr]=await Promise.all([db.from('fabricacoes_racao').select('id,versao_id,estoque_saida_id,data_producao,peso_planejado_kg,peso_produzido_kg,custo_ingredientes,custo_kg,observacoes,criado_em').eq('fazenda_id',farm.id).order('criado_em',{ascending:false}).order('id').limit(51),db.from('estoque').select('id,fazenda_id,nome,unidade,quantidade_atual,custo_medio,ativo').eq('fazenda_id',farm.id).order('id').limit(501)]);
 if(hr.error||sr.error||(sr.data||[]).length>500)return shell(<Card><p role="alert">Não foi possível consultar fabricação e estoque com segurança. Nenhuma produção foi disponibilizada.</p></Card>);
 const history=(hr.data||[]).slice(0,50),rows=sr.data||[],stocks=nutritionStock(farm.id,rows);
 const reversalsEnabled=process.env.FEED_REVERSAL_ENABLED==='true';
 const reversals=new Map<string,{id:string;motivo:string;criado_em:string}>();
 if(reversalsEnabled&&history.length){const er=await db.from('estornos_fabricacao_racao').select('id,fabricacao_id,motivo,criado_em').eq('fazenda_id',farm.id).in('fabricacao_id',history.map(h=>h.id)).limit(51);if(er.error)return shell(<Card><p role="alert">Histórico de estornos indisponível. Nenhuma operação foi disponibilizada.</p></Card>);for(const e of er.data||[])reversals.set(e.fabricacao_id,e);}
 const historicalLines:{fabricacao_id:string;estoque_id:string;quantidade_kg:number;custo_total:number}[]=[];
 for(let offset=0;offset<history.length;offset+=20){
  const result=await db.from('ingredientes_fabricacao_racao').select('fabricacao_id,estoque_id,quantidade_kg,custo_total').eq('fazenda_id',farm.id).in('fabricacao_id',history.slice(offset,offset+20).map(h=>h.id)).order('estoque_id').limit(601);
  if(result.error||(result.data||[]).length>600)return shell(<Card><p role="alert">Histórico de ingredientes indisponível. Nenhuma produção foi disponibilizada.</p></Card>);
  historicalLines.push(...(result.data||[]));
 }
 let form:React.ReactNode=<Card><Empty title="Escolha uma versão da receita" description="Abra o histórico da receita e selecione a versão efetivamente utilizada na fabricação." href="/painel/nutricao/receitas" label="Escolher receita"/></Card>;
 if(q.versao&&recipeUuid(q.versao)){
  const vr=await db.from('versoes_receita_racao').select('id,receita_id,versao,peso_kg').eq('fazenda_id',farm.id).eq('id',q.versao).maybeSingle();
  if(!vr.error&&vr.data){
   const v=vr.data;
   const [rr,ir]=await Promise.all([db.from('receitas_racao').select('id,nome').eq('fazenda_id',farm.id).eq('id',v.receita_id).maybeSingle(),db.from('ingredientes_receita_racao').select('estoque_id,quantidade_kg').eq('fazenda_id',farm.id).eq('versao_id',v.id).order('ordem').limit(31)]);
   if(!rr.error&&rr.data&&!ir.error&&ir.data?.length&&ir.data.length<=30){
    const items=ir.data.map(i=>({estoque_id:i.estoque_id,quantidade_kg:Number(i.quantidade_kg)}));
    const destinations=stocks.filter(s=>!items.some(i=>i.estoque_id===s.id)&&['kg','quilo','quilos','quilograma','quilogramas'].includes(String(rows.find(r=>r.id===s.id)?.unidade||'').trim().toLowerCase())&&(s.balanceKg===0||s.priceKg!==null));
    const today=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Belem',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
    form=<Card title={rr.data.nome+' — versão '+v.versao}>{destinations.length?<FeedManufacturingForm key={v.id} id={randomUUID()} version={v.id} weight={Number(v.peso_kg)} items={items} stocks={stocks} destinations={destinations} today={today}/>:<Empty title="Cadastre um estoque para a ração produzida" description="O destino precisa ser um item separado em kg, com custo válido se houver saldo." href="/painel/estoque" label="Abrir estoque"/>}</Card>;
   }else form=<Card><p role="alert">Composição indisponível. Confira a receita.</p></Card>;
  }else form=<Card><p role="alert">Versão indisponível.</p></Card>;
 }
 return shell(<>{form}<Card title="Histórico de fabricações">{process.env.FEED_DISTRIBUTION_ENABLED==='true'&&<div className="module-quick-actions"><Link className="module-action" href="/painel/suplementos">Vincular ração pronta a um plano de lote</Link><Link className="module-action" href="/painel/consumo-suplementos">Registrar distribuição e consumo</Link></div>}<p className="section-note">Últimas 50 produções registradas. Custos efetivos dos ingredientes, não custos indiretos. Os nomes de estoque exibidos são os atuais; os valores e quantidades registrados são históricos.</p>{history.length?history.map(h=><details className="app-card" key={h.id}><summary><strong>{rows.find(r=>r.id===h.estoque_saida_id)?.nome||'Ração produzida'} · {date(h.data_producao)} · {number(Number(h.peso_produzido_kg),3)} kg{reversals.has(h.id)?' · Estornada':''}</strong></summary><p className="section-note">ID: {h.id} · versão: {h.versao_id}</p><div className="stat-grid"><Stat label="Insumos utilizados" value={number(Number(h.peso_planejado_kg),3)+' kg'}/><Stat label="Perda" value={number(Number(h.peso_planejado_kg)-Number(h.peso_produzido_kg),3)+' kg'}/><Stat label="Custo dos ingredientes" value={money(Number(h.custo_ingredientes))}/><Stat label="Custo/kg produzido" value={money(Number(h.custo_kg))}/></div><p>{h.observacoes}</p>{!reversals.has(h.id)&&process.env.FEED_OVERHEAD_ENABLED==='true'&&<Link className="text-link" href={'/painel/nutricao/fabricacao/custeio?fabricacao='+encodeURIComponent(h.id)}>Abrir ficha de custeio gerencial</Link>}{reversalsEnabled&&(reversals.has(h.id)?<p role="status">Estorno: {reversals.get(h.id)?.motivo} · {date(reversals.get(h.id)?.criado_em||'')} · ID {reversals.get(h.id)?.id}. Valores abaixo são originais, não produção válida.</p>:<FeedReversalForm id={randomUUID()} batch={h.id}/>)}{historicalLines.filter(i=>i.fabricacao_id===h.id).map(i=><div className="data-row" key={i.estoque_id}><span>{rows.find(r=>r.id===i.estoque_id)?.nome||'Ingrediente'} · {number(Number(i.quantidade_kg),3)} kg</span><b>{money(Number(i.custo_total))}</b></div>)}</details>):<p className="section-note">Nenhuma fabricação registrada.</p>}{(hr.data||[]).length>50&&<p className="section-note">Existem registros anteriores aos 50 exibidos. A exportação gerencial inclui todos.</p>}</Card></>);
}
