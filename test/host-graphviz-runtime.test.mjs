import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import test from 'node:test';
import { checkGraphviz,graphvizProcessIdentity,GraphvizProcessError } from '@inkstick/core';

const dot=process.env.INKSTICK_TEST_DOT ?? '/usr/bin/dot';
test('absolute Graphviz requests fail strictly unless availability fallback is explicit',async()=>{
  const executable='/missing-graphviz-installation/dot';
  assert.throws(()=>graphvizProcessIdentity({executable}),error=>error instanceof GraphvizProcessError&&error.diagnostics[0].code==='graphviz-executable');
  assert.throws(()=>graphvizProcessIdentity({executable,timeoutMs:0}),RangeError);
  const confirmed=await checkGraphviz({executable,fallback:'available'});
  assert.equal(confirmed.fallback,true);
  assert.equal(confirmed.requestedExecutable,executable);
  assert.ok(confirmed.kind==='wasm'?confirmed.jsonLayout:confirmed.plainLayout);
});

test('the installed program runs actual plain layout and retains its invocation identity',{skip:!existsSync(dot)},async()=>{
  const checked=await checkGraphviz({executable:dot,cacheKey:'warehouse'});
  assert.equal(checked.kind,'process');assert.equal(checked.executable,dot);
  assert.equal(checked.plainLayout,true);assert.match(checked.version,/graphviz version/i);
  assert.match(checked.sha256,/^[0-9a-f]{64}$/);assert.equal(checked.cacheKey,'warehouse');
});
