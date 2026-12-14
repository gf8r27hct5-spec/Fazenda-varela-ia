import {pathToFileURL} from 'node:url';
// Read-only offline verification: node scripts/verify-logical-backup.mjs <file>
// Checks accidental corruption and manifest, not signature/authenticity or recoverability.
import {readFileSync,statSync} from 'node:fs';
import {createHash} from 'node:crypto';
import ts from 'typescript';
const source=readFileSync(new URL('../src/lib/backup-manifest.ts',import.meta.url),'utf8');
const {verifyBackupData}=await import('data:text/javascript;base64,'+Buffer.from(ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText).toString('base64'));
export function verifyEnvelope(envelope){
 if(!envelope||typeof envelope.payload!=='string'||typeof envelope.sha256!=='string'||!/^[a-f0-9]{64}$/.test(envelope.sha256)||createHash('sha256').update(envelope.payload).digest('hex')!==envelope.sha256)throw Error('Checksum inválido');
 return verifyBackupData(JSON.parse(envelope.payload));
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{const file=process.argv[2];if(!file||statSync(file).size>100*1024*1024)throw Error('Arquivo ausente ou acima de 100 MB');const result=verifyEnvelope(JSON.parse(readFileSync(file,'utf8')));console.log(JSON.stringify({status:'estrutura_e_checksum_validos',tabelas:result.tables,registros:result.rows}));}
 catch{console.error('Cópia inválida, incompatível ou acima do limite. Nenhuma restauração executada.');process.exitCode=1;}
}
