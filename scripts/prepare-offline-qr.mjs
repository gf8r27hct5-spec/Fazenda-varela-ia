// Reuse the pinned, lockfile-verified jsqr dependency; no remote script or CDN.
import {createRequire} from 'node:module';
import {readFile,writeFile} from 'node:fs/promises';
import {dirname,join} from 'node:path';
const require=createRequire(import.meta.url),entry=require.resolve('jsqr'),root=dirname(dirname(entry));
const meta=JSON.parse(await readFile(join(root,'package.json'),'utf8'));
if(meta.version!=='1.4.0')throw Error('Unexpected offline QR decoder version');
const source=await readFile(entry,'utf8'),license=await readFile(join(root,'LICENSE'),'utf8');
if(!source.includes('jsQR'))throw Error('Invalid jsQR browser bundle');
await writeFile(new URL('../public/offline-jsqr.js',import.meta.url),source);
await writeFile(new URL('../public/offline-jsqr.LICENSE.txt',import.meta.url),license);
console.log('OFFLINE_QR_ASSET_READY');
