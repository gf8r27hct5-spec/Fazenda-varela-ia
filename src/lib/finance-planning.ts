// Monthly obligations: calendar arithmetic, not a payroll/tax calculator.
export function recurringDates(first:string,count:number):string[]{
 if(!/^\d{4}-\d{2}-\d{2}$/.test(first)||!Number.isInteger(count)||count<1||count>12)return [];
 const d=new Date(first+'T12:00:00Z');if(!Number.isFinite(d.getTime())||d.toISOString().slice(0,10)!==first)return [];
 const year=d.getUTCFullYear(),month=d.getUTCMonth(),day=d.getUTCDate();if(year<1900||year>9998)return [];
 return Array.from({length:count},(_,i)=>{const last=new Date(Date.UTC(year,month+i+1,0)).getUTCDate();return new Date(Date.UTC(year,month+i,Math.min(day,last),12)).toISOString().slice(0,10)});
}
export function recurringKey(description:string,center:string,month:string){return JSON.stringify([description.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim().replace(/\s+/g,' '),center||'geral',month]);}
type Entry={tipo?:unknown;status?:unknown;valor?:unknown;data_vencimento?:unknown};
export function forecastObligations(entries:Entry[],firstMonth:string,count=12){
 if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(firstMonth))return [];
 const keys=recurringDates(firstMonth+'-01',count).map(x=>x.slice(0,7));
 return keys.map(month=>{let pay=0,receive=0;for(const row of entries){if(row.status!=='pendente'||typeof row.data_vencimento!=='string'||!row.data_vencimento.startsWith(month+'-'))continue;const amount=Math.round(Number(row.valor)*100);if(!Number.isSafeInteger(amount)||amount<0)continue;if(row.tipo==='despesa')pay+=amount;else if(row.tipo==='receita')receive+=amount;}return {month,pay,receive,net:receive-pay};});
}
