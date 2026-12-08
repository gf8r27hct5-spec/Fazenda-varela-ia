import {validateFiscalKey} from './fiscal-key';
import {parseSaleDestination,type SaleDestination} from './sale-cost-classification';
export type XmlCenter='corte'|'leite'|'geral';
export type XmlConfirmedItem={descricao:string;categoria:string;centro:XmlCenter;destino:SaleDestination;quantidade:number;unidade:string;valor_centavos:number};
export type XmlConfirmation={key:string;supplier:string;number:string;emission:string;totalCents:number;status:'pago'|'pendente';due:string|null;paid:string|null;items:XmlConfirmedItem[];duplicateReviewed:boolean};
const object=(v:unknown):Record<string,unknown>=>{if(!v||typeof v!=='object'||Array.isArray(v))throw Error('Dados inválidos.');return v as Record<string,unknown>};
function field(v:unknown,max:number){if(typeof v!=='string'||!v.trim()||v.trim().length>max)throw Error('Campo obrigatório ou inválido.');return v.trim()}
function integer(v:unknown,min:number,max:number){if(typeof v!=='number'||!Number.isSafeInteger(v)||v<min||v>max)throw Error('Valor monetário inválido.');return v}
function day(v:unknown){if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v))throw Error('Data inválida.');const d=new Date(v+'T12:00:00Z');if(!Number.isFinite(d.getTime())||d.toISOString().slice(0,10)!==v)throw Error('Data inválida.');return v}
function optionalDay(v:unknown){return v===null||v===''||v===undefined?null:day(v)}
// The source is a human-confirmed local extraction, not a cryptographically verified XML.
export function validateXmlConfirmation(input:unknown,today:string):XmlConfirmation{
 const b=object(input);if(b.confirmar!==true)throw Error('Confirme a compra e revise os dados.');
 const d=object(b.documento),key=validateFiscalKey(field(d.key,44));
 if(!key)throw Error('Chave fiscal inválida.');
 const emission=day(d.emission);if(emission>today||emission.slice(2,4)+emission.slice(5,7)!==key.yearMonth)throw Error('Emissão inválida ou divergente da chave.');
 const number=field(d.number,9),series=field(d.series,3);
 if(!/^\d{1,9}$/.test(number)||!/^\d{1,3}$/.test(series)||number.padStart(9,'0')!==key.key.slice(25,34)||series.padStart(3,'0')!==key.key.slice(22,25)||d.model!==key.model)throw Error('Número, série ou modelo diverge da chave.');
 const supplier=field(d.supplier,180),totalCents=integer(d.totalCents,1,1_000_000_000);
 if(!Array.isArray(d.items)||d.items.length<1||d.items.length>40||!Array.isArray(b.classificacoes)||b.classificacoes.length!==d.items.length)throw Error('Confira os itens e as classificações.');
 if(!Array.isArray(d.installments)||d.installments.length>1)throw Error('Documentos parcelados ainda exigem revisão manual.');
 const status=b.status;if(status!=='pago'&&status!=='pendente')throw Error('Informe a situação do pagamento.');
 const due=optionalDay(b.vencimento),paid=optionalDay(b.pagamento);
 if((due&&due<emission)||(paid&&(paid>today||paid<emission))||(status==='pago'&&!paid)||(status==='pendente'&&(!due||paid)))throw Error('Confira vencimento e pagamento.');
 if(d.installments.length===1){const installment=object(d.installments[0]);if(integer(installment.valueCents,1,1_000_000_000)!==totalCents||day(installment.due)!==due)throw Error('Parcela divergente do valor ou vencimento.');}
 const classes=new Map<number,Record<string,unknown>>();for(const value of b.classificacoes){const c=object(value),n=integer(c.number,1,40);if(classes.has(n))throw Error('Classificação duplicada.');classes.set(n,c);}
 const seen=new Set<number>(),items:XmlConfirmedItem[]=[];
 for(const value of d.items){
  const i=object(value),n=integer(i.number,1,40);if(seen.has(n))throw Error('Item duplicado.');seen.add(n);
  const c=classes.get(n);if(!c)throw Error('Classifique todos os itens.');
  const gross=integer(i.grossCents,1,1_000_000_000),discount=integer(i.discountCents,0,gross-1),net=integer(i.netCents,1,gross);
  if(gross-discount!==net)throw Error('Desconto ou valor líquido divergente.');
  const qty=i.quantity;if(typeof qty!=='number'||!Number.isFinite(qty)||qty<0.000001||qty>1_000_000_000)throw Error('Quantidade inválida.');
  const centro=c.centro;if(centro!=='corte'&&centro!=='leite'&&centro!=='geral')throw Error('Selecione o centro de custo de todos os itens.');
  const destino=parseSaleDestination(c.destino);if(destino===null)throw Error('Destino inválido.');
  items.push({descricao:field(i.description,180),categoria:field(c.categoria,100),centro,destino,quantidade:qty,unidade:field(i.unit,40),valor_centavos:net});
 }
 if(items.reduce((sum,i)=>sum+i.valor_centavos,0)!==totalCents)throw Error('O total fiscal difere dos itens. Frete, tributos ou ajustes precisam de reconciliação antes de lançar.');
 return {key:key.key,supplier,number:number+'-'+series,emission,totalCents,status,due,paid,items,duplicateReviewed:b.duplicidadeRevisada===true};
}
