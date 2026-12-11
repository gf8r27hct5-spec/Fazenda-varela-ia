import Link from 'next/link';
import {AppShell,Heading} from '@/components/app-shell';
import {farmContext} from '@/lib/farm';
import {PurchaseSimulator} from '@/components/purchase-simulator';
import {animalCostSnapshot,costPeriod} from '@/lib/animal-cost';
export const dynamic='force-dynamic';
type Row=Record<string,unknown>;
export default async function SimularCompra(){
 const {db,farm}=await farmContext();
 const today=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Belem',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 const period=costPeriod(today,'30');
 const read=async(table:string,columns:string)=>{const out:Row[]=[];for(let offset=0;;offset+=500){const r=await db.from(table).select(columns).eq('fazenda_id',farm.id).order('id').range(offset,offset+499);if(r.error)throw new Error('Consulta indisponível');out.push(...((r.data||[]) as unknown as Row[]));if((r.data||[]).length<500)return out;}};
 const [staffRows,stockRows,history]=await Promise.all([read('funcionarios','id,ativo,inicio,remuneracao_mensal,encargos_estimados,beneficios_estimados,provisoes_estimadas').catch(()=>null),read('estoque','id,nome,ativo,unidade,custo_medio').catch(()=>null),Promise.all([read('animais','id,status,sistema'),read('transacoes','id,tipo,status,valor,origem,aquisicao_animal,destino_custo_venda,data_competencia,categoria,centro_custo_id'),read('centros_custo','id,nome')]).catch(()=>null)]);
 const active=staffRows?.filter(e=>e.ativo&&String(e.inicio)<=today)||[];
 const staff=active.length?active.reduce((n,e)=>n+['remuneracao_mensal','encargos_estimados','beneficios_estimados','provisoes_estimadas'].reduce((sum,key)=>sum+Number(e[key]||0),0),0):null;
 const stocks=(stockRows||[]).filter(s=>s.ativo&&['kg','quilo','quilos','quilograma','quilogramas'].includes(String(s.unidade).trim().toLowerCase())&&Number(s.custo_medio)>0).map(s=>({name:String(s.nome),price:Number(s.custo_medio)}));
 const activeHeads=history?history[0].filter(a=>a.status==='ativo').length:null;
 const reference=history?animalCostSnapshot(history[0],history[1],history[2],period,'corte','competencia','venda').perDay:null;
 return <AppShell farm={farm} active="Financeiro"><Link className="back-link" href="/painel/financeiro">← Financeiro</Link><Heading eyebrow="Planejamento de recria" title="Simular compra de gado"/><PurchaseSimulator staff={staff} stocks={stocks} reference={reference} activeHeads={activeHeads}/></AppShell>;
}
