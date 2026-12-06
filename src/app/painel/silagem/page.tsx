import Link from 'next/link';
import {AppShell,Heading} from '@/components/app-shell';
import {farmContext} from '@/lib/farm';
import {SilagePlanner} from '@/components/farm-planners';
export const dynamic='force-dynamic';
export default async function PlanningPage(){const {farm}=await farmContext();return <AppShell farm={farm} active="Mais"><Link className="back-link" href="/painel/pastagens">← Pastagens</Link><Heading eyebrow="Planejamento rural · Fazenda Varela IA" title="Planejamento de silagem"/><div className="module-quick-actions"><Link className="module-action" href="/painel/safras-silagem">Registrar safras e colheitas</Link><Link className="module-action secondary" href="/painel/silos">Silos e estoque físico</Link></div><SilagePlanner/></AppShell>}
