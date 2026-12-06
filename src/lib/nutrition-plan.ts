export type Feed={name:string;kind:'volumoso'|'concentrado'|'suplemento'|'outro';freshKg:number;priceKg:number|null;dryMatter:number|null;proteinDM:number|null};
export type DietInput={heads:number;weight:number|null;days:number;gmd:number|null;extraDaily:number|null;feeds:Feed[]};
const range=(x:number,min:number,max:number)=>Number.isFinite(x)&&x>=min&&x<=max;
function calculateDiet(x:DietInput,maxKg:number){
 if(!Number.isInteger(x.heads)||!range(x.heads,1,100000)||!Number.isInteger(x.days)||!range(x.days,1,3650)||x.weight!==null&&!range(x.weight,1,2000)||x.gmd!==null&&!range(x.gmd,0.001,10)||x.extraDaily!==null&&!range(x.extraDaily,0,100000)||!x.feeds.length||x.feeds.length>30)return null;
 if(x.feeds.some(f=>!f.name.trim()||!['volumoso','concentrado','suplemento','outro'].includes(f.kind)||!range(f.freshKg,0.001,maxKg)||f.priceKg!==null&&!range(f.priceKg,0,100000)||f.dryMatter!==null&&!range(f.dryMatter,0.001,100)||f.proteinDM!==null&&!range(f.proteinDM,0,100)))return null;
 const items=x.feeds.map(f=>({...f,dailyCost:f.priceKg===null?null:f.freshKg*f.priceKg,dmKg:f.dryMatter===null?null:f.freshKg*f.dryMatter/100,proteinKg:f.dryMatter===null||f.proteinDM===null?null:f.freshKg*f.dryMatter*f.proteinDM/10000,lotKg:f.freshKg*x.heads*x.days}));
 const sum=(v:(typeof items)[number][],k:'dailyCost'|'dmKg'|'proteinKg')=>v.some(i=>i[k]===null)?null:v.reduce((s,i)=>s+(i[k]??0),0);
 const fresh=items.reduce((s,i)=>s+i.freshKg,0),dm=sum(items,'dmKg'),protein=sum(items,'proteinKg'),cost=sum(items,'dailyCost'),concentrate=items.filter(i=>i.kind==='concentrado').reduce((s,i)=>s+i.freshKg,0),roughageDM=sum(items.filter(i=>i.kind==='volumoso'),'dmKg');
 const totalDaily=cost===null||x.extraDaily===null?null:cost+x.extraDaily;
 return {items,fresh,dm,protein,proteinPctDM:dm!==null&&dm>0&&protein!==null?100*protein/dm:null,dmPctWeight:dm!==null&&x.weight!==null?100*dm/x.weight:null,concentratePctWeight:x.weight===null?null:100*concentrate/x.weight,roughagePctDM:dm!==null&&dm>0&&roughageDM!==null?100*roughageDM/dm:null,dailyCost:cost,lotDailyCost:cost===null?null:cost*x.heads,periodFeedCost:cost===null?null:cost*x.heads*x.days,periodTotalCost:totalDaily===null?null:totalDaily*x.heads*x.days,feedCostPerGain:cost===null||x.gmd===null?null:cost/x.gmd,totalCostPerGain:totalDaily===null||x.gmd===null?null:totalDaily/x.gmd,projectedGain:x.gmd===null?null:x.gmd*x.days,projectedFinal:x.gmd===null||x.weight===null?null:x.weight+x.gmd*x.days};
}
export function dietPlan(x:DietInput){return calculateDiet(x,150);}
export function mixPlan(feeds:Feed[]){
 const diet=calculateDiet({heads:1,days:1,weight:null,gmd:null,extraDaily:null,feeds},100000);if(!diet)return null;
 return {batchKg:diet.fresh,pricePerKg:diet.dailyCost===null?null:diet.dailyCost/diet.fresh,totalCost:diet.dailyCost,dmPct:diet.dm===null?null:diet.dm/diet.fresh*100,proteinPctDM:diet.proteinPctDM,proteinPctFresh:diet.protein===null?null:diet.protein/diet.fresh*100,items:diet.items.map(i=>({name:i.name,kg:i.freshKg,percent:i.freshKg/diet.fresh*100}))};
}
