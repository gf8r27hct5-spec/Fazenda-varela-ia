import jsQR from 'jsqr';
import { parseFiscalReference } from './fiscal-key';
export type FiscalQrResult={kind:'valid';key:string}|{kind:'not_found'}|{kind:'invalid'};
// Decode locally. Never fetch or navigate to the QR payload.
export function decodeFiscalQr(data:Uint8ClampedArray,width:number,height:number):FiscalQrResult{
 if(!Number.isInteger(width)||!Number.isInteger(height)||width<1||height<1||width>2048||height>2048||data.length!==width*height*4)return {kind:'not_found'};
 const code=jsQR(data,width,height,{inversionAttempts:'attemptBoth'});
 if(!code)return {kind:'not_found'};
 const reference=parseFiscalReference(code.data);
 return reference?{kind:'valid',key:reference.key}:{kind:'invalid'};
}
