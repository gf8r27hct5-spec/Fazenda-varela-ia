import {Card,Stat} from '@/components/app-shell';
import {money} from '@/lib/farm';
import {financialPeriod} from '@/lib/recria-period';
export function RecriaPeriodReview({rows,today}:{rows:Record<string,unknown>[];today:string}){
 const year=today.slice(0,4),month=today.slice(0,7),[y,m]=month.split('-').map(Number);
 const end=new Date(Date.UTC(y,m,1)).toISOString().slice(0,10);
 const periods=[{name:'Mês atual',start:month+'-01',end},{name:'Ano atual',start:year+'-01-01',end:String(y+1)+'-01-01'}];
 return <Card title="Indicadores financeiros por competência"><p className="section-note">Toda a fazenda, incluindo lançamentos futuros já registrados no período. Saldo de lançamentos não é lucro da recria nem fluxo de caixa.</p>{periods.map(p=>{const s=financialPeriod(rows,p.start,p.end);return <div key={p.name}><h3>{p.name}</h3>{s.invalid?<p role="alert">Registros inválidos ou duplicados: {s.invalid}. Totais bloqueados.</p>:<div className="stat-grid"><Stat label="Receitas registradas" value={money(s.revenue/100)}/><Stat label="Despesas registradas" value={money(s.expenses/100)}/><Stat label="Saldo de competência" value={money(s.balance/100)}/><Stat label="Selecionado para venda" value={money(s.selected/100)}/></div>}{s.review>0&&<p role="alert">Despesas a classificar: {money(s.review/100)}.</p>}{s.missingPayment>0&&<p role="alert">{s.missingPayment} lançamentos pagos sem data de pagamento.</p>}</div>;})}</Card>;
}
