export function silageHarvest(area:number,kg:number,ms:number|null,loss:number|null,cost:number|null){
 if(!Number.isFinite(area)||area<=0||!Number.isFinite(kg)||kg<=0||ms!==null&&(!Number.isFinite(ms)||ms<=0||ms>100)||loss!==null&&(!Number.isFinite(loss)||loss<0||loss>=100)||cost!==null&&(!Number.isFinite(cost)||cost<0))return null;
 const tonnes=kg/1000,usable=loss===null?null:tonnes*(1-loss/100),dm=ms===null?null:tonnes*ms/100,usableDM=usable===null||ms===null?null:usable*ms/100;
 return {tonnes,yield:tonnes/area,usable,dm,usableDM,costHa:cost===null?null:cost/area,costGross:cost===null?null:cost/tonnes,costUsable:cost===null||usable===null?null:cost/usable,costUsableDM:cost===null||usableDM===null?null:cost/usableDM};
}
