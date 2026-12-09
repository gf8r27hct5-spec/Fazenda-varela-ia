import Link from 'next/link';
import { AppShell, Heading } from '@/components/app-shell';
import { ReceiptForm } from '@/components/receipt-form';
import { FiscalXmlPreviewForm } from '@/components/fiscal-xml-preview';
import { farmContext } from '@/lib/farm';
export const dynamic='force-dynamic';
export default async function Notes(){const {farm}=await farmContext();return <AppShell farm={farm} active="Registrar"><Heading eyebrow="Documentos financeiros" title="Inserir nota fiscal" aside={process.env.FISCAL_DOCUMENTS_ENABLED==='true'?<Link className="text-link" href="/painel/notas/historico">Histórico de compras</Link>:undefined}/><ReceiptForm/>{process.env.FISCAL_DOCUMENTS_ENABLED==='true'&&<FiscalXmlPreviewForm/>}</AppShell>}
