import {validateFiscalKey} from './fiscal-key';
const NS='http://www.portalfiscal.inf.br/nfe';
const MAX=2_000_000;
export type FiscalXmlItem={number:number;description:string;quantity:number;unit:string;grossCents:number;discountCents:number;netCents:number};
export type FiscalXmlPreview={key:string;model:'55'|'65';supplier:string;number:string;series:string;emission:string;totalCents:number;items:FiscalXmlItem[];installments:{number:string;due:string;valueCents:number}[];warnings:string[]};
function fail(message:string):never{throw new Error(message)}
function children(e:Element,name:string){return Array.from(e.children).filter(x=>x.namespaceURI===NS&&x.localName===name)}
function one(e:Element,name:string,optional=false):Element|null{const list=children(e,name);if(list.length===0&&optional)return null;if(list.length!==1)fail('Campo XML ausente ou duplicado: '+name);return list[0]}
function text(e:Element,name:string,optional=false):string{const node=one(e,name,optional);if(!node)return '';if(node.children.length)fail('Campo XML inválido: '+name);const v=(node.textContent||'').trim();if(!v&&!optional)fail('Campo XML vazio: '+name);return v}
function money(value:string,optional=false):number{if(!value&&optional)return 0;if(!/^\d{1,10}(?:\.\d{1,2})?$/.test(value))fail('Valor monetário inválido no XML.');const [a,b='']=value.split('.');const v=Number(a)*100+Number(b.padEnd(2,'0'));if(!Number.isSafeInteger(v)||v>1_000_000_000)fail('Valor fora do limite de registro.');return v}
function date(value:string):string{if(!/^\d{4}-\d{2}-\d{2}$/.test(value))fail('Data inválida no XML.');const d=new Date(value+'T12:00:00Z');if(!Number.isFinite(d.getTime())||d.toISOString().slice(0,10)!==value)fail('Data inválida no XML.');return value}
export function parseFiscalXml(source:string):FiscalXmlPreview{
 if(typeof source!=='string'||source.length<50||source.length>MAX)fail('XML vazio ou maior que 2 MB.');
 // Reject declarations that could introduce external entities. No network or DOM insertion.
 if(/<!\s*(?:DOCTYPE|ENTITY)\b/i.test(source)||/<\?\s*(?!xml\s)[a-z]/i.test(source.replace(/^\uFEFF?<\?xml\s[^?]*\?>/i,'')))fail('XML com declaração ou instrução não permitida.');
 const doc=new DOMParser().parseFromString(source,'application/xml');
 if(doc.getElementsByTagNameNS('*','parsererror').length||doc.doctype)fail('XML inválido ou malformado.');
 const root=doc.documentElement;
 if(root.namespaceURI!==NS||!['NFe','nfeProc'].includes(root.localName))fail('Selecione um XML de NF-e ou NFC-e.');
 if(doc.getElementsByTagNameNS(NS,'NFe').length!==1||doc.getElementsByTagNameNS(NS,'infNFe').length!==1)fail('Importe uma única nota por vez.');
 const nfe=root.localName==='NFe'?root:one(root,'NFe')!;
 const inf=one(nfe,'infNFe')!,id=inf.getAttribute('Id')||'';
 if(!/^NFe[0-9A-Z]{44}$/.test(id))fail('Identificação da nota inválida.');
 const fiscal=validateFiscalKey(id.slice(3));if(!fiscal)fail('Chave fiscal inválida.');
 if(inf.getAttribute('versao')!=='4.00')fail('Versão XML não suportada; use NF-e/NFC-e 4.00.');
 const ide=one(inf,'ide')!,emit=one(inf,'emit')!,tot=one(one(inf,'total')!,'ICMSTot')!;
 const model=text(ide,'mod'),number=text(ide,'nNF'),series=text(ide,'serie'),rawEmission=text(ide,'dhEmi');
 if(text(ide,'tpAmb')!=='1')fail('Documento de homologação não pode ser importado.');
 if(model!==fiscal.model||!/^\d{1,9}$/.test(number)||!/^\d{1,3}$/.test(series)||number.padStart(9,'0')!==fiscal.key.slice(25,34)||series.padStart(3,'0')!==fiscal.key.slice(22,25)||text(ide,'cUF')!==fiscal.uf)fail('Identificação fiscal diverge da chave.');
 if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(rawEmission)||!Number.isFinite(Date.parse(rawEmission)))fail('Data de emissão inválida.');
 const emission=date(rawEmission.slice(0,10));if(emission.slice(2,4)+emission.slice(5,7)!==fiscal.yearMonth)fail('Emissão diverge da chave fiscal.');
 const supplier=text(emit,'xNome');if(supplier.length>180)fail('Fornecedor maior que o limite do cadastro.');
 const items:FiscalXmlItem[]=[];const seen=new Set<number>();const dets=children(inf,'det');
 if(dets.length<1||dets.length>40)fail('Importe documentos com 1 a 40 itens.');
 for(const det of dets){
  const pos=det.getAttribute('nItem')||'';if(!/^\d{1,2}$/.test(pos)||Number(pos)<1||Number(pos)>40||seen.has(Number(pos)))fail('Número do item inválido ou duplicado.');
  const number=Number(pos);seen.add(number);const prod=one(det,'prod')!;
  if(text(prod,'indTot')!=='1')fail('Itens que não compõem o total precisam de revisão manual.');
  const description=text(prod,'xProd'),unit=text(prod,'uCom'),rawQty=text(prod,'qCom');
  if(description.length>180||unit.length>40||!/^\d{1,10}(?:\.\d{1,6})?$/.test(rawQty))fail('Descrição, unidade ou quantidade inválida.');
  const quantity=Number(rawQty);if(quantity<0.000001||quantity>1_000_000_000)fail('Quantidade fora do limite.');
  const grossCents=money(text(prod,'vProd')),discountCents=money(text(prod,'vDesc',true),true),netCents=grossCents-discountCents;
  if(netCents<=0)fail('Itens gratuitos ou descontos integrais precisam de revisão manual.');
  items.push({number,description,unit,quantity,grossCents,discountCents,netCents});
 }
 items.sort((a,b)=>a.number-b.number);
 const totalCents=money(text(tot,'vNF')),gross=items.reduce((s,i)=>s+i.grossCents,0),discount=items.reduce((s,i)=>s+i.discountCents,0);
 if(gross!==money(text(tot,'vProd'))||discount!==money(text(tot,'vDesc'))||totalCents<=0)fail('Totais de produtos ou descontos não conferem.');
 const warnings=['XML interpretado localmente; assinatura digital e autorização da SEFAZ não foram verificadas. Nenhuma despesa registrada.'];
 if(items.reduce((s,i)=>s+i.netCents,0)!==totalCents)warnings.push('O valor fiscal difere da soma líquida dos itens. Frete, seguro, tributos ou outros ajustes exigem reconciliação antes de lançar.');
 const protocol=root.localName==='nfeProc'?one(root,'protNFe',true):null;
 if(protocol){const info=one(protocol,'infProt')!;if(text(info,'chNFe')!==fiscal.key||text(info,'tpAmb')!=='1'||!['100','150'].includes(text(info,'cStat')))fail('Protocolo informado no XML diverge da nota ou não indica autorização.');}
 else warnings.push('XML sem protocolo de autorização anexado.');
 const installments:FiscalXmlPreview['installments']=[],cobr=one(inf,'cobr',true),dups=cobr?children(cobr,'dup'):[];
 if(dups.length>60)fail('Quantidade de parcelas fora do limite.');
 const unique=new Set<string>();
 for(const dup of dups){
  const number=text(dup,'nDup'),due=date(text(dup,'dVenc')),valueCents=money(text(dup,'vDup'));
  if(number.length>40||unique.has(number)||due<emission||valueCents<=0)fail('Parcela inválida ou duplicada.');
  unique.add(number);installments.push({number,due,valueCents});
 }
 if(installments.length){warnings.push('Parcelas identificadas no XML; nenhuma conta a pagar foi criada.');if(installments.reduce((s,i)=>s+i.valueCents,0)!==totalCents)warnings.push('Soma das parcelas difere do valor total; confirme entrada, descontos e pagamentos.');}
 return {key:fiscal.key,model:fiscal.model,supplier,number,series,emission,totalCents,items,installments,warnings};
}
