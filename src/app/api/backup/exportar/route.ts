import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createHash } from 'node:crypto';
import {verifyBackupData} from '@/lib/backup-manifest';
export const runtime='nodejs';
export const dynamic='force-dynamic';
const headers={'Cache-Control':'private, no-store, max-age=0','X-Content-Type-Options':'nosniff'};
export async function GET(){
 const db=await createClient(),{data:{user},error:authError}=await db.auth.getUser();
 if(authError||!user)return NextResponse.json({error:'Autenticação obrigatória.'},{status:401,headers});
 const {data:farm,error:farmError}=await db.from('fazendas').select('id').eq('proprietario_id',user.id).order('criado_em').limit(1).maybeSingle();
 if(farmError||!farm)return NextResponse.json({error:'Fazenda indisponível.'},{status:403,headers});
 const v2=process.env.BACKUP_LOGICAL_V2_ENABLED==='true';
 const {data,error}=await db.rpc(v2?'exportar_dados_fazenda_v2':'exportar_dados_fazenda',{p_fazenda:farm.id});
 if(error||!data)return NextResponse.json({error:'Não foi possível exportar os dados.'},{status:503,headers});
 if(v2){try{verifyBackupData(data,farm.id);}catch{return NextResponse.json({error:'Cópia incompleta ou inconsistente. Nenhum arquivo foi disponibilizado.'},{status:503,headers});}}
 const payload=JSON.stringify(data);
 const envelope={sha256:createHash('sha256').update(payload).digest('hex'),payload};
 return new NextResponse(JSON.stringify(envelope,null,2),{headers:{...headers,'Content-Type':'application/json; charset=utf-8','Content-Disposition':'attachment; filename="fazenda-varela-dados-'+new Date().toISOString().slice(0,10)+'.json"'}});
}
