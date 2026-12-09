import Link from 'next/link';
import {AppShell,Heading,Card,Stat,Empty} from '@/components/app-shell';
import {farmContext,money,number,date} from '@/lib/farm';
import {nutritionStock} from '@/lib/nutrition-stock';
import {recipeUuid} from '@/lib/feed-recipe';
import {FeedRecipeForm} from '@/components/feed-recipe-form';
export const dynamic='force-dynamic';
const base='/painel/nutricao/receitas';
type Params={receita?:string;erro?:string;salvo?:string};
const errors:Record<string,string>={versao:'Outra versão foi salva. Revise a composição mais recente e tente novamente.',duplicada:'Já existe uma receita com esse nome.',campos:'Confira quantidades, ingredientes e motivo.',registro:'Não foi possível confirmar o registro. Consulte o histórico antes de repetir.',acesso:'Acesso restrito ao proprietário.',indisponivel:'Cadastro de receitas ainda indisponível.'};
export default async function Recipes({searchParams}:{searchParams:Promise<Params>}){
 const {db,farm,user}=await farmContext(),q=await searchParams;
 const shell=(child:React.ReactNode)=><AppShell farm={farm} active="Mais"><Link className="back-link" href="/painel/nutricao">← Nutrição</Link><Heading eyebrow="Nutrição · Fazenda Varela IA" title="Receitas de ração"/>{child}</AppShell>;
 if(process.env.FEED_RECIPES_ENABLED!=='true')return shell(<Card><Empty title="Receitas permanentes ainda indisponíveis" description="O simulador de nutrição continua disponível." href="/painel/nutricao" label="Abrir simulador"/></Card>);
 if(farm.proprietario_id!==user.id)return shell(<Card><Empty title="Acesso restrito" description="Somente o proprietário pode acessar as receitas permanentes."/></Card>);
 const [rr,sr]=await Promise.all([db.from('receitas_racao').select('id,nome').eq('fazenda_id',farm.id).order('nome').order('id').limit(501),db.from('estoque').select('id,fazenda_id,nome,unidade,quantidade_atual,custo_medio,ativo').eq('fazenda_id',farm.id).eq('ativo',true).order('id').limit(501)]);
 if(rr.error||sr.error||(rr.data||[]).length>500||(sr.data||[]).length>500)return shell(<Card><p role="alert">Não foi possível consultar o cadastro completo de receitas e estoque. Nenhuma gravação foi disponibilizada.</p></Card>);
 const recipes=rr.data||[],stocks=nutritionStock(farm.id,sr.data||[]),selected=recipes.find(r=>r.id===q.receita);
 if(q.receita&&(!recipeUuid(q.receita)||!selected))return shell(<Card><Empty title="Receita indisponível" description="Selecione uma receita da fazenda." href={base} label="Voltar ao cadastro"/></Card>);
 let versions:{id:string;versao:number;motivo:string;peso_kg:number;custo_estimado:number|null;criado_em:string}[]=[];const lines:{versao_id:string;estoque_id:string;ordem:number;nome_original:string;quantidade_kg:number;custo_kg_snapshot:number|null}[]=[];
 if(selected){
  const vr=await db.from('versoes_receita_racao').select('id,versao,motivo,peso_kg,custo_estimado,criado_em').eq('fazenda_id',farm.id).eq('receita_id',selected.id).order('versao',{ascending:false}).limit(101);
  if(vr.error||!vr.data?.length)return shell(<Card><p role="alert">Histórico indisponível. Nenhuma versão será alterada.</p></Card>);
  versions=vr.data.slice(0,100);
  for(let offset=0;offset<versions.length;offset+=20){
   const ir=await db.from('ingredientes_receita_racao').select('versao_id,estoque_id,ordem,nome_original,quantidade_kg,custo_kg_snapshot').eq('fazenda_id',farm.id).in('versao_id',versions.slice(offset,offset+20).map(v=>v.id)).order('ordem').limit(601);
   if(ir.error||(ir.data||[]).length>600)return shell(<Card><p role="alert">Composição indisponível. Nenhuma versão será alterada.</p></Card>);
   lines.push(...(ir.data||[]));
  }
  if(versions.some(v=>!lines.some(i=>i.versao_id===v.id)))return shell(<Card><p role="alert">Histórico incompleto. Confira o cadastro antes de continuar.</p></Card>);
 }
 const latest=versions[0],initial=latest?lines.filter(i=>i.versao_id===latest.id).map(i=>({estoque_id:i.estoque_id,quantidade_kg:Number(i.quantidade_kg)})):[];
 return shell(<>{q.erro&&<p role="alert">{errors[q.erro]||errors.registro}</p>}{q.salvo&&<p role="status">Versão registrada. Consulte os custos efetivamente salvos no histórico.</p>}
 <Card title="Receitas cadastradas"><div className="module-quick-actions"><Link className="module-action" href={base}>+ Nova receita</Link>{process.env.FEED_MANUFACTURING_ENABLED==='true'&&<Link className="module-action" href="/painel/nutricao/fabricacao">Histórico de fabricações</Link>}</div>{recipes.length?recipes.map(r=><div className="data-row" key={r.id}><strong>{r.nome}</strong><Link className="text-link" href={base+'?receita='+encodeURIComponent(r.id)}> {r.id===selected?.id?'Selecionada':'Abrir'}</Link></div>):<p className="section-note">Nenhuma receita cadastrada.</p>}</Card>
 <Card title={selected?'Criar nova versão — '+selected.nome:'Cadastrar receita'}>{stocks.length?<FeedRecipeForm key={selected?selected.id+':'+latest.versao:'new'} stocks={stocks} recipe={selected?{id:selected.id,name:selected.nome,version:latest.versao}:undefined} initial={initial}/>:<Empty title="Cadastre ingredientes primeiro" description="Use o estoque em kg ou gramas." href="/painel/estoque" label="Abrir estoque"/>}</Card>
 {selected&&<Card title="Histórico de versões"><p className="section-note">Até 100 versões recentes. Os preços originais e as quantidades são preservados; não representam custo efetivo de fabricação.</p>{versions.map(v=><details key={v.id} className="app-card"><summary><strong>Versão {v.versao} · {date(v.criado_em)} · {money(v.custo_estimado===null?null:Number(v.custo_estimado))}</strong></summary><p>{v.motivo}</p>{process.env.FEED_MANUFACTURING_ENABLED==='true'&&<Link className="text-link" href={'/painel/nutricao/fabricacao?versao='+encodeURIComponent(v.id)}>Registrar fabricação desta versão</Link>}<div className="stat-grid"><Stat label="Peso original" value={number(Number(v.peso_kg),3)+' kg'}/><Stat label="Custo/kg registrado" value={money(v.custo_estimado===null?null:Number(v.custo_estimado)/Number(v.peso_kg))}/></div>{lines.filter(i=>i.versao_id===v.id).map(i=><div className="data-row" key={i.estoque_id}><span>{i.nome_original} · {number(Number(i.quantidade_kg),3)} kg · {number(Number(i.quantidade_kg)/Number(v.peso_kg)*100,2)}%</span><b>{money(i.custo_kg_snapshot===null?null:Number(i.custo_kg_snapshot))}/kg</b></div>)}</details>)}</Card>}
 </>);
}
