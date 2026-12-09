import {closingMetrics,latestClosings,moneyCents,costFields,type CostField} from './recria-closing';
type Row=Record<string,unknown>;
const day=(v:unknown):v is string=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+'T00:00:00Z'))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;
const sameNumber=(a:unknown,b:unknown)=>a==null&&b==null||a!=null&&b!=null&&Number.isFinite(Number(a))&&Number(a)===Number(b);
export function closedLotEconomics(farm:string,lot:string,start:string,end:string,exits:Row[],closings:Row[],animals:Row[]){
 if(!farm||!lot||!day(start)||!day(end)||start>=end)return null;
 const all=exits.filter(e=>e.fazenda_id===farm&&e.lote_id===lot&&['venda','abate','morte'].includes(String(e.tipo)));
 if(all.some(e=>!day(e.data_saida)))return null;
 const selected=all.filter(e=>String(e.data_saida)>=start&&String(e.data_saida)<end);
 if(selected.some(e=>typeof e.id!=='string'||!e.id||typeof e.animal_id!=='string'||!e.animal_id)||new Set(selected.map(e=>e.id)).size!==selected.length||new Set(selected.map(e=>e.animal_id)).size!==selected.length)return null;
 const ids=new Set(selected.map(e=>e.id)),history=closings.filter(c=>c.fazenda_id===farm&&ids.has(c.saida_id));
 const latest=latestClosings(history);
 if(!latest)return null;
 const byExit=new Map(latest.map(c=>[c.saida_id,c])),byAnimal=new Map<unknown,Row>(),duplicates=new Set<unknown>();
 for(const a of animals){if(a.fazenda_id!==farm)continue;if(byAnimal.has(a.id))duplicates.add(a.id);byAnimal.set(a.id,a)}
 const categories=Object.fromEntries(costFields.map(k=>[k,0])) as Record<CostField,number>;
 let purchase=0,revenue=0,sale=0,operating=0,confirmed=0,missing=0,stale=0,gain=0,weights=0,animalDays=0,daysKnown=0;
 for(const e of selected){
  const c=byExit.get(e.id);
  if(!c){missing++;continue}
  const a=byAnimal.get(e.animal_id),m=closingMetrics(c);
  const freight=moneyCents(e.frete),other=moneyCents(e.outras_despesas);
  if(!a||duplicates.has(e.animal_id)||!m||a.sistema!=='corte'||a.status!==(e.tipo==='venda'?'vendido':e.tipo==='abate'?'abatido':'morto')||c.animal_id!==e.animal_id||c.lote_id!==e.lote_id||c.data_saida!==e.data_saida||c.data_entrada!==a.data_entrada||!sameNumber(c.peso_entrada,a.peso_entrada)||!sameNumber(c.peso_final,e.peso_final)||m.purchase!==moneyCents(a.valor_compra)||m.revenue!==moneyCents(e.valor_venda)||freight===null||other===null||m.sale!==freight+other){stale++;continue}
  confirmed++;purchase+=m.purchase;revenue+=m.revenue;sale+=m.sale;operating+=m.operating;
  for(const k of costFields)categories[k]+=moneyCents(c[k])!;
  if(m.gain!==null){gain+=m.gain;weights++}
  if(m.days!==null&&m.days>0){animalDays+=m.days;daysKnown++}
 }
 const total=purchase+sale+operating,profit=revenue-total;
 if(![purchase,revenue,sale,operating,total,profit,...Object.values(categories)].every(Number.isSafeInteger)||!Number.isFinite(gain))return null;
 const complete=selected.length>0&&missing===0&&stale===0&&confirmed===selected.length;
 const subset=confirmed?{purchase,revenue,sale,operating,total,profit,categories,margin:revenue>0?profit/revenue*100:null,roi:total>0?profit/total*100:null,perHead:profit/confirmed,gain:weights===confirmed?gain:null,operatingPerKg:weights===confirmed&&gain>0?operating/100/gain:null,operatingPerHeadDay:daysKnown===confirmed&&animalDays>0?operating/100/animalDays:null}:null;
 return {exits:selected.length,confirmed,missing,stale,complete,subset};
}
