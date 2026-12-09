import {performance} from './supplement-performance';
type Row=Record<string,unknown>;
const s=(v:unknown)=>typeof v==='string'?v:'';
const n=(v:unknown)=>typeof v==='number'||typeof v==='string'&&v.trim()!==''?Number(v):NaN;
const day=(v:string)=>/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+'T00:00:00Z'))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;
export function planCovers(p:Row,start:string,end:string){
 const begins=s(p.inicio),days=n(p.dias);
 return day(start)&&day(end)&&end>start&&day(begins)&&Number.isInteger(days)&&days>0&&days<=3650&&start>=begins&&Date.parse(end)<=Date.parse(begins)+days*86400000;
}
export function feedingEconomics(farm:string,start:string,end:string,plans:[Row,Row],weights:Row[],consumption:Row[],confirmed:boolean,price:number|null){
 if(!day(start)||!day(end)||end<=start||!plans.every(p=>p.fazenda_id===farm&&s(p.id)&&s(p.lote_id)&&planCovers(p,start,end))||plans[0].id===plans[1].id||plans[0].lote_id===plans[1].lote_id||price!==null&&(!Number.isFinite(price)||price<=0||price>100000))return null;
 const ids=new Set(plans.map(p=>s(p.lote_id)));
 const ww=weights.filter(w=>w.fazenda_id===farm&&ids.has(s(w.lote_id))&&(w.data_pesagem===start||w.data_pesagem===end));
 const cc=consumption.filter(c=>c.fazenda_id===farm&&ids.has(s(c.lote_id))&&s(c.data_consumo)>=start&&s(c.data_consumo)<end);
 const animals=new Map<string,string>(),overlap=new Set<string>();
 for(const w of ww){const a=s(w.animal_id),l=s(w.lote_id);if(!a)continue;if(animals.has(a)&&animals.get(a)!==l)overlap.add(a);animals.set(a,l)}
 const results=plans.map(p=>{
  const id=s(p.id),lot=s(p.lote_id),w=ww.filter(x=>x.lote_id===lot),all=cc.filter(x=>x.lote_id===lot),selected=all.filter(x=>x.plano_id===id);
  const measured=performance(start,end,w,selected,confirmed);
  if(!measured)return null;
  const seen=new Set<string>(),keys=new Set<string>();
  const valid=all.length>0&&all.every(c=>{
   const rid=s(c.id),stock=s(c.estoque_id),d=s(c.data_consumo),key=JSON.stringify([stock,d]),qty=n(c.quantidade_kg),cost=n(c.custo_total);
   if(!rid||!stock||!day(d)||seen.has(rid)||keys.has(key)||!Number.isFinite(qty)||qty<=0||!Number.isFinite(cost)||cost<0||!Number.isSafeInteger(Math.round(cost*100))||n(c.cabecas)!==measured.pairedHeads)return false;
   seen.add(rid);keys.add(key);return true;
  });
  const totalKnown=all.length>0&&all.every(c=>Number.isFinite(n(c.custo_total))&&n(c.custo_total)>=0&&Number.isSafeInteger(Math.round(n(c.custo_total)*100)));
  const cost=totalKnown?all.reduce((sum,c)=>sum+Math.round(n(c.custo_total)*100),0)/100:null;
  const eligible=measured.comparable&&valid&&!overlap.size&&cost!==null;
  const animalDays=measured.days*measured.pairedHeads;
  const perHeadDay=eligible?cost!/animalDays:null;
  const gainValue=eligible&&price!==null?measured.gmd!*price:null;
  return {id,lot,measured,records:all.length,allCost:cost,eligible,perHeadDay,perKgGain:eligible?cost!/measured.gain!:null,gainValuePerHeadDay:gainValue,contributionPerHeadDay:gainValue!==null&&perHeadDay!==null?gainValue-perHeadDay:null};
 });
 const [a,b]=results;if(!a||!b)return null;
 const comparable=a.eligible&&b.eligible;
 const deltaGmd=comparable?b.measured.gmd!-a.measured.gmd!:null,deltaCost=comparable?b.perHeadDay!-a.perHeadDay!:null;
 const difference=comparable&&price!==null?b.contributionPerHeadDay!-a.contributionPerHeadDay!:null;
 return {a,b,comparable,overlappingAnimals:overlap.size,deltaGmd,deltaCost,difference,breakEvenPrice:deltaGmd!==null&&deltaCost!==null&&deltaGmd>0&&deltaCost>0?deltaCost/deltaGmd:null};
}
