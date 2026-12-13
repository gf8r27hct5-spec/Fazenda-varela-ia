import {NextRequest,NextResponse} from 'next/server';
import {createClient} from '@/lib/supabase/server';
import {settlementProjection} from '@/lib/settlement-projection';
import {settlementCsv} from '@/lib/settlement-csv';
export const dynamic='force-dynamic';
const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'};
const fail=(error:string,status:number)=>NextResponse.json({error},{status,headers});
export async function GET(req:NextRequest){
 if(process.env.SETTLEMENT_REVIEW_ENABLED!=='true')return fail('Conferência indisponível.',503);
 const db=await createClient(),{data:{user},error:authError}=await db.auth.getUser();
 if(authError||!user)return fail('Autenticação obrigatória.',401);
 const {data:farm,error:farmError}=await db.from('fazendas').select('id').eq('proprietario_id',user.id).order('criado_em').limit(1).maybeSingle();
 if(farmError||!farm)return fail('Fazenda indisponível.',403);
 const p=req.nextUrl.searchParams,month=p.get('mes')||'',mode=p.get('modo'),center=p.get('centro')||'geral';
 if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)||month.slice(0,4)<'1900'||month.slice(0,4)>'9998'||(mode!=='caixa'&&mode!=='abertos'))return fail('Critérios inválidos.',400);
 const {data,error}=await db.rpc('conferir_saldos_financeiros',{p_fazenda:farm.id});
 if(error||!data||!['entries','payments','reversals','centers'].every(k=>Array.isArray(data[k])))return fail('Não foi possível conferir os saldos.',503);
 try{
 const [y,m]=month.split('-').map(Number),end=new Date(Date.UTC(y,m,0)).toISOString().slice(0,10);
 const ledger=settlementProjection(data.entries,data.payments,data.reversals);
 const centers=data.centers.map((c:Record<string,unknown>)=>({id:String(c.id),nome:String(c.nome)}));
 const csv=settlementCsv(ledger,mode,month+'-01',end,center,centers);
 return new NextResponse(csv,{headers:{...headers,'Content-Type':'text/csv; charset=utf-8','Content-Disposition':'attachment; filename="financeiro-'+(mode==='caixa'?'caixa-'+month:'saldos-atuais')+'.csv"'}});
 }catch{return fail('Dados ou critérios inconsistentes. Nenhum arquivo foi disponibilizado.',422);}
}
