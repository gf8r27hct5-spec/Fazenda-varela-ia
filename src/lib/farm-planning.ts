export type FertilizerInput={area:number;dose:number;unit:'kg'|'L';price:number;applicationPerHa:number;density:number|null;n:number|null;p:number|null;k:number|null};
const finite=(v:number,min:number,max:number)=>Number.isFinite(v)&&v>=min&&v<=max;
export function fertilizerPlan(x:FertilizerInput){
 if(!finite(x.area,0.001,1000000)||!finite(x.dose,0.001,100000)||!finite(x.price,0,1000000)||!finite(x.applicationPerHa,0,1000000)||!['kg','L'].includes(x.unit))return null;
 const nutrients=[x.n,x.p,x.k];if(nutrients.some(v=>v!==null&&!finite(v,0,100))||nutrients.reduce<number>((a,v)=>a+(v??0),0)>100)return null;
 if(x.unit==='L'&&x.density!==null&&!finite(x.density,0.001,10))return null;
 const quantity=x.area*x.dose, massPerHa=x.unit==='kg'?x.dose:x.density===null?null:x.dose*x.density;
 const perHa=x.dose*x.price+x.applicationPerHa,total=perHa*x.area;
 const applied=(v:number|null)=>v===null||massPerHa===null?null:massPerHa*v/100;
 const n=applied(x.n),p=applied(x.p),k=applied(x.k);
 return {quantity,unit:x.unit,perHa,total,n,p,k,kTotal:k===null?null:k*x.area,kCost:k!==null&&k>0?perHa/k:null};
}
export type SilageInput={stockTonnes:number;dryMatterPct:number;lossPct:number;heads:number;kgFreshPerHead:number;days:number;yieldTonnesPerHa:number|null};
export function silagePlan(x:SilageInput){
 if(!finite(x.stockTonnes,0,1000000)||!finite(x.dryMatterPct,0.001,100)||!finite(x.lossPct,0,99.999)||!Number.isInteger(x.heads)||!finite(x.heads,1,100000)||!finite(x.kgFreshPerHead,0.001,150)||!Number.isInteger(x.days)||!finite(x.days,1,3650)||(x.yieldTonnesPerHa!==null&&!finite(x.yieldTonnesPerHa,0.001,1000)))return null;
 const usableKg=x.stockTonnes*1000*(1-x.lossPct/100),dailyKg=x.heads*x.kgFreshPerHead,demandKg=dailyKg*x.days,deficitKg=Math.max(0,demandKg-usableKg),grossNeededTonnes=deficitKg/(1-x.lossPct/100)/1000;
 return {usableKg,dailyKg,demandKg,deficitKg,daysAvailable:usableKg/dailyKg,dryMatterKg:usableKg*x.dryMatterPct/100,dryMatterPerHead:x.kgFreshPerHead*x.dryMatterPct/100,grossNeededTonnes,additionalHa:x.yieldTonnesPerHa===null?null:grossNeededTonnes/x.yieldTonnesPerHa};
}
