import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
export const dynamic='force-dynamic';
const safe=(value:unknown)=>{let text=String(value??'');if(/^[\s\u0000-\u001f]*[=+@-]/.test(text)||/^[\t\r\n]/.test(text))text="'"+text;return '"'+text.replaceAll('"','""')+'"';};
export async function GET(request:NextRequest){
 const db=await createClient(),{data:{user}}=await db.auth.getUser();
 if(!user)return NextResponse.json({error:'Entre novamente.'},{status:401});
 const {data:farm,error:farmError}=await db.from('fazendas').select('id').eq('proprietario_id',user.id).order('criado_em').limit(1).maybeSingle();
 if(farmError||!farm)return NextResponse.json({error:'Fazenda indisponível.'},{status:403});
 const month=request.nextUrl.searchParams.get('mes')||'',center=request.nextUrl.searchParams.get('centro')||'geral';
 if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)||month.slice(0,4)<'1900'||month.slice(0,4)>'9998')return NextResponse.json({error:'Mês inválido.'},{status:400});
 const [y,m]=month.split('-').map(Number),start=month+'-01',end=new Date(Date.UTC(y,m,1)).toISOString().slice(0,10);
 const {data:centers,error:ce}=await db.from('centros_custo').select('id,nome').eq('fazenda_id',farm.id);
 if(ce)return NextResponse.json({error:'Não foi possível carregar os centros.'},{status:503});
 const names=new Map((centers||[]).map(c=>[c.id,c.nome]));
 if(center!=='geral'&&center!=='sem-centro'&&!names.has(center))return NextResponse.json({error:'Centro inválido.'},{status:400});
 const csv=[['Competência','Tipo','Categoria','Descrição','Centro de custo','Fornecedor/cliente','Valor (R$)','Situação','Vencimento','Pagamento','Origem','Destino do custo da venda'].map(safe).join(';')];
 for(let offset=0;;offset+=500){
  const {data,error}=await db.from('transacoes').select('id,data_competencia,tipo,categoria,descricao,centro_custo_id,fornecedor_cliente,valor,status,data_vencimento,data_pagamento,origem,destino_custo_venda,aquisicao_animal').eq('fazenda_id',farm.id).neq('status','cancelado').gte('data_competencia',start).lt('data_competencia',end).order('data_competencia').order('id').range(offset,offset+499);
  if(error)return NextResponse.json({error:'Não foi possível exportar os registros.'},{status:503});
  for(const row of data||[]){if(center!=='geral'&&(center==='sem-centro'?names.has(row.centro_custo_id):row.centro_custo_id!==center))continue;
   csv.push([row.data_competencia,row.tipo,row.categoria,row.descricao,names.get(row.centro_custo_id)||'Sem centro identificado',row.fornecedor_cliente,Number(row.valor).toFixed(2).replace('.',','),row.status,row.data_vencimento,row.data_pagamento,row.origem,row.tipo!=='despesa'?'':row.aquisicao_animal||row.origem==='saida'?'Custo direto de aquisição/saída':row.destino_custo_venda].map(safe).join(';'));
  }
  if(!data||data.length<500)break;
 }
 return new NextResponse('\uFEFF'+csv.join('\r\n'),{headers:{'Content-Type':'text/csv; charset=utf-8','Content-Disposition':'attachment; filename="financeiro-'+month+'.csv"','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
}
