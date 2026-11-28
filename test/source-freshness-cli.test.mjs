import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, readFile, rm, stat, utimes, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { extractDiagramMetadata } from '@inkstick/core';

const cli=fileURLToPath(new URL('../dist/cli.js',import.meta.url));
const source='Desk -> Locker: Scan ticket\nLocker --> Desk: Ready';
const stamp=new Date('2002-03-04T05:06:07Z');
const run=(args,input)=>spawnSync(process.execPath,[cli,...args],{input,maxBuffer:3_000_000});
function ok(outcome) { assert.equal(outcome.status,0,outcome.stderr.toString()); return outcome; }
async function directory(work) {
  const temporary=await mkdtemp(join(tmpdir(),'inkstick-freshness-'));
  try { await work(temporary); } finally { await rm(temporary,{recursive:true,force:true}); }
}

test('each CLI freshness spelling preserves a known old timestamp on a hit', async()=>directory(async root=>{
  const path=join(root,'selection.svg');
  const render=flag=>run(['render','-',flag,'-o',path],source);
  ok(render('--skip-fresh'));
  const bytes=await readFile(path);
  assert.ok(extractDiagramMetadata(bytes).renderFingerprint);
  for (const flag of ['--skip-fresh','-checkmetadata','--checkmetadata']) {
    await utimes(path,stamp,stamp);
    const outcome=ok(render(flag));
    assert.match(outcome.stderr.toString(),/Skipped fresh output/);
    assert.equal((await stat(path)).mtimeMs,stamp.valueOf());
    assert.deepEqual(await readFile(path),bytes);
  }
}));

test('changed source text and legacy or corrupt receipts are refreshed', async()=>directory(async root=>{
  const path=join(root,'view.svg');
  ok(run(['render','-','--metadata','-o',path],source));
  assert.equal(extractDiagramMetadata(await readFile(path)).renderFingerprint,undefined);
  const render=input=>run(['render','-','--skip-fresh','-o',path],input);
  ok(render(source));
  assert.ok(extractDiagramMetadata(await readFile(path)).renderFingerprint);
  const changed=source.replace('\n','\n\' calibration\n');
  await utimes(path,stamp,stamp);
  ok(render(changed));
  assert.notEqual((await stat(path)).mtimeMs,stamp.valueOf());
  assert.equal(extractDiagramMetadata(await readFile(path)).source,changed);
  await writeFile(path,'damaged');
  ok(render(changed));
  assert.equal(extractDiagramMetadata(await readFile(path)).source,changed);
}));

test('invalid current authoring preserves the prior output', async()=>directory(async root=>{
  const path=join(root,'prior.png'), args=['render','-','--skip-fresh','--format','png','-o',path];
  ok(run(args,source));
  const bytes=await readFile(path);
  await utimes(path,stamp,stamp);
  const outcome=run(args,'uml 99.0\nclass Ticket');
  assert.equal(outcome.status,1);
  assert.equal((await stat(path)).mtimeMs,stamp.valueOf());
  assert.deepEqual(await readFile(path),bytes);
}));

test('a named packet preserves unaffected siblings and same-name source scopes', async()=>directory(async root=>{
  const before='@startuml(id=first) intake\nclass Ticket\n@enduml\n@startuml(id=second) review\nclass Locker\n@enduml';
  const args=['render','-','--skip-fresh','--output-dir',root];
  ok(run(args,before));
  const first=join(root,'intake.svg'), second=join(root,'review.svg');
  for (const file of [first,second]) await utimes(file,stamp,stamp);
  const changed=before.replace('class Locker','class Rack');
  ok(run(args,changed));
  assert.equal((await stat(first)).mtimeMs,stamp.valueOf());
  assert.notEqual((await stat(second)).mtimeMs,stamp.valueOf());
  assert.equal(extractDiagramMetadata(await readFile(first)).source,before);
  assert.equal(extractDiagramMetadata(await readFile(second)).source,changed);
}));

test('a physically selected PNG carries its local page and raster-scale receipt', async()=>directory(async root=>{
  const path=join(root,'second.png'), text='page 2x2\nclass Parcel\nclass Locker\nParcel -- Locker';
  const options=['render','-','--skip-fresh','--format','png','--page','2','--scale','1.5','-o',path];
  ok(run(options,text));
  const record=extractDiagramMetadata(await readFile(path));
  assert.equal(record.renderFingerprint.page,2);
  assert.equal(record.renderFingerprint.scale,1.5);
  await utimes(path,stamp,stamp);
  ok(run(options,text));
  assert.equal((await stat(path)).mtimeMs,stamp.valueOf());
}));

test('stdout always carries a fresh image and explicit metadata off regenerates output', async()=>directory(async root=>{
  const out=ok(run(['render','-','--skip-fresh'],source)).stdout;
  assert.ok(extractDiagramMetadata(out).renderFingerprint);
  const path=join(root,'plain.svg'), options=['render','-','--skip-fresh','--no-metadata','-o',path];
  ok(run(options,source));
  await utimes(path,stamp,stamp);
  ok(run(options,source));
  assert.notEqual((await stat(path)).mtimeMs,stamp.valueOf());
  assert.equal(extractDiagramMetadata(await readFile(path)),undefined);
}));
