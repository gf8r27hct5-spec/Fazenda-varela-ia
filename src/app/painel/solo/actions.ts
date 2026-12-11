'use server';
import {farmContext} from '@/lib/farm';
import {soilAnalytes,validSoilResult,type SoilAnalyte,type SoilResult} from '@/lib/soil-analysis';
import {redirect} from 'next/navigation';
import {revalidatePath} from 'next/cache';
export async function recordSoil(form:FormData){
 const {db,farm}=await farmContext(),t=(k:string)=>String(form.get(k)??'').trim(),uuid=(s:string)=>/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);
 const id=t('id'),area=t('piquete_id'),start=Number(t('inicio')),end=Number(t('fim')),dates=['coleta','entrada_lab','emissao'].map(k=>t(k)||null);
 const results:SoilResult[]=[];
 for(const analyte of Object.keys(soilAnalytes) as SoilAnalyte[]){const status=t(analyte+'_status');if(!status)continue;const raw=t(analyte+'_value');const item={analyte,unit:t(analyte+'_unit'),method:t(analyte+'_method'),status:status as SoilResult['status'],value:raw===''?null:Number(raw)};if(!validSoilResult(item)||item.method.length>150)redirect('/painel/solo?erro=1');results.push(item);}
 if(!uuid(id)||!uuid(area)||!t('laboratorio')||t('laboratorio').length>200||!t('amostra')||t('amostra').length>150||!t('cultura')||t('cultura').length>120||!t('inicio')||!t('fim')||!Number.isFinite(start)||!Number.isFinite(end)||start<0||end<=start||end>300||!dates.some(Boolean)||dates.some(d=>d&&!/^\d{4}-\d{2}-\d{2}$/.test(d))||!results.length||t('confirmacao')!=='sim')redirect('/painel/solo?erro=1');
 const owned=await db.from('piquetes').select('id').eq('fazenda_id',farm.id).eq('id',area).maybeSingle();if(owned.error||!owned.data)redirect('/painel/solo?erro=1');
 const {error}=await db.from('analises_solo').insert({id,fazenda_id:farm.id,piquete_id:area,laboratorio:t('laboratorio'),amostra:t('amostra'),cultura:t('cultura'),profundidade_inicio:start,profundidade_fim:end,coleta:dates[0],entrada_lab:dates[1],emissao:dates[2],resultados:results});
 if(error)redirect('/painel/solo?erro=1');revalidatePath('/painel/solo');redirect('/painel/solo?salvo=1');
}
