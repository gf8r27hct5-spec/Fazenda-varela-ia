export type PurchaseScenario={
 heads:number;weight:number;buyPrice:number;buyMode:'kg'|'head';days:number;gmd:number;
 saleMode:'arroba'|'kg';salePrice:number;yieldPct:number;sellingPct:number;lossPct:number;
 concentratePct:number;concentratePrice:number;silageKg:number;silagePrice:number;
 pastureDay:number;laborMonth:number;otherMonth:number;fixedHeads:number;
 healthHead:number;freightIn:number;freightOut:number;otherCycle:number;annualCapitalPct:number;targetReturn:number;
};
export function purchaseScenario(s:PurchaseScenario){
 const {heads,weight,buyPrice,buyMode,days,gmd,saleMode,salePrice,yieldPct,sellingPct,lossPct,concentratePct,concentratePrice,silageKg,silagePrice,pastureDay,laborMonth,otherMonth,fixedHeads,healthHead,freightIn,freightOut,otherCycle,annualCapitalPct,targetReturn}=s;
 const nums=Object.entries(s).filter(([k])=>k!=='buyMode'&&k!=='saleMode').map(([,v])=>v);
 if(!nums.every(v=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=1000000000)||!Number.isInteger(heads)||heads<1||heads>10000||weight<=0||weight>2000||buyPrice<=0||!['kg','head'].includes(buyMode)||!['arroba','kg'].includes(saleMode)||!Number.isInteger(days)||days<1||days>730||gmd>3||salePrice<=0||yieldPct<=0||yieldPct>100||sellingPct>=100||lossPct>=100||concentratePct>5||silageKg>100||!Number.isInteger(fixedHeads)||fixedHeads<heads||fixedHeads>1000000||annualCapitalPct>100||targetReturn>1000)return null;
 const endWeight=weight+days*gmd;if(endWeight>2000)return null;
 const avgWeight=(weight+endWeight)/2,headDays=heads*days,sold=heads*(1-lossPct/100);
 const buyHead=buyMode==='kg'?weight*buyPrice:buyPrice,purchase=buyHead*heads;
 const concentrateKg=avgWeight*concentratePct/100*headDays,concentrate=concentrateKg*concentratePrice,silage=silageKg*headDays*silagePrice,pasture=pastureDay*headDays;
 const fixedMonthlyPerHead=(laborMonth+otherMonth)/fixedHeads,fixedDailyPerHead=fixedMonthlyPerHead/30;
 const labor=laborMonth/fixedHeads*headDays/30,otherFixed=otherMonth/fixedHeads*headDays/30,health=healthHead*heads;
 const capitalFactor=annualCapitalPct/100*days/365,capital=purchase*capitalFactor;
 const units=sold*endWeight*(saleMode==='arroba'?yieldPct/100/15:1),gross=units*salePrice,fee=gross*sellingPct/100,net=gross-fee;
 const nonPurchase=concentrate+silage+pasture+labor+otherFixed+health+freightIn+freightOut+otherCycle;
 const totalCost=purchase+capital+nonPurchase+fee,profit=gross-totalCost;
 // Target ROI is profit / total economic cost, including the commission.
 const maxPurchase=Math.max(0,(gross/(1+targetReturn/100)-nonPurchase-fee)/(1+capitalFactor));
 const breakEvenPurchase=Math.max(0,(net-nonPurchase)/(1+capitalFactor));
 return {fixedMonthlyPerHead,fixedDailyPerHead,fixedLotMonth:fixedMonthlyPerHead*heads,endWeight,avgWeight,sold,purchase,concentrateKg,concentrate,silage,pasture,labor,otherFixed,health,capital,fee,nonPurchase,totalCost,gross,net,profit,profitHead:profit/heads,profitMonth:profit*30/days,roi:profit/totalCost*100,margin:profit/gross*100,operatingDay:(nonPurchase-freightIn-freightOut)/headDays,breakEvenSale:(purchase+capital+nonPurchase)/(units*(1-sellingPct/100)),maxBuyHead:maxPurchase/heads,maxBuyKg:maxPurchase/heads/weight,breakEvenBuyKg:breakEvenPurchase/heads/weight,capitalRequired:purchase+nonPurchase,days,heads};
}
