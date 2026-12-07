'use server';
import { farmContext } from '@/lib/farm';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
const uuid=(v:string)=>/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
export async function recordFertilizer(form:FormData){
 const {db,farm}=await farmContext();
 const text=(k:string)=>String(form.get(k)||'').trim(),num=(k:string)=>text(k)===''?null:Number(text(k));
 const id=text('id'),p=text('piquete_id'),tx=text('transacao_id'),day=text('data_aplicacao'),product=text('produto'),method=text('metodo'),unit=text('unidade'),notes=text('observacoes');
 const area=num('area_ha'),dose=num('dose'),density=num('densidade'),n=num('n_pct'),ph=num('p_pct'),k=num('k_pct'),estimate=num('custo_estimado'),allocated=num('valor_atribuido');
 const today=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Belem',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 if(!uuid(id)||!uuid(p)||(tx&&!uuid(tx))||!/^\d{4}-\d{2}-\d{2}$/.test(day)||day>today||!product||product.length>120||notes.length>1000||!['granulado','foliar','outro'].includes(method)||!['kg','L'].includes(unit)||area===null||dose===null||area<=0||dose<=0||[area,dose,density,n,ph,k,estimate,allocated].some(v=>v!==null&&(!Number.isFinite(v)||v<0))||text('confirmacao')!=='sim'||(tx?allocated===null||allocated<=0||estimate!==null:allocated!==null))redirect('/painel/adubacao?erro=campos#historico');
 const {error}=await db.from('aplicacoes_adubacao').insert({id,fazenda_id:farm.id,piquete_id:p,data_aplicacao:day,produto:product,metodo:method,area_ha:area,dose,unidade:unit,densidade:density,n_pct:n,p_pct:ph,k_pct:k,custo_estimado:estimate,transacao_id:tx||null,valor_atribuido:allocated,observacoes:notes||null});
 if(error)redirect('/painel/adubacao?erro='+ (error.code==='23505'?'duplicado':error.message.includes('saldo disponível')?'saldo':error.message.includes('Área de aplicação')?'area':'registro')+'#historico');
 revalidatePath('/painel/adubacao');redirect('/painel/adubacao?salvo=1#historico');
}

export async function saveFertilizerPlan(form:FormData){
 const {db,farm}=await farmContext(), t=(k:string)=>String(form.get(k)??'').trim(), n=(k:string)=>t(k)===''?NaN:Number(t(k));
 const id=t('id'),piquete_id=t('piquete_id'),produto=t('produto'),area_ha=n('area_ha'),dose_kg_ha=n('dose'),preco_kg=n('preco'),primeira_pct=n('split'),primeira_data=t('primeira'),segunda_data=t('segunda');
 if(!uuid(id)||!uuid(piquete_id)||!produto||produto.length>120||![area_ha,dose_kg_ha,preco_kg,primeira_pct].every(Number.isFinite)||area_ha<=0||dose_kg_ha<=0||preco_kg<0||primeira_pct<0||primeira_pct>100||!/^\d{4}-\d{2}-\d{2}$/.test(primeira_data)||!/^\d{4}-\d{2}-\d{2}$/.test(segunda_data)||segunda_data<primeira_data||t('confirmacao')!=='sim')redirect('/painel/adubacao?plano=erro#planos');
 const {error}=await db.from('planos_adubacao').insert({id,fazenda_id:farm.id,piquete_id,produto,area_ha,dose_kg_ha,preco_kg,primeira_pct,primeira_data,segunda_data});
 revalidatePath('/painel/adubacao');redirect('/painel/adubacao?plano='+ (error?'erro':'salvo')+'#planos');
}
