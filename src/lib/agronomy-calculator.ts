// Deterministic agronomic arithmetic; no automatic prescription or assumed uptake.
// Embrapa Pará 2020, Pastagem cultivada, pp.385–389:
// https://www.infoteca.cnptia.embrapa.br/infoteca/bitstream/doc/1127331/1/LV-RecomendacaoSolo-2020-385-392.pdf
const ok=(v:unknown,min:number,max:number):v is number=>typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max;
export function lime(x:{ha:number;ctc:number;vAtual:number;vAlvo:number;prnt:number}){
 if(!ok(x.ha,0.001,100000)||!ok(x.ctc,0.001,100)||!ok(x.vAtual,0,100)||!ok(x.vAlvo,0,100)||!ok(x.prnt,1,200))return null;
 const tHa=Math.max(0,x.ctc*(x.vAlvo-x.vAtual)/x.prnt);
 return {tHa,totalT:tHa*x.ha,kgHa:tHa*1000,metodo:'Saturação por bases, referência 0–20 cm; não é dose operacional para aplicação superficial.',alerta:'Validar cultura, Ca, Mg, método de aplicação e dose prática com responsável técnico.'};
}
export function soilStock(x:{atual:number;alvo:number;unidade:'mg/dm3'|'cmolc/dm3';profundidadeCm:number;ha:number}){
 if(!ok(x.atual,0,100000)||!ok(x.alvo,0,100000)||!ok(x.profundidadeCm,0.1,100)||!ok(x.ha,0.001,100000)||!['mg/dm3','cmolc/dm3'].includes(x.unidade))return null;
 const factor=x.unidade==='cmolc/dm3'?391:1,delta=Math.max(0,(x.alvo-x.atual)*factor),k=delta*x.profundidadeCm/10;
 return {deltaMgDm3:delta,kKgHa:k,k2oKgHa:k*1.205,k2oTotal:k*1.205*x.ha,limite:'Equivalência teórica do K extraível no volume de solo. Não é dose de adubo nem previsão de aumento no laudo; perdas, fixação, absorção e método analítico não são considerados.'};
}
export type FertInput={ha:number;n:number;p:number;k:number;formulaKgHa:number;formulaN:number;formulaP:number;formulaK:number;ureiaN:number;fosfatoP:number;kclK:number};
export function fertilizer(x:FertInput){
 if(!ok(x.ha,0.001,100000)||![x.n,x.p,x.k,x.formulaKgHa].every(v=>ok(v,0,10000))||![x.formulaN,x.formulaP,x.formulaK].every(v=>ok(v,0,100))||x.formulaN+x.formulaP+x.formulaK>100||![x.ureiaN,x.fosfatoP,x.kclK].every(v=>ok(v,0.001,100)))return null;
 const supplied=[x.formulaN,x.formulaP,x.formulaK].map(v=>x.formulaKgHa*v/100),targets=[x.n,x.p,x.k],remaining=targets.map((v,i)=>Math.max(0,v-supplied[i])),excess=targets.map((v,i)=>Math.max(0,supplied[i]-v));
 const doses=[x.formulaKgHa,remaining[0]*100/x.ureiaN,remaining[1]*100/x.fosfatoP,remaining[2]*100/x.kclK];
 return {nutrientesKgHa:{N:x.n,P2O5:x.p,K2O:x.k},fornecidoFormula:supplied,faltaAntesComplemento:remaining,excessoFormula:excess,produtos:['NPK','Ureia','Fonte fosfatada sem N/K','KCl'].map((produto,i)=>({produto,kgHa:doses[i],totalKg:doses[i]*x.ha})),limite:'Balanço de doses-alvo, não prescrição. Fontes complementares tratadas como simples; se MAP ou outra fonte com N, contabilize esse N na fórmula para não duplicar. Confira garantias do rótulo.'};
}
export function pastureTargets(x:{fase:'formacao'|'manutencao';nivel:'baixo'|'medio'|'alto';classeP:'baixa'|'media'|'alta';classeK:'baixa'|'media'|'alta';argila:number;nIntensivo:number|null}){
 const level=['baixo','medio','alto'].indexOf(x.nivel),p=['baixa','media','alta'].indexOf(x.classeP),k=['baixa','media','alta'].indexOf(x.classeK);
 if(level<0||p<0||k<0||!ok(x.argila,0,100)||!['formacao','manutencao'].includes(x.fase)||x.nIntensivo!==null&&!ok(x.nIntensivo,0,600))return null;
 // Tables 3–6, rows ordered by clay: <15, 15–35, >35–60, >60. Source maintenance table rounds 36–60.
 const clay=x.argila<15?0:x.argila<=35?1:x.argila<=60?2:3;
 const formationP=[[[30,15,0],[50,25,0],[70,35,0],[80,45,0]],[[50,30,0],[70,50,0],[90,70,0],[100,80,0]],[[70,50,20],[90,70,30],[110,90,40],[120,100,50]]];
 const maintenanceP=[[[15,0,0],[20,0,0],[30,0,0],[40,0,0]],[[20,15,0],[30,20,0],[40,25,0],[50,30,0]],[[30,15,0],[40,20,0],[50,30,0],[60,40,0]]];
 const formK=[[20,0,0],[40,20,0],[60,30,0]],maintK=[[40,0,0],[100,40,0],[200,100,0]];
 const form=x.fase==='formacao',n=form?100:level===2?x.nIntensivo:60;
 const P=(form?formationP:maintenanceP)[level][clay][p],K=(form?formK:maintK)[level][k];
 return {N:n,P2O5:P,K2O:K,VAlvoIntensivo:level===2?(form?60:50):null,fonte:'Embrapa Pará 2020, pastagem cultivada, tabelas 3–6 e pp.388–389; classes Mehlich-1 devem ser confirmadas; não inferidas automaticamente.',alertas:[n===null?'Informe dose anual de N para sistema intensivo, definida pelo manejo.':'N é referência da publicação, ajustar ao manejo.',K>60||n!==null&&n>60?'Planejar parcelamento de N/K durante as chuvas; evitar dose única acima de 60 kg/ha de K₂O.':'Conferir época e aplicação.',K>100&&x.argila<15?'Solo arenoso: a referência prevê dividir K em três aplicações durante a estação chuvosa.':'Validar textura e método.',form?'Fósforo solúvel: aplicar na implantação; N em cobertura após emergência.':'Em manejo intensivo, P em cobertura no início das chuvas; ajuste pelo histórico.',level==='alto'?'Saturação por bases é referência para intensificação; verificar Ca/Mg e Al.':'Calagem em sistemas não intensivos exige avaliar Ca/Mg e saturação de Al; não aplicar automaticamente a meta intensiva.']};
}

// All prices are optional. Blank is unknown, not zero. Costs refer to consumed quantity,
// while packaging quantity is rounded up for purchasing. No automatic write to finance.
export function productBudget(x:{ha:number;kgHa:number;priceKg:number|null;bagKg:number|null;firstPct:number}){
 if(!ok(x.ha,0.001,100000)||!ok(x.kgHa,0,10000000)||x.priceKg!==null&&!ok(x.priceKg,0,1000000)||x.bagKg!==null&&!ok(x.bagKg,0.001,100000)||!ok(x.firstPct,0,100))return null;
 const kg=x.ha*x.kgHa,first=kg*x.firstPct/100,bags=x.bagKg===null?null:Math.max(0,Math.ceil(kg/x.bagKg-1e-10)),buyKg=bags===null||x.bagKg===null?null:bags*x.bagKg;
 return {kgHa:x.kgHa,totalKg:kg,firstKg:first,secondKg:kg-first,bags,buyKg,leftoverKg:buyKg===null?null:Math.max(0,buyKg-kg),costHa:x.priceKg===null?null:x.kgHa*x.priceKg,cost:x.priceKg===null?null:kg*x.priceKg,purchaseCost:x.priceKg===null||buyKg===null?null:buyKg*x.priceKg};
}
export function nutrientProduct(x:{ha:number;nutriente:'N'|'P2O5'|'K2O';metaKgHa:number;creditoKgHa:number;teorPct:number;priceKg:number|null;bagKg:number|null;firstPct:number}){
 if(!['N','P2O5','K2O'].includes(x.nutriente)||!ok(x.metaKgHa,0,10000)||!ok(x.creditoKgHa,0,10000)||!ok(x.teorPct,0.001,100))return null;
 const falta=Math.max(0,x.metaKgHa-x.creditoKgHa),budget=productBudget({ha:x.ha,kgHa:falta*100/x.teorPct,priceKg:x.priceKg,bagKg:x.bagKg,firstPct:x.firstPct});
 return budget?{nutriente:x.nutriente,metaKgHa:x.metaKgHa,creditoKgHa:x.creditoKgHa,faltaKgHa:falta,excessoKgHa:Math.max(0,x.creditoKgHa-x.metaKgHa),teorPct:x.teorPct,...budget,limite:'Conversão de meta definida de nutriente em massa do produto; não é dose recomendada. P e K expressos como P₂O₅ e K₂O. Confira o rótulo e outras garantias do produto.'}:null;
}

// Embrapa Pará 2020, Interpretação dos resultados, p.63, tables 1 and 2.
// https://www.infoteca.cnptia.embrapa.br/infoteca/bitstream/doc/1127238/1/LV-RecomendacaoSolo-2020-63-66.pdf
// Published bands use integer concentrations. Fractional gaps are not silently rounded.
export function soilClass(value:number,limits:[number,number,number]){
 if(!ok(value,0,100000))return null;
 if(value<=limits[0])return 'baixa' as const;
 if(value>=limits[0]+1&&value<=limits[1])return 'media' as const;
 if(value>=limits[1]+1&&value<=limits[2])return 'alta' as const;
 if(value>limits[2])return 'muito alta' as const;
 return null;
}
export function classifyMehlich(x:{p:number;k:number;argila:number;pMethod:string;kMethod:string}){
 const mehlich=(v:string)=>typeof v==='string'&&/^mehlich\s*[-–]?\s*1$/i.test(v.trim());
 if(!ok(x.argila,0,100)||!mehlich(x.pMethod)||!mehlich(x.kMethod))return null;
 return {P:soilClass(x.p,x.argila<15?[10,18,25]:x.argila<=35?[8,15,20]:[5,10,15]),K:soilClass(x.k,[40,60,90])};
}
export const pastureCrops=[{id:'mombaca',name:'Mombaça',levels:['medio','alto']},{id:'marandu',name:'Braquiária Marandu',levels:['baixo','medio','alto']},{id:'piata',name:'Braquiária Piatã',levels:['medio','alto']},{id:'xaraes',name:'Braquiária Xaraés',levels:['medio','alto']},{id:'decumbens',name:'Braquiária decumbens',levels:['baixo','medio']},{id:'humidicola',name:'Braquiária humidicola',levels:['baixo']}] as const;
