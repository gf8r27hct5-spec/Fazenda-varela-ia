import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
const production='fdpccfgpwnfshdskapwi';
export function validateEnvironment(env){
 const ref=env.QA_V3_PROJECT_REF;
 assert.match(ref||'',/^[a-z0-9]{20}$/,'Explicit isolated project reference required');
 assert.notEqual(ref,production,'Production forbidden');
 const url='https://'+ref+'.supabase.co';
 assert.equal(env.NEXT_PUBLIC_SUPABASE_URL,url,'Exact isolated project URL required');
 assert.match(env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY||'',/^sb_publishable_[A-Za-z0-9_-]+$/,'Explicit publishable key required');
 assert.equal(env.QA_FARM_NAME,'Fazenda teste V3','Dedicated V3 farm required');
 assert.match(env.QA_V3_FARM_SHA256||'',/^[a-f0-9]{64}$/,'Explicit farm identity hash required');
 assert.ok(env.QA_EMAIL&&env.QA_PASSWORD,'Dedicated QA credentials required');
 return {url,key:env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY};
}
export async function verifyIdentity(env,createClient){
 const {url,key}=validateEnvironment(env);
 const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
 try{
  const result=await db.auth.signInWithPassword({email:env.QA_EMAIL,password:env.QA_PASSWORD});
  assert.ok(!result.error&&result.data.user?.id,'QA login failed');
  const user=await db.auth.getUser();
  assert.ok(!user.error&&user.data.user?.id===result.data.user.id,'QA session verification failed');
  const farms=await db.from('fazendas').select('id,nome,proprietario_id').limit(2);
  assert.ok(!farms.error&&Array.isArray(farms.data)&&farms.data.length===1,'QA must see exactly one farm');
  const farm=farms.data[0];
  assert.equal(farm.nome,env.QA_FARM_NAME,'Wrong QA farm name');
  assert.equal(farm.proprietario_id,user.data.user.id,'QA owner required');
  assert.equal(createHash('sha256').update(farm.id).digest('hex'),env.QA_V3_FARM_SHA256,'Wrong QA farm identity');
 }finally{await db.auth.signOut({scope:'local'});}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{
  validateEnvironment(process.env);
  const {createClient}=await import('@supabase/supabase-js');
  await verifyIdentity(process.env,createClient);
  console.log('V3_AUTH_PREFLIGHT PASS explicit isolated project, authenticated owner and exact farm identity');
 }catch{console.error('V3_AUTH_PREFLIGHT BLOCKED: check isolated project, credentials and farm identity; no application started');process.exitCode=1;}
}
