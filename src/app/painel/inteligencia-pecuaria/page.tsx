import Link from 'next/link';
import {AppShell,Heading,Card} from '@/components/app-shell';
import {farmContext} from '@/lib/farm';
import {animalCostSnapshot,costPeriod} from '@/lib/animal-cost';
import {observations} from '@/lib/herd-intelligence';
import {HerdIntelligence} from '@/components/herd-intelligence';
export const dynamic='force-dynamic';
type Row=Record<string,unknown>;
export default async function Intelligence(){
 const {db,farm,user}=await farmContext();
 const shell=(child:React.ReactNode)=><AppShell farm={farm} active="Financeiro"><Link className="back-link" href="/painel/financeiro">← Financeiro</Link><Heading eyebrow="Decisões de recria e terminação" title="Inteligência Pecuária"/>{child}</AppShell>;
 if(farm.proprietario_id!==user.id)return shell(<Card><p>Acesso restrito ao proprietário.</p></Card>);
 const today=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Belem',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 const period=costPeriod(today,'30');
 async function read(table:string,columns:string){const out:Row[]=[];for(let offset=0;offset<100000;offset+=500){const r=await db.from(table).select(columns).eq('fazenda_id',farm.id).order('id').range(offset,offset+499);if(r.error)throw Error('Consulta indisponível');out.push(...((r.data||[]) as unknown as Row[]));if((r.data||[]).length<500)return out;}throw Error('Limite de consulta');}
 try{
 const [animals,weights,lots]=await Promise.all([read('animais','id,identificacao,nome,lote_id,sistema,status,data_entrada,valor_compra'),read('pesagens','id,animal_id,data_pesagem,peso_kg'),read('lotes','id,nome,sistema')]);
 const historical=await Promise.all([read('transacoes','id,tipo,status,valor,origem,aquisicao_animal,destino_custo_venda,data_competencia,categoria,centro_custo_id'),read('centros_custo','id,nome')]).catch(()=>null);
 const reference=historical?animalCostSnapshot(animals,historical[0],historical[1],period,'corte','competencia','venda'):null;
 return shell(<HerdIntelligence animals={observations(animals,weights,today)} lots={lots.filter(l=>l.sistema==='corte').map(l=>({id:String(l.id),name:String(l.nome)}))} today={today} reference={reference?{daily:reference.perDay,records:reference.records,heads:reference.heads,start:period.start,end:period.end}:null}/>);
 }catch{return shell(<Card><p role="alert">Não foi possível consultar o plantel e as pesagens. Nenhuma recomendação parcial foi calculada.</p></Card>)}
}
