import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, mkdir, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { createFileIncludeResolver, extractDiagramMetadata, parseText, preprocessText } from '@inkstick/core';

const cli = fileURLToPath(new URL('../dist/cli.js', import.meta.url));
let root;
const run = (args, input) => spawnSync(process.execPath, [cli, ...args], {
  cwd: root, input, encoding: 'utf8', maxBuffer: 3_000_000,
});
const source = '!include inner/module.ink\n!include shared.ink\nLocker -- Ticket';

before(async () => {
  root = await mkdtemp(join(tmpdir(),'inkstick-cli-includes-'));
  for (const directory of ['main/inner','search','other']) await mkdir(join(root,directory),{recursive:true});
  await writeFile(join(root,'main/root.ink'),source);
  await writeFile(join(root,'main/inner/module.ink'),'!include nested.ink');
  await writeFile(join(root,'main/inner/nested.ink'),'class Locker');
  await writeFile(join(root,'search/shared.ink'),'class Ticket');
  await writeFile(join(root,'other/shared.ink'),'class Wrong');
  await writeFile(join(root,'main/invalid.ink'),'class Locker\n  Locker --|> Locker');
  await writeFile(join(root,'main/pages.ink'),'class Intake\nnewpage\nclass Handoff');
  await writeFile(join(root,'main/combined.ink'),'!include pages.ink');
  await symlink('shared.ink',join(root,'search/alias.ink'));
});
after(() => rm(root,{recursive:true,force:true}));

test('the SDK local resolver respects origins and canonicalizes symlink aliases', () => {
  const include = createFileIncludeResolver({ baseDirectory: root, paths: ['search','other'] });
  const result = preprocessText(source,{sourceName:join(root,'main/root.ink'),include});
  assert.equal(result.value.source,'class Locker\nclass Ticket\nLocker -- Ticket');
  assert.equal(result.value.lines[0].location.file,join(root,'main/inner/nested.ink'));
  const alias = preprocessText('!include shared.ink\n!include_once alias.ink',{include});
  assert.equal(alias.ok,false);
  assert.match(alias.diagnostics[0].message,/already included/);
  assert.equal(include({target:'https://example.org/diagram.ink',location:{line:1,column:1}}),undefined);
});

test('CLI preprocess and compile apply the ordered local module search before lowering', () => {
  const flags = ['--include-path','search','--include-path','other'];
  const expanded = run(['preprocess','main/root.ink',...flags,'--json']);
  assert.equal(expanded.status,0,expanded.stderr);
  assert.deepEqual(JSON.parse(expanded.stdout),{ok:true,source:'class Locker\nclass Ticket\nLocker -- Ticket',diagnostics:[],logs:[]});
  const compiled = run(['compile','main/root.ink',...flags]);
  assert.equal(compiled.status,0,compiled.stderr);
  assert.deepEqual(JSON.parse(compiled.stdout),parseText(JSON.parse(expanded.stdout).source));
});

test('CLI validation reports included file excerpts within the original operation', () => {
  const result=run(['validate','-','--json','--include-path','main'],'!include invalid.ink');
  assert.equal(result.status,1,result.stderr);
  const data=JSON.parse(result.stdout);
  assert.equal(data.diagnostics[0].location.file,join(root,'main/invalid.ink'));
  assert.equal(data.diagnostics[0].path,'edges.0');
  assert.equal(data.diagnostics[0].sourceLine,'  Locker --|> Locker');
  assert.equal(data.diagnostics[0].expansionTrace[0].line,1);
});

test('automatic CLI classification retains both pages introduced by a module', () => {
  const compiled=run(['compile','main/combined.ink']);
  assert.equal(compiled.status,0,compiled.stderr);
  const data=JSON.parse(compiled.stdout);
  assert.equal(data.type,'document-set');
  assert.deepEqual(data.documents.map(row=>row.diagram.nodes[0].id),['Intake','Handoff']);
  const output=run(['render','-','--page','2','--include-path','main','--metadata'],'!include pages.ink');
  assert.equal(output.status,0,output.stderr);
  assert.match(output.stdout,/Handoff/);
  assert.equal(extractDiagramMetadata(output.stdout).document.sourcePage.number,2);
});

test('CLI preserves complete source metadata through a local module and explicit include policy', async () => {
  const original='!include locker.ink!public\nclass Ticket';
  const module='@startuml(id=first)\nclass Hidden\n@enduml\n@startuml(id=public)\nclass Locker\n@enduml';
  await writeFile(join(root,'main/locker.ink'),module);
  const image=run(['render','-','--metadata','--include-path','main'],original);
  assert.equal(image.status,0,image.stderr);
  const record=extractDiagramMetadata(image.stdout);
  assert.equal(record.source,original);
  assert.equal(record.document,undefined);
  assert.deepEqual(record.model.nodes.map(node=>node.id),['Locker','Ticket']);
  const pinned=run(['preprocess','-','--json','--include-path','main','--include-behavior','plantuml-1.2026.8'],original);
  assert.equal(pinned.status,0,pinned.stderr);
  assert.match(JSON.parse(pinned.stdout).source,/Hidden/);
  assert.equal(JSON.parse(pinned.stdout).diagnostics[0].code,'text-include-compatibility');
  assert.equal(await readFile(join(root,'main/locker.ink'),'utf8'),module);
});
