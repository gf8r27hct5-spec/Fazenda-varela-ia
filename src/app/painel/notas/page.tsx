import { AppShell, Heading } from '@/components/app-shell';
import { ReceiptForm } from '@/components/receipt-form';
import { farmContext } from '@/lib/farm';
export const dynamic='force-dynamic';
export default async function Notes(){const {farm}=await farmContext();return <AppShell farm={farm} active="Registrar"><Heading eyebrow="Documentos financeiros" title="Inserir nota fiscal"/><ReceiptForm/></AppShell>}
