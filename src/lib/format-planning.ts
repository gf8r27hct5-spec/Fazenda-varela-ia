export function money(v:number){return v.toLocaleString('pt-BR',{style:'currency',currency:'BRL'})}
export function number(v:number,digits=2){return v.toLocaleString('pt-BR',{maximumFractionDigits:digits})}
