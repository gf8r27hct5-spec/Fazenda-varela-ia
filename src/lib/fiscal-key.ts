// Local validation only: a valid checksum does not prove SEFAZ authorization.
export type FiscalKey = { key:string; model:'55'|'65'; uf:string; yearMonth:string; source:'key'|'qr'|'url' };
const STATES=new Set(['11','12','13','14','15','16','17','21','22','23','24','25','26','27','28','29','31','32','33','35','41','42','43','50','51','52','53']);
const pattern=/^[0-9]{6}[A-Z0-9]{12}[0-9]{26}$/;
export function fiscalCheckDigit(base:string):number|null{
 if(!/^[0-9]{6}[A-Z0-9]{12}[0-9]{25}$/.test(base))return null;
 let sum=0,weight=2;
 for(let i=base.length-1;i>=0;i--){sum+=(base.charCodeAt(i)-48)*weight;weight=weight===9?2:weight+1;}
 const r=sum%11;return r<2?0:11-r;
}
export function validateFiscalKey(input:string):FiscalKey|null{
 if(typeof input!=='string'||input.length>160)return null;
 const key=input.trim().replace(/\s+/g,'').toUpperCase();
 if(!pattern.test(key))return null;
 const uf=key.slice(0,2),month=Number(key.slice(4,6)),model=key.slice(20,22);
 if(!STATES.has(uf)||month<1||month>12||(model!=='55'&&model!=='65')||/^0+$/.test(key.slice(25,34)))return null;
 if(fiscalCheckDigit(key.slice(0,-1))!==Number(key.at(-1)))return null;
 return {key,model,uf,yearMonth:key.slice(2,6),source:'key'};
}
// Never fetch, store or redirect to supplied URLs. Only extract the key from a recognized
// government-hosted URL; the QR environment marker must indicate production.
export function parseFiscalReference(input:unknown):FiscalKey|null{
 if(typeof input!=='string'||input.length>4096)return null;
 const direct=validateFiscalKey(input);if(direct)return direct;
 let url:URL;try{url=new URL(input.trim());}catch{return null;}
 if(!['http:','https:'].includes(url.protocol)||url.username||url.password||url.port||url.hash||!url.hostname.endsWith('.gov.br'))return null;
 if(/(?:homolog|(?:^|[.-])hom(?:[.-]|$)|teste|sandbox)/i.test(url.hostname+url.pathname))return null;
 const p=url.searchParams.getAll('p'),names=['chNFe','chave','nfe'],other=names.flatMap(name=>url.searchParams.getAll(name));
 if(p.length===1&&!other.length){
  const parts=p[0].split('|');
  if(parts.length<3||parts.length>12||!['2','3','200','300'].includes(parts[1])||parts[2]!=='1')return null;
  const parsed=validateFiscalKey(parts[0]);return parsed?.model==='65'?{...parsed,source:'qr'}:null;
 }
 if(p.length===0&&other.length===1){
  const parsed=validateFiscalKey(other[0]);return parsed?{...parsed,source:'url'}:null;
 }
 return null;
}

export type FiscalReview={kind:'absent'|'valid'|'invalid'|'date_mismatch'; key:string|null};
// Compare with the document emission month, not payment or due date.
// An absent reference is allowed for non-fiscal receipts.
export function reviewFiscalReference(input:unknown,emission:unknown):FiscalReview{
 if(input==null||(typeof input==='string'&&!input.trim()))return {kind:'absent',key:null};
 const reference=parseFiscalReference(input);
 if(!reference)return {kind:'invalid',key:null};
 if(typeof emission==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(emission)&&emission.slice(2,4)+emission.slice(5,7)!==reference.yearMonth)return {kind:'date_mismatch',key:reference.key};
 return {kind:'valid',key:reference.key};
}

export type FiscalIdentificationMode='com_chave'|'sem_chave';
export type FiscalSelection={kind:'choose'|'required'|'conflict'|'absent'|'valid'|'invalid'|'date_mismatch';key:string|null};
// A failed QR decode never silently changes a fiscal document into a receipt without a key.
export function reviewFiscalSelection(mode:unknown,reference:unknown,emission:unknown):FiscalSelection{
 const review=reviewFiscalReference(reference,emission);
 if(mode==='sem_chave')return review.kind==='absent'?{kind:'absent',key:null}:{kind:'conflict',key:null};
 if(mode==='com_chave')return review.kind==='absent'?{kind:'required',key:null}:review;
 return {kind:'choose',key:null};
}
