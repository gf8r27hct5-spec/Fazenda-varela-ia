// Browser CSRF protection, independent of Next's internal bind hostname.
// Host is the HTTP request authority; never accept an arbitrary X-Forwarded-Host.
// Forwarded protocol is only used when Next's own protocol differs behind a proxy,
// and only with the exact same Host and a same-origin browser fetch.
type OriginRequest={headers:Headers;nextUrl:{protocol:string;origin:string}};
export function sameBrowserOrigin(req:OriginRequest):boolean{
 const origin=req.headers.get('origin'),host=req.headers.get('host'),site=req.headers.get('sec-fetch-site');
 if(!origin||!host||site&&site!=='same-origin'||/[,\s/@?#\\]/.test(host))return false;
 try{
  const url=new URL(origin);
  if(!['https:','http:'].includes(url.protocol)||origin!==url.origin||url.host!==host.toLowerCase())return false;
  if(url.protocol===req.nextUrl.protocol)return true;
  const proto=req.headers.get('x-forwarded-proto');
  return site==='same-origin'&&proto==='https'&&url.protocol==='https:';
 }catch{return false}
}
