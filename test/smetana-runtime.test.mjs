import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { checkSmetana,SmetanaError,smetanaIdentity } from '@inkstick/core';

const root=new URL('../',import.meta.url);
const provenance=JSON.parse(await readFile(new URL('assets/inkstick-smetana-bridge.json',root),'utf8'));
const hash=async path=>createHash('sha256').update(await readFile(new URL(path,root))).digest('hex');
const jar=process.env.INKSTICK_TEST_SMETANA_JAR;

test('the owned bridge and its packaged Java sources match the public provenance',async()=>{
  assert.equal(await hash(provenance.artifact),provenance.sha256);
  for(const [file,sha] of Object.entries(provenance.sources))assert.equal(await hash(file),sha);
});

test('missing runtimes and invalid process limits are actionable',async()=>{
  assert.throws(()=>smetanaIdentity({jar:''}),RangeError);
  assert.throws(()=>smetanaIdentity({jar:'/no-such-local-diagram-runtime.jar'}),error=>error instanceof SmetanaError && error.diagnostics[0].code==='smetana-runtime');
  assert.throws(()=>smetanaIdentity({jar:'probe.jar',timeoutMs:0}),RangeError);
});

test('the pinned external runtime actually places two measured boxes',{skip:!jar},async()=>{
  const value=await checkSmetana({jar,cacheKey:'dock'});
  assert.equal(value.kind,'smetana');
  assert.equal(value.jarSha256,provenance.testedRuntime.sha256);
  assert.equal(value.bridgeSha256,provenance.sha256);
  assert.equal(value.cacheKey,'dock');
  assert.equal(value.measuredBoxLayout,true);
});
