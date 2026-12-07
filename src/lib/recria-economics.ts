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
