// Read-only alerts for existing ledger entries; not a push notification service.
// No alert marks a transaction paid or creates an expense.
type Row=Record<string,unknown>;
const day=(v:unknown):v is string=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+'T00:00:00Z'))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;
export type FinancialDueAlert={id:string;kind:'despesa'|'receita';description:string;due:string;days:number;cents:number};
export function financialDueAlerts(rows:Row[],today:string,windowDays=7):FinancialDueAlert[]{
 if(!day(today)||!Number.isInteger(windowDays)||windowDays<0||windowDays>90)return [];
 const ids=new Map<string,number>();
 for(const r of rows)if(typeof r.id==='string'&&r.id)ids.set(r.id,(ids.get(r.id)||0)+1);
 const result:FinancialDueAlert[]=[];
 for(const r of rows){
  if(typeof r.id!=='string'||!r.id||ids.get(r.id)!==1||r.status!=='pendente'||(r.tipo!=='receita'&&r.tipo!=='despesa')||!day(r.data_competencia)||r.data_competencia>today||!day(r.data_vencimento)||r.data_vencimento<r.data_competencia)continue;
  if(typeof r.valor!=='number'&&(typeof r.valor!=='string'||!/^\d+(\.\d{1,2})?$/.test(r.valor.trim())))continue;
  const v=Number(r.valor),cents=Math.round(v*100),days=(Date.parse(r.data_vencimento+'T00:00:00Z')-Date.parse(today+'T00:00:00Z'))/86400000;
  if(!Number.isSafeInteger(cents)||cents<=0||Math.abs(v*100-cents)>1e-6||days>windowDays)continue;
  result.push({id:r.id,kind:r.tipo,description:String(r.descricao||'Lançamento'),due:r.data_vencimento,days,cents});
 }
 return result.sort((a,b)=>a.days-b.days||a.id.localeCompare(b.id));
}
