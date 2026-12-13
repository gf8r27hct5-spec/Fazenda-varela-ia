'use server';
import {farmContext} from '@/lib/farm';
import {revalidatePath} from 'next/cache';
import {redirect} from 'next/navigation';
const uuid=(s:string)=>/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);
const str=(f:FormData,k:string)=>{const v=f.get(k);return typeof v==='string'?v.trim():'';};
const date=(s:string)=>/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s+'T12:00:00Z'))&&new Date(s+'T12:00:00Z').toISOString().slice(0,10)===s;
const back=(status:string)=>redirect('/painel/financeiro/conferir?operacao='+status);
function enabled(){return process.env.SETTLEMENT_REVIEW_ENABLED==='true'&&process.env.SETTLEMENT_WRITE_ENABLED==='true';}
function finish(){for(const p of ['/painel','/painel/financeiro','/painel/financeiro/conferir','/painel/alertas','/painel/auditoria'])revalidatePath(p);return back('confirmada');}
export async function registerInstallment(form:FormData){
 if(!enabled())return back('indisponivel');
 const {db,farm,user}=await farmContext();
 if(farm.proprietario_id!==user.id)return back('indisponivel');
 const t=str(form,'transacao'),o=str(form,'operacao'),d=str(form,'data'),v=str(form,'valor'),e=str(form,'saldo');
 if(!uuid(t)||!uuid(o)||!date(d)||!/^\d{1,8}(?:[.,]\d{1,2})?$/.test(v)||!/^\d{1,11}$/.test(e)||str(form,'confirmacao')!=='sim')return back('invalida');
 const cents=Math.round(Number(v.replace(',','.'))*100),expected=Number(e);
 if(!Number.isSafeInteger(cents)||cents<1||cents>expected||expected>10000000000)return back('invalida');
 const {data,error}=await db.rpc('registrar_parcela_gerencial',{f:farm.id,t,o,cents,expected,d});
 if(error||data!==o)return back('conflito');
 return finish();
}
export async function reverseInstallment(form:FormData){
 if(!enabled())return back('indisponivel');
 const {db,farm,user}=await farmContext();
 if(farm.proprietario_id!==user.id)return back('indisponivel');
 const p=str(form,'pagamento'),o=str(form,'operacao'),d=str(form,'data'),reason=str(form,'motivo');
 if(!uuid(p)||!uuid(o)||!date(d)||reason.length<5||reason.length>300||str(form,'confirmacao')!=='sim')return back('invalida');
 const {data,error}=await db.rpc('estornar_parcela_gerencial',{f:farm.id,p,o,d,reason});
 if(error||data!==o)return back('conflito');
 return finish();
}
