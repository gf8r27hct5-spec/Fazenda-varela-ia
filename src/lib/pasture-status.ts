export type Paddock={id:string;area_ha:number;descanso_meta_dias:number;ocupacao_meta_dias:number;ativo:boolean};
export type Occupation={id:string;piquete_id:string;lote_id:string;entrada:string;saida:string|null;cabecas:number};
const elapsed=(a:string,b:string)=>Math.max(0,Math.round((Date.parse(b+'T12:00:00Z')-Date.parse(a+'T12:00:00Z'))/86400000));
export function paddockStatus(p:Paddock,history:Occupation[],today:string){
 const own=history.filter(x=>x.piquete_id===p.id&&x.entrada<=today).sort((a,b)=>b.entrada.localeCompare(a.entrada));
 const open=own.find(x=>!x.saida||x.saida>today);
 const last=own.filter(x=>x.saida&&x.saida<=today).sort((a,b)=>b.saida!.localeCompare(a.saida!))[0];
 if(open){const days=elapsed(open.entrada,today);return {status:'ocupado' as const,days,remaining:Math.max(0,p.ocupacao_meta_dias-days),due:days>=p.ocupacao_meta_dias,heads:open.cabecas,density:Number(p.area_ha)>0?open.cabecas/Number(p.area_ha):null,lot:open.lote_id}}
 if(!last)return {status:'sem-historico' as const,days:null,remaining:null,due:false,heads:0,density:null,lot:null};
 const days=elapsed(last.saida!,today);return {status:days>=p.descanso_meta_dias?'descanso-cumprido' as const:'descansando' as const,days,remaining:Math.max(0,p.descanso_meta_dias-days),due:false,heads:0,density:null,lot:null};
}
