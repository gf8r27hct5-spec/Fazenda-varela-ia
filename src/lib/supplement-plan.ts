export type DoseUnit='pct'|'g'|'kg';
export type SupplementInput={heads:number;weight:number|null;days:number;dose:number;unit:DoseUnit;bagKg:number|null;bagPrice:number|null;gmd:number|null;otherDaily:number|null};
export const supplementPresets=[{id:'concentrado',name:'Concentrado personalizado',unit:'pct',dose:''},{id:'c01',name:'Concentrado 0,1% PV',unit:'pct',dose:'0.1'},{id:'c02',name:'Concentrado 0,2% PV',unit:'pct',dose:'0.2'},{id:'c05',name:'Concentrado 0,5% PV',unit:'pct',dose:'0.5'},{id:'c10',name:'Concentrado 1,0% PV',unit:'pct',dose:'1'},{id:'seca',name:'Proteinado de seca',unit:'g',dose:''},{id:'aguas',name:'Proteinado de águas',unit:'g',dose:''}] as const;
const range=(v:number,min:number,max:number)=>Number.isFinite(v)&&v>=min&&v<=max;
export function supplementPlan(x:SupplementInput){
 if(!Number.isInteger(x.heads)||!range(x.heads,1,100000)||!Number.isInteger(x.days)||!range(x.days,1,3650)||x.weight!==null&&!range(x.weight,1,2000)||!['pct','g','kg'].includes(x.unit)||!range(x.dose,0.000001,x.unit==='pct'?10:x.unit==='g'?150000:150)||x.unit==='pct'&&x.weight===null||x.bagKg!==null&&!range(x.bagKg,0.001,100000)||x.bagPrice!==null&&!range(x.bagPrice,0,10000000)||x.gmd!==null&&!range(x.gmd,0.001,10)||x.otherDaily!==null&&!range(x.otherDaily,0,100000))return null;
 const kg=x.unit==='pct'?x.weight!*x.dose/100:x.unit==='g'?x.dose/1000:x.dose;
 if(kg>150)return null;
 const priceKg=x.bagKg===null||x.bagPrice===null?null:x.bagPrice/x.bagKg;
 const daily=priceKg===null?null:kg*priceKg,totalKg=kg*x.heads*x.days;
 const totalDaily=daily===null||x.otherDaily===null?null:daily+x.otherDaily;
 return {kg,pctPV:x.weight===null?null:kg/x.weight*100,priceKg,lotDailyKg:kg*x.heads,totalKg,bags:x.bagKg===null?null:Math.ceil(totalKg/x.bagKg-1e-10),daily,lotDailyCost:daily===null?null:daily*x.heads,periodCost:daily===null?null:daily*x.heads*x.days,kgGainCost:daily===null||x.gmd===null?null:daily/x.gmd,totalGainCost:totalDaily===null||x.gmd===null?null:totalDaily/x.gmd,totalPeriodCost:totalDaily===null?null:totalDaily*x.heads*x.days,projectedGain:x.gmd===null?null:x.gmd*x.days};
}
