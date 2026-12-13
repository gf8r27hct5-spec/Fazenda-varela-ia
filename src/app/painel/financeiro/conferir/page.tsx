import Link from 'next/link';
import {AppShell,Heading,Card,Stat} from '@/components/app-shell';
import {farmContext,money,date} from '@/lib/farm';
import {settlementProjection} from '@/lib/settlement-projection';
import {settlementReport} from '@/lib/settlement-report';
import {financialDueAlerts} from '@/lib/finance-due-alerts';
export const dynamic='force-dynamic';
type Row=Record<string,unknown>;
export default async function SettlementReview({searchParams}:{searchParams:Promise<{mes?:string;centro?:string}>}){
 const {db,farm,user}=await farmContext(),params=await searchParams;
 const shell=(children:React.ReactNode)=><AppShell farm={farm} active="Financeiro"><Heading eyebrow="Homologação financeira" title="Conferência de caixa e saldos"/><Link className="back-link" href="/painel/financeiro">Voltar ao financeiro</Link>{children}</AppShell>;
 if(process.env.SETTLEMENT_REVIEW_ENABLED!=='true'||farm.proprietario_id!==user.id)return shell(<Card><p>Conferência de parcelas indisponível nesta versão.</p></Card>);
 const today=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Belem',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 const month=typeof params.mes==='string'&&/^\d{4}-(0[1-9]|1[0-2])$/.test(params.mes)&&params.mes.slice(0,4)>='1900'&&params.mes.slice(0,4)<='9998'?params.mes:today.slice(0,7);
 const [y,m]=month.split('-').map(Number),start=month+'-01',end=new Date(Date.UTC(y,m,0)).toISOString().slice(0,10);
 const result=await db.rpc('conferir_saldos_financeiros',{p_fazenda:farm.id});
 if(result.error||!result.data||!['entries','payments','reversals','centers'].every(k=>Array.isArray(result.data[k])))return shell(<Card><p role="alert">Não foi possível conferir os saldos. Nenhum total parcial foi exibido.</p></Card>);
 try{
 const raw=result.data as {entries:Row[];payments:Row[];reversals:Row[];centers:Row[]};
 const centers=raw.centers.map(c=>({id:String(c.id),nome:String(c.nome)})),known=centers.map(c=>c.id);
 const center=typeof params.centro==='string'&&(params.centro==='sem-centro'||known.includes(params.centro))?params.centro:'geral';
 const matches=(r:Row)=>center==='geral'||(center==='sem-centro'?!known.includes(String(r.centro_custo_id||'')):r.centro_custo_id===center);
 const ledger=settlementProjection(raw.entries,raw.payments,raw.reversals),report=settlementReport(ledger,start,end,center,known);
 const alerts=financialDueAlerts(ledger.open.filter(matches),today);
 const cash=ledger.cash.filter(r=>matches(r)&&typeof r.data_pagamento==='string'&&r.data_pagamento>=start&&r.data_pagamento<=end).sort((a,b)=>String(b.data_pagamento).localeCompare(String(a.data_pagamento)));
 const open=ledger.open.filter(matches).sort((a,b)=>String(a.data_vencimento||'9999').localeCompare(String(b.data_vencimento||'9999')));
 return shell(<><p className="section-note">Conferência somente leitura. Não efetua pagamentos ou estornos. Os compromissos em aberto refletem o saldo atual; a competência e o movimento de caixa respeitam o mês selecionado. Não representa saldo bancário.</p>
 <form method="get" className="entry-form"><label>Competência<input type="month" name="mes" defaultValue={month} required/></label><label>Centro de custo<select name="centro" defaultValue={center}><option value="geral">Toda a fazenda</option>{centers.map(c=><option key={c.id} value={c.id}>{c.nome}</option>)}<option value="sem-centro">Sem centro</option></select></label><button type="submit">Conferir</button></form>
 <div className="module-actions"><Link className="module-action secondary" href={`/api/financeiro/conciliacao/exportar?modo=caixa&mes=${month}&centro=${encodeURIComponent(center)}`}>Exportar caixa do mês</Link><Link className="module-action secondary" href={`/api/financeiro/conciliacao/exportar?modo=abertos&mes=${month}&centro=${encodeURIComponent(center)}`}>Exportar saldos atuais</Link></div>
 <Card title="Resultado registrado"><div className="stat-grid"><Stat label="Receitas" value={money(report.revenue/100)}/><Stat label="Despesas" value={money(report.expense/100)}/><Stat label="Resultado" value={money(report.result/100)}/></div></Card>
 <Card title="Caixa do mês"><div className="stat-grid"><Stat label="Recebimentos brutos" value={money(report.grossReceipts/100)}/><Stat label="Pagamentos brutos" value={money(report.grossPayments/100)}/><Stat label="Estornos de recebimentos" value={money(report.reversedReceipts/100)}/><Stat label="Estornos de pagamentos" value={money(report.reversedPayments/100)}/><Stat label="Movimento líquido" value={money(report.cashNet/100)}/></div>{report.undated>0&&<p role="status">{report.undated} lançamento(s) quitado(s) sem data, fora do caixa.</p>}</Card>
 <Card title="Compromissos em aberto"><div className="stat-grid"><Stat label="A pagar" value={money(report.payable/100)}/><Stat label="A receber" value={money(report.receivable/100)}/></div>{open.slice(0,50).map(r=><div className="data-row" key={String(r.id)}><div><strong>{String(r.descricao||'Lançamento')}</strong><small>{r.tipo==='despesa'?'A pagar':'A receber'} · {r.data_vencimento?date(String(r.data_vencimento)):'Sem vencimento'}</small></div><b>{money(Number(r.valor))}</b></div>)}{open.length>50&&<p>50 de {open.length} registros; totais completos.</p>}</Card>
 <Card title="Vencimentos próximos e atrasados">{alerts.length?alerts.slice(0,50).map(a=><div className="data-row" key={a.id}><div><strong>{a.description}</strong><small>{date(a.due)} · {a.days<0?'Vencido':a.days===0?'Hoje':a.days+' dias'}</small></div><b>{money(a.cents/100)}</b></div>):<p>Nenhum alerta para os critérios selecionados.</p>}</Card>
 <Card title="Movimentos de caixa">{cash.slice(0,50).map(r=><div className="data-row" key={String(r.id)}><div><strong>{String(r.descricao||'Lançamento')}</strong><small>{date(String(r.data_pagamento))} · {r.estorno?'Estorno':r.tipo==='receita'?'Recebimento':'Pagamento'}</small></div><b>{money(Number(r.valor))}</b></div>)}{cash.length>50&&<p>50 de {cash.length} movimentos; totais completos.</p>}</Card></>);
 }catch{return shell(<Card><p role="alert">Dados financeiros inconsistentes. A conferência foi interrompida, sem exibir totais.</p></Card>);}
}
