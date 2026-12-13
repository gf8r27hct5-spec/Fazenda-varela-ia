import assert from 'node:assert/strict';
import {readdirSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import ts from 'typescript';
const allowed=new Set(['src/lib/valid-consumptions.ts','src/app/painel/consumo-suplementos/page.tsx','src/app/painel/consumo-suplementos/actions.ts','src/lib/backup-manifest.ts']);
// Manifest lists historical tables, including reversed rows, but must remain a pure validator.
const manifest=ts.createSourceFile('backup-manifest.ts',readFileSync('src/lib/backup-manifest.ts','utf8'),ts.ScriptTarget.Latest,true);
function inspect(node){
 assert.ok(!ts.isImportDeclaration(node)&&!ts.isImportEqualsDeclaration(node),'Manifesto não pode importar dependências');
 if(ts.isCallExpression(node)){
  const expr=node.expression;
  assert.ok(expr.kind!==ts.SyntaxKind.ImportKeyword&&!(ts.isIdentifier(expr)&&expr.text==='require')&&!(ts.isPropertyAccessExpression(expr)&&['from','rpc'].includes(expr.name.text)),'Manifesto não pode consultar banco');
 }
 ts.forEachChild(node,inspect);
}
inspect(manifest);
const walk=p=>readdirSync(p,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(join(p,e.name)):[join(p,e.name)]);
const violations=[];
for(const p of walk('src').filter(p=>/\.(ts|tsx)$/.test(p))){const text=readFileSync(p,'utf8');if(/['"]consumos_suplementacao['"]/.test(text)&&!allowed.has(p))violations.push(p);}
assert.deepEqual(violations,[],'Leitores não adaptados à exclusão de estornos');
for(const p of ['src/app/painel/custo-animal/page.tsx','src/app/painel/desempenho-nutricional/page.tsx','src/app/painel/nutricao/diario/page.tsx','src/app/painel/nutricao/comparar/page.tsx','src/app/painel/silos/page.tsx'])assert.ok(readFileSync(p,'utf8').includes('validConsumptionTable()'),p);
console.log('CONSUMPTION_READ_AUDIT: PASS');
