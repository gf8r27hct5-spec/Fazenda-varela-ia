export type Scenario={heads:number;weight:number;days:number;gmd:number;dailyCost:number;priceNow:number;priceLater:number;carcassYield:number;sellingCost:number};
export function saleScenario(s:Scenario){
 const {heads,weight,days,gmd,dailyCost,priceNow,priceLater,carcassYield,sellingCost}=s;
 if(!Object.values(s).every(Number.isFinite)||!Number.isInteger(heads)||heads<1||heads>100000||weight<=0||weight>2000||!Number.isInteger(days)||days<0||days>730||gmd<0||gmd>3||dailyCost<0||priceNow<=0||priceLater<=0||carcassYield<=0||carcassYield>100||sellingCost<0||sellingCost>100)return null;
 const finalWeight=weight+days*gmd,gain=days*gmd,carcass=carcassYield/100,fee=1-sellingCost/100;
 const now=weight*carcass/15*priceNow*fee, later=finalWeight*carcass/15*priceLater*fee, feeding=days*dailyCost, incremental=later-now-feeding;
 return {finalWeight,gain,netNowPerHead:now,netLaterPerHead:later,additionalCostPerHead:feeding,incrementalPerHead:incremental,incrementalLot:incremental*heads,costPerKgGain:gain>0?feeding/gain:null,costPerArrobaGain:gain>0?feeding/(gain*carcass/15):null,breakEvenPrice:fee>0?(now+feeding)/(finalWeight*carcass/15*fee):null,breakEvenGmd:days>0&&fee>0?((now+feeding)/(carcass/15*priceLater*fee)-weight)/days:null};
}
type Animal={id:string;peso_entrada?:number|null;valor_compra?:number|null;data_entrada?:string|null};
type Weight={animal_id?:string|null;peso_kg:number;data_pesagem:string};
export function matchedGain(animals:Animal[],weights:Weight[]){
 let gain=0,known=0,purchase=0,purchaseKnown=0;
 for(const a of animals){
  if(a.valor_compra!=null&&Number.isFinite(Number(a.valor_compra))&&Number(a.valor_compra)>=0){purchase+=Number(a.valor_compra);purchaseKnown++;}
  const latest=weights.filter(w=>w.animal_id===a.id&&a.data_entrada&&w.data_pesagem>a.data_entrada&&Number(w.peso_kg)>0).sort((x,y)=>y.data_pesagem.localeCompare(x.data_pesagem))[0];
  if(latest&&a.peso_entrada!=null&&Number(a.peso_entrada)>0){gain+=Number(latest.peso_kg)-Number(a.peso_entrada);known++;}
 }
 return {heads:animals.length,gain:known?gain:null,known,purchase:purchaseKnown?purchase:null,purchaseKnown};
}

export function realizedMargin(s:{revenue:number|null;purchase:number|null;operating:number|null;saleExpenses:number|null;confirmed:boolean}){const values=[s.revenue,s.purchase,s.operating,s.saleExpenses];if(!s.confirmed||values.some(v=>v===null||!Number.isFinite(v)||v<0))return null;const revenue=s.revenue!,cost=s.purchase!+s.operating!+s.saleExpenses!,margin=revenue-cost;if(!Number.isFinite(cost)||!Number.isFinite(margin))return null;return {revenue,cost,margin,marginPct:revenue>0?margin/revenue*100:null,returnPct:cost>0?margin/cost*100:null};}

/** Closed cohort only. Inputs must be reconciled, disjoint and in BRL. */
export function closedCohortMargin(s:{animals:{id:string;purchase:number|null;revenue:number|null;entryWeight:number|null;exitWeight:number|null}[];selectedCosts:number|null;directSaleCosts:number|null;unresolvedCosts:number;reconciled:boolean}){
 if(!s.reconciled||!s.animals.length||new Set(s.animals.map(a=>a.id)).size!==s.animals.length||s.unresolvedCosts!==0)return null;
 const cents=(v:number|null)=>v!==null&&Number.isFinite(v)&&v>=0&&Number.isSafeInteger(Math.round(v*100))?Math.round(v*100):null;
 const sum=(values:(number|null)[])=>{const c=values.map(cents);if(c.some(v=>v===null))return null;const n=c.reduce<number>((a,b)=>a+(b??0),0);return Number.isSafeInteger(n)?n/100:null;};
 const purchase=sum(s.animals.map(a=>a.purchase)),revenue=sum(s.animals.map(a=>a.revenue)),operating=sum([s.selectedCosts]),saleExpenses=sum([s.directSaleCosts]);
 const result=realizedMargin({purchase,revenue,operating,saleExpenses,confirmed:true});if(!result)return null;
 const weightsKnown=s.animals.every(a=>a.entryWeight!==null&&a.exitWeight!==null&&Number.isFinite(a.entryWeight)&&Number.isFinite(a.exitWeight)&&a.entryWeight>0&&a.exitWeight>0);
 const gain=weightsKnown?s.animals.reduce((n,a)=>n+a.exitWeight!-a.entryWeight!,0):null,exitWeight=weightsKnown?s.animals.reduce((n,a)=>n+a.exitWeight!,0):null;
 return {...result,heads:s.animals.length,gain,marginPerHead:result.margin/s.animals.length,operatingPerKgGain:gain!==null&&gain>0?operating!/gain:null,breakEvenLiveKg:exitWeight!==null&&exitWeight>0?result.cost/exitWeight:null};
}
