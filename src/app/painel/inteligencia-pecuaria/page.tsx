import Link from 'next/link';
import {AppShell,Heading,Card} from '@/components/app-shell';
import {farmContext} from '@/lib/farm';
import {animalCostSnapshot,costPeriod} from '@/lib/animal-cost';
import {observations,accruedReference,type AccruedReference} from '@/lib/herd-intelligence';
import {buildCostReferences} from '@/lib/cost-reference-data';
import {validConsumptionTable} from '@/lib/valid-consumptions';
import {resolveFeedRevisions} from '@/lib/feed-destination';
import {HerdIntelligence} from '@/components/herd-intelligence';
export const dynamic='force-dynamic';
type Row=Record<string,unknown>;
export default async function Intelligence(){
 const {db,farm,user}=await farmContext();
 const shell=(child:React.ReactNode)=><AppShell farm={farm} active="Financeiro"><Link className="back-link" href="/painel/financeiro">← Financeiro</Link><Heading eyebrow="Decisões de recria e terminação" title="Inteligência Pecuária"/>{child}</AppShell>;
 if(farm.proprietario_id!==user.id)return shell(<Card><p>Acesso restrito ao proprietário.</p></Card>);
 const today=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Belem',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 const period=costPeriod(today,'30');
 async function read(table:string,columns:string){const out:Row[]=[];for(let offset=0;offset<100000;offset+=500){const r=db.from(table).select(columns).eq('fazenda_id',farm.id);const ordered=table==='silagem_cabecas_dia'?r.order('lote_id').order('data_trato'):r.order('id');const result=await ordered.range(offset,offset+499);if(result.error)throw Error('Consulta indisponível');out.push(...((result.data||[]) as unknown as Row[]));if((result.data||[]).length<500)return out;}throw Error('Limite de consulta');}
 try{
 const [animals,weights,lots]=await Promise.all([read('animais','id,identificacao,nome,lote_id,sistema,status,data_entrada,valor_compra'),read('pesagens','id,animal_id,data_pesagem,peso_kg'),read('lotes','id,nome,sistema')]);
 const historical=await Promise.all([read('transacoes','id,tipo,status,valor,origem,aquisicao_animal,destino_custo_venda,data_competencia,categoria,centro_custo_id,lote_id,animal_id,funcionario_id,folha_tipo'),read('centros_custo','id,nome')]).catch(()=>null);
 const reference=historical?animalCostSnapshot(animals,historical[0],historical[1],period,'corte','competencia','venda'):null;
 const active=animals.filter(a=>a.status==='ativo'&&a.sistema==='corte');
 const feed=await Promise.all([read('movimentacoes_estoque','id,tipo,transacao_id'),read(validConsumptionTable(),'id,lote_id,data_consumo,custo_total,cabecas,quantidade_kg,destino_custo_venda'),read('historico_lotes_animais','id,animal_id,lote_novo,status_novo,registrado_em,origem'),read('movimentos_silagem','id,silo_id,colheita_id,lote_id,tipo,data_movimento,quantidade_kg,criado_em,destino_custo_venda'),read('colheitas_silagem','id,safra_id,quantidade_kg'),read('custos_silagem','id,safra_id,transacao_id,valor_atribuido'),read('silagem_cabecas_dia','lote_id,data_trato,cabecas'),read('revisoes_destino_alimentacao','*')]).catch(()=>null);
 const accrued:AccruedReference[]=[];
 const cohorts=new Map<string,Row[]>();
 for(const a of active){const d=String(a.data_entrada??'');const group=cohorts.get(d)||[];group.push(a);cohorts.set(d,group);}
 // Bound the workload of historical allocations; unsupported cohorts retain the purchase reference only.
 const eligible=[...cohorts].filter(([d])=>/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d))&&Date.parse(today)-Date.parse(d)>=0&&Date.parse(today)-Date.parse(d)<=365*86400000);
 if(feed&&historical&&eligible.length<=32&&animals.length<=1500&&feed[2].length<=30000&&historical[0].length<=30000){
 try{
 const data={lots,animals,transactions:historical[0],movements:feed[0],consumption:resolveFeedRevisions(feed[1],feed[7],'consumo'),history:feed[2],silage:resolveFeedRevisions(feed[3],feed[7],'movimento'),harvests:feed[4],forageCosts:feed[5],silageHeads:feed[6]};
 for(const [start,group] of eligible){const refs=buildCostReferences(data,start,today).references;for(const a of group)accrued.push(accruedReference(a,refs.find(r=>r.animalId===String(a.id)),today));}
 }catch{accrued.length=0;}
 }
 for(const a of active)if(!accrued.some(r=>r.animalId===String(a.id)))accrued.push(accruedReference(a,undefined,today));
 return shell(<HerdIntelligence accrued={accrued} animals={observations(animals,weights,today)} lots={lots.filter(l=>l.sistema==='corte').map(l=>({id:String(l.id),name:String(l.nome)}))} today={today} reference={reference?{daily:reference.perDay,records:reference.records,heads:reference.heads,start:period.start,end:period.end}:null}/>);
 }catch{return shell(<Card><p role="alert">Não foi possível consultar o plantel e as pesagens. Nenhuma recomendação parcial foi calculada.</p></Card>)}
}
