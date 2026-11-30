import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtemp,readFile,rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const cli=fileURLToPath(new URL('../dist/cli.js',import.meta.url));
const source='class Depot\nclass Dock\nDepot --> Dock : dispatch';
async function withFolder(run){
  const cwd=await mkdtemp(join(tmpdir(),'inkstick-trace-'));
  try {await run(cwd);} finally{await rm(cwd,{recursive:true,force:true});}
}
async function verify(folder){
  const manifest=JSON.parse(await readFile(join(folder,'trace.json'),'utf8'));
  assert.equal(manifest.version,1);
  for(const entry of manifest.artifacts){
    const bytes=await readFile(join(folder,entry.fileName));
    assert.equal(entry.bytes,bytes.length);
    assert.equal(entry.sha256,createHash('sha256').update(bytes).digest('hex'));
  }
  return manifest;
}

test('CLI emits a hashed trace directory without mixing debug bytes into stdout',()=>withFolder(async cwd=>{
  const svg=execFileSync(process.execPath,[cli,'render','-','-Psvek_trace=on'],{input:source,cwd,encoding:'utf8',stdio:['pipe','pipe','pipe']});
  assert.match(svg,/^<svg/);
  const manifest=await verify(join(cwd,'inkstick.trace'));
  assert.equal(manifest.passes[0].provider,'elk');
}));

test('trace sidecars accompany explicitly selected page outputs and bypass freshness',()=>withFolder(async cwd=>{
  const out=join(cwd,'dispatch.svg');
  const input='!pragma svek_trace on\npage 2x1\n'+source;
  const command=[cli,'render','-','--page','2','--skip-fresh','-o',out];
  for(let index=0;index<2;index++){
    execFileSync(process.execPath,command,{input,cwd,stdio:['pipe','pipe','pipe']});
    await verify(out+'.trace');
    await rm(out+'.trace',{recursive:true,force:true});
  }
  assert.match(await readFile(out,'utf8'),/data-page-number="2"/);
}));
