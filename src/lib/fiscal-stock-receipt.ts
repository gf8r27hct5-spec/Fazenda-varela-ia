import {comparableQuantity} from './fiscal-purchase-prices';
export type ReceiptStock={id:string;name:string;unit:string;quantity:number;average:number|null};
export type ReceiptLine={id:string;description:string;value:number;date:string;supplier:string;quantity:number|null;unit:string;digital:boolean};
export const packagingUnits=['sc','saco','sacos','cx','caixa','caixas','fd','fardo','fardos','pct','pacote','pacotes','bombona','bombonas','balde','baldes'] as const;
export const stockUnit=(v:string)=>v.trim().toLowerCase();
export type PackagingRule={id:string;stockId:string;description:string;packageUnit:string;stockUnit:string;factor:number};
export function validPackagingFactor(v:unknown):v is number{return typeof v==='number'&&Number.isFinite(v)&&v>0&&v<=1000000&&Math.abs(Math.round(v*1000000)-v*1000000)<0.00001}
export function packagingQuantity(line:ReceiptLine,stock:ReceiptStock,rule:PackagingRule):number|null{
 if(!line.digital||line.quantity===null||!Number.isSafeInteger(line.quantity)||line.quantity<=0||!rule.id||rule.stockId!==stock.id||rule.description!==stockUnit(line.description)||rule.packageUnit!==stockUnit(line.unit)||rule.stockUnit!==stockUnit(stock.unit)||!packagingUnits.some(u=>u===rule.packageUnit)||!comparableQuantity(stock.unit,1)||!validPackagingFactor(rule.factor))return null;
 const q=line.quantity*rule.factor,rounded=Math.round(q*1000)/1000;
 return Number.isFinite(q)&&rounded>=0.001&&rounded<=100000000&&Math.abs(q-rounded)<=1e-9?rounded:null;
}
export function receiptQuantity(line:ReceiptLine,stock:ReceiptStock):number|null{
 if(!line.digital||line.quantity===null)return null;
 const source=comparableQuantity(line.unit,line.quantity),target=comparableQuantity(stock.unit,1);
 if(!source||!target||source.unit!==target.unit)return null;
 const q=source.quantity/target.quantity,rounded=Math.round(q*1000)/1000;
 if(!Number.isFinite(q)||rounded<0.001||rounded>100000000||Math.abs(q-rounded)>1e-9)return null;
 return rounded;
}
export function receiptEstimate(line:ReceiptLine,stock:ReceiptStock,quantity:number){
 if(!Number.isFinite(quantity)||quantity<=0||quantity>100000000||!Number.isFinite(line.value)||line.value<=0||!Number.isFinite(stock.quantity)||stock.quantity<0||stock.average!==null&&(!Number.isFinite(stock.average)||stock.average<0)||stock.quantity>0&&!(stock.average!==null&&stock.average>0))return null;
 const balance=stock.quantity+quantity,average=Math.round((stock.quantity*(stock.average||0)+line.value)/balance*10000)/10000;
 return {balance,average};
}
