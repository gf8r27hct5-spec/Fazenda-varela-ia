type Row=Record<string,unknown>;
const num=(v:unknown)=>v===null||v===undefined||String(v).trim()===''?NaN:Number(v);
const iso=(v:unknown)=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+'T00:00:00Z'))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;
const days=(a:string,b:string)=>(Date.parse(b)-Date.parse(a))/86400000;
export type AnimalObservation={id:string;label:string;lotId:string;weight:number|null;weightDate:string|null;recent:boolean;gmd:number|null;start:string|null;purchase:number|null};
export function observations(animals:Row[],weights:Row[],today:string):AnimalObservation[]{
 if(!iso(today))return [];
 const byAnimal=new Map<string,Map<string,number[]>>();
 for(const w of weights){
  if(typeof w.animal_id!=='string'||!iso(w.data_pesagem)||String(w.data_pesagem)>today)continue;
  const id=w.animal_id,date=String(w.data_pesagem),map=byAnimal.get(id)||new Map<string,number[]>();
  map.set(date,[...(map.get(date)||[]),num(w.peso_kg)]);byAnimal.set(id,map);
 }
 return animals.filter(a=>a.status==='ativo'&&a.sistema==='corte'&&typeof a.id==='string').map(a=>{
  const id=String(a.id),map=byAnimal.get(id)||new Map<string,number[]>();
  const entries=[...map.entries()].filter(([d])=>!iso(a.data_entrada)||d>=String(a.data_entrada)).sort((a,b)=>b[0].localeCompare(a[0]));
  // Reject ambiguous latest or previous measurement instead of choosing an arbitrary duplicate.
  const valid=(e:[string,number[]]|undefined)=>!!e&&e[1].length===1&&Number.isFinite(e[1][0])&&e[1][0]>0&&e[1][0]<=2000;
  const last=entries[0],prev=entries[1],weight=valid(last)?last[1][0]:null,recent=weight!==null&&days(last[0],today)<=30;
  const interval=valid(last)&&valid(prev)?days(prev[0],last[0]):0;
  const gmd=recent&&interval>=7&&interval<=120?(last[1][0]-prev[1][0])/interval:null;
  const purchase=num(a.valor_compra);
  return {id,label:String(a.identificacao||a.nome||'Animal'),lotId:String(a.lote_id||''),weight,weightDate:weight!==null?last[0]:null,recent,gmd,start:gmd!==null?prev[0]:null,purchase:Number.isFinite(purchase)&&purchase>=0?purchase:null};
 });
}
export function summarize(rows:AnimalObservation[]){
 const recent=rows.filter(x=>x.recent&&x.weight!==null),paired=recent.filter(x=>x.gmd!==null),purchases=rows.filter(x=>x.purchase!==null);
 const avg=(a:number[])=>a.length?a.reduce((n,x)=>n+x,0)/a.length:null;
 return {heads:rows.length,weighed:recent.length,paired:paired.length,weight:avg(recent.map(x=>x.weight!)),gmd:avg(paired.map(x=>x.gmd!)),oldest:recent.map(x=>x.weightDate!).sort()[0]??null,newest:recent.map(x=>x.weightDate!).sort().at(-1)??null,purchase:purchases.length===rows.length?avg(purchases.map(x=>x.purchase!)):null,purchaseKnown:purchases.length};
}
export type Strategy={gmd:number;cost:number;laterGmd:number;laterCost:number;changeDay:number;setup:number};
export type ForecastInput={weight:number;heads:number;priceNow:number;priceLater:number;mode:'kg'|'arroba';yieldPct:number;saleFee:number;freight:number;capitalPct:number;fixedDaily:number;pastCost:number|null;maxWeight:number;horizon:number;strategy:Strategy};
export const standardHorizons=[0,15,30,45,60,90,120,150,180,200];
export function forecast(s:ForecastInput){
 const {weight,heads,priceNow,priceLater,mode,yieldPct,saleFee,freight,capitalPct,fixedDaily,pastCost,maxWeight,horizon,strategy:t}=s;
 if(![weight,heads,priceNow,priceLater,yieldPct,saleFee,freight,capitalPct,fixedDaily,maxWeight,horizon,t.gmd,t.cost,t.laterGmd,t.laterCost,t.changeDay,t.setup].every(Number.isFinite)||!['kg','arroba'].includes(mode)||weight<=0||weight>2000||!Number.isInteger(heads)||heads<1||heads>100000||priceNow<=0||priceLater<=0||priceNow>100000||priceLater>100000||yieldPct<=0||yieldPct>100||saleFee<0||saleFee>=100||freight<0||freight>100000||capitalPct<0||capitalPct>100||fixedDaily<0||fixedDaily>100000||pastCost!==null&&(!Number.isFinite(pastCost)||pastCost<0||pastCost>1e9)||maxWeight<weight||maxWeight>2000||!Number.isInteger(horizon)||horizon<1||horizon>365||!Number.isInteger(t.changeDay)||t.changeDay<1||t.changeDay>365||[t.gmd,t.laterGmd].some(x=>x< -2||x>3)||[t.cost,t.laterCost,t.setup].some(x=>x<0||x>100000))return null;
 const factor=(mode==='kg'?1:yieldPct/100/15)*(1-saleFee/100);
 const nowNet=weight*priceNow*factor-freight;if(nowNet<=0)return null;
 const opportunityDay=nowNet*capitalPct/100/365;
 const rows=[{day:0,weight,net:nowNet,avoidable:0,opportunity:0,incremental:0,cycleMargin:pastCost===null?null:nowNet-pastCost,fixed:0}];
 let w=weight,c=0;
 for(let day=1;day<=horizon;day++){
  const later=day>t.changeDay;w+=later?t.laterGmd:t.gmd;c+=later?t.laterCost:t.cost;
  if(w<=0||w>maxWeight)break;
  const net=w*priceLater*factor-freight,avoidable=c+t.setup,opportunity=opportunityDay*day,fixed=fixedDaily*day;
  rows.push({day,weight:w,net,avoidable,opportunity,incremental:net-nowNet-avoidable-opportunity,cycleMargin:pastCost===null?null:net-pastCost-avoidable-fixed-opportunity,fixed});
 }
 const best=rows.reduce((b,r)=>r.incremental>b.incremental+1e-8?r:b);
 const after=rows.find(r=>r.day>best.day&&r.incremental<best.incremental-1e-8)??null;
 const loss=rows.find(r=>r.day>best.day&&r.incremental< -1e-8)??null;
 const totalLoss=pastCost===null?null:rows.find(r=>r.day>best.day&&r.cycleMargin!==null&&r.cycleMargin< -1e-8)??null;
 const currentLoss=pastCost!==null&&rows[0].cycleMargin!< -1e-8;
 const checkpoints=rows.filter(r=>standardHorizons.includes(r.day)||r.day===horizon||r.day===rows.at(-1)!.day);
 return {rows,checkpoints,best,after,loss,totalLoss,currentLoss,nowNet,opportunityDay,minGmd:(t.cost+opportunityDay)/(factor*priceLater),maxDailyCost:t.gmd*factor*priceLater-opportunityDay,limited:rows.length-1<horizon};
}

export type AccruedReference={animalId:string;purchase:number|null;operating:number|null;categories:number;start:string;end:string;review:boolean};
export function accruedReference(animal:Row,ref:{animalId:string;amounts:Record<string,unknown>;start:string;end:string;historicalFrom:string|null;review:boolean}|undefined,today:string):AccruedReference{
 const start=String(animal.data_entrada??''),purchase=num(animal.valor_compra);
 const validPurchase=Number.isFinite(purchase)&&purchase>=0?purchase:null;
 const values=Object.values(ref?.amounts??{});
 const valid=!!ref&&ref.animalId===String(animal.id)&&!ref.review&&iso(start)&&iso(today)&&ref.start===start&&ref.end===today&&ref.historicalFrom!==null&&Number.isFinite(Date.parse(ref.historicalFrom))&&Date.parse(ref.historicalFrom)<=Date.parse(start+'T00:00:00-03:00')&&values.length>0&&values.every(v=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0);
 const sum=valid?values.reduce<number>((a,v)=>a+Number(v),0):null;
 return {animalId:String(animal.id),purchase:validPurchase,operating:sum!==null&&Number.isSafeInteger(sum)?sum/100:null,categories:valid?values.length:0,start,end:today,review:!valid};
}
export function summarizeAccrued(rows:AccruedReference[]){
 const covered=rows.filter(r=>!r.review&&r.purchase!==null&&r.operating!==null);
 const purchaseKnown=rows.filter(r=>r.purchase!==null);
 return {heads:rows.length,covered:covered.length,purchase:purchaseKnown.length===rows.length&&rows.length?rows.reduce((n,r)=>n+r.purchase!,0):null,operating:covered.length===rows.length&&rows.length?covered.reduce((n,r)=>n+r.operating!,0):null,subtotal:covered.length===rows.length&&rows.length?covered.reduce((n,r)=>n+r.purchase!+r.operating!,0)/rows.length:null,categories:covered.length?Math.min(...covered.map(r=>r.categories)):0};
}
