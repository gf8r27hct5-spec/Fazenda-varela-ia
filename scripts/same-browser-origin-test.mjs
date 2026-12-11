import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
const src=readFileSync(new URL('../src/lib/same-browser-origin.ts',import.meta.url),'utf8');
const js=ts.transpileModule(src,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;
const {sameBrowserOrigin:check}=await import('data:text/javascript;base64,'+Buffer.from(js).toString('base64'));
const make=(origin,host,extra={},internal='http://localhost:3000')=>({headers:new Headers({...origin?{origin}:{},...host?{host}:{},...extra}),nextUrl:new URL(internal)});
assert.equal(check(make('http://127.0.0.1:3000','127.0.0.1:3000',{'sec-fetch-site':'same-origin'})),true);
assert.equal(check(make('https://farm.example','farm.example',{},'https://internal.example')),true);
assert.equal(check(make('https://farm.example','farm.example',{'x-forwarded-proto':'https','sec-fetch-site':'same-origin'})),true);
for(const req of [
 make('https://evil.example','farm.example',{'x-forwarded-host':'evil.example','x-forwarded-proto':'https','sec-fetch-site':'same-origin'}),
 make('http://127.0.0.1:3001','127.0.0.1:3000'),
 make('null','127.0.0.1:3000'),make(null,'farm.example'),make('https://farm.example',null),
 make('https://farm.example','farm.example',{'x-forwarded-proto':'https'}),
 make('https://farm.example','farm.example',{'sec-fetch-site':'cross-site'},'https://farm.example'),
 make('https://farm.example','farm.example',{'sec-fetch-site':'same-site'},'https://farm.example'),
 make('https://farm.example/','farm.example',{},'https://farm.example'),
 make('http://farm.example','farm.example',{},'https://farm.example'),
 make('https://farm.example','farm.example,evil.example',{},'https://farm.example')
])assert.equal(check(req),false);
console.log('SAME_BROWSER_ORIGIN_QA: PASS (14 cases; internal hostname, HTTPS proxy, cross-site, missing origin and spoofed forwarding)');
