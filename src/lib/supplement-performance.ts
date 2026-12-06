type Row=Record<string,unknown>;
const day=(v:string)=>/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+'T00:00:00Z'))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;
export function performance(start:string,end:string,weights:Row[],consumption:Row[],confirmed:boolean){
 if(!day(start)||!day(end)||end<=start)return null;
 const days=(Date.parse(end)-Date.parse(start))/86400000;if(days>3650)return null;
 function index(date:string){const m=new Map<string,number>(),ambiguous=new Set<string>();for(const w of weights){if(w.data_pesagem!==date||!w.animal_id)continue;const id=String(w.animal_id),v=Number(w.peso_kg);if(m.has(id)||ambiguous.has(id)){m.delete(id);ambiguous.add(id);continue;}if(w.peso_kg==null||!Number.isFinite(v)||v<=0){ambiguous.add(id);continue;}m.set(id,v);}return {m,ambiguous};}
 const a=index(start),b=index(end),pairs=[...a.m].filter(([id])=>b.m.has(id)).map(([id,v])=>({id,gain:b.m.get(id)!-v}));
 const gain=pairs.length?pairs.reduce((s,p)=>s+p.gain,0):null;
 const rows=consumption.filter(r=>String(r.data_consumo)>=start&&String(r.data_consumo)<end);
 const dates=new Set(rows.map(r=>String(r.data_consumo))),validRows=rows.every(r=>day(String(r.data_consumo))&&r.quantidade_kg!=null&&Number.isFinite(Number(r.quantidade_kg))&&Number(r.quantidade_kg)>0);
 const costKnown=rows.length>0&&rows.every(r=>r.custo_total!=null&&Number.isFinite(Number(r.custo_total))&&Number(r.custo_total)>=0);
 const cost=costKnown?rows.reduce((s,r)=>s+Math.round(Number(r.custo_total)*100),0)/100:null;
 const fullPairs=pairs.length>0&&pairs.length===a.m.size&&pairs.length===b.m.size&&!a.ambiguous.size&&!b.ambiguous.size;
 const fullDays=validRows&&dates.size===days&&rows.length===days&&rows.every(r=>Number(r.cabecas)===pairs.length);
 const comparable=confirmed&&fullPairs&&fullDays&&costKnown&&gain!==null&&gain>0;
 return {days,initialHeads:a.m.size,finalHeads:b.m.size,pairedHeads:pairs.length,gain,gmd:gain===null?null:gain/(pairs.length*days),kg:validRows?rows.reduce((s,r)=>s+Number(r.quantidade_kg),0):null,cost,registeredDays:dates.size,fullPairs,fullDays,costKnown,comparable,costPerKgGain:comparable?cost!/gain!:null};
}
