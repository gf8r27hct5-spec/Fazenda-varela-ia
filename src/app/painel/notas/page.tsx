import { AppShell, Heading } from '@/components/app-shell';
import { ReceiptForm } from '@/components/receipt-form';
import { FiscalXmlPreviewForm } from '@/components/fiscal-xml-preview';
import { farmContext } from '@/lib/farm';
export const dynamic='force-dynamic';
export default async function Notes(){const {farm}=await farmContext();return <AppShell farm={farm} active="Registrar"><Heading eyebrow="Documentos financeiros" title="Inserir nota fiscal"/><ReceiptForm/>{process.env.FISCAL_DOCUMENTS_ENABLED==='true'&&<FiscalXmlPreviewForm/>}</AppShell>}
