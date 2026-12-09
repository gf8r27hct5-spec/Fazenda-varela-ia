import Link from 'next/link';
import {AppShell,Heading} from '@/components/app-shell';
import {farmContext} from '@/lib/farm';
import {nutritionStock} from '@/lib/nutrition-stock';
import {NutritionPlanner} from '@/components/nutrition-planner';
export const dynamic='force-dynamic';
export default async function NutritionPage(){
 const {db,farm}=await farmContext();
 const [lr,sr]=await Promise.all([db.from('lotes').select('id,nome').eq('fazenda_id',farm.id).eq('ativo',true).order('nome').limit(500),db.from('estoque').select('id,fazenda_id,nome,unidade,quantidade_atual,custo_medio,ativo').eq('fazenda_id',farm.id).eq('ativo',true).order('id').limit(501)]);
 const stockFailed=!!sr.error||(sr.data||[]).length>500;
 const stocks=stockFailed?[]:nutritionStock(farm.id,sr.data||[]);
 const lots=(lr.data||[]).map(l=>({id:l.id,name:l.nome,heads:0,average:null as number|null}));
 let failed=!!lr.error;const counts=new Map<string,{heads:number;known:number;total:number}>();
 if(!failed)for(let offset=0;offset<20000;offset+=500){
  const r=await db.from('animais').select('id,lote_id,peso_atual').eq('fazenda_id',farm.id).eq('status','ativo').order('id').range(offset,offset+499);
  if(r.error){failed=true;break;}
  for(const a of r.data||[]){if(!a.lote_id)continue;const c=counts.get(a.lote_id)||{heads:0,known:0,total:0},w=Number(a.peso_atual);c.heads++;if(a.peso_atual!=null&&Number.isFinite(w)&&w>0){c.known++;c.total+=w;}counts.set(a.lote_id,c);}
  if((r.data||[]).length<500)break;if(offset===19500)failed=true;
 }
 if(!failed)for(const l of lots){const c=counts.get(l.id);if(c){l.heads=c.heads;l.average=c.known===c.heads?Math.round(c.total/c.heads*10)/10:null;}}
 return <AppShell farm={farm} active="Mais"><Link className="back-link" href="/painel/mais">← Mais</Link><Heading eyebrow="Planejamento rural · Fazenda Varela IA" title="Nutrição e alimentação"/>{failed&&<p role="status">Não foi possível consultar todos os lotes. Use a entrada manual.</p>}<div className="module-quick-actions"><Link className="module-action" href="/painel/suplementos">Cadastrar suplementos e salvar planos</Link><Link className="module-action" href="/painel/nutricao/diario">Painel diário de alimentação</Link>{process.env.FEED_RECIPES_ENABLED==='true'&&<Link className="module-action" href="/painel/nutricao/receitas">Receitas de ração</Link>}</div>{stockFailed&&<p role="alert">Não foi possível consultar todo o estoque de referência. Use preços manuais; nenhum custo parcial de estoque foi assumido.</p>}<NutritionPlanner lots={failed?[]:lots.filter(l=>l.heads>0)} stocks={stocks}/></AppShell>
}
