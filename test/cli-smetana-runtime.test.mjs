import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { createRenderFingerprint,parseText } from '@inkstick/core';

const cli=new URL('../dist/cli.js',import.meta.url).pathname;
const fixture=new URL('../examples/smetana-source.ink',import.meta.url).pathname;
const jar=process.env.INKSTICK_TEST_SMETANA_JAR;
const run=(params,env={})=>spawnSync(process.execPath,[cli,...params],{encoding:'utf8',env:{...process.env,INKSTICK_SMETANA_JAR:undefined,...env}});

test('Smetana source compiles without a local host and missing runtime checks diagnose the required option',()=>{
  const validation=run(['validate',fixture,'--json']);
  assert.equal(validation.status,0,validation.stderr);
  assert.equal(run(['check-smetana','--json']).status,1);
  const compile=run(['compile',fixture,'--smetana-jar','/unresolved.jar']);
  assert.equal(compile.status,0,compile.stderr);
  assert.equal(JSON.parse(compile.stdout).layoutOptions.engine,'smetana');
});

test('CLI trust configuration feeds rendering and changes freshness when the runtime identity changes',{skip:!jar},async()=>{
  const probe=run(['check-smetana','--json'],{INKSTICK_SMETANA_JAR:jar});
  assert.equal(probe.status,0,probe.stderr);
  assert.equal(JSON.parse(probe.stdout).measuredBoxLayout,true);
  const folder=await mkdtemp(join(tmpdir(),'inkstick-native-cli-'));
  try {
    const out=join(folder,'handoff.svg');
    const args=['render',fixture,'--smetana-jar',jar,'-o',out,'--skip-fresh'];
    const first=run(args); assert.equal(first.status,0,first.stderr);
    const second=run(args); assert.equal(second.status,0,second.stderr);
    assert.match(second.stderr,/Skipped fresh output/);
    const svg=await readFile(out,'utf8');
    assert.match(svg,/handoff manifest/);assert.ok(!svg.includes(jar));
    const model=parseText(await readFile(fixture,'utf8'));
    assert.notEqual(createRenderFingerprint(model,{smetana:{jar}}).engine,
      createRenderFingerprint(model,{smetana:{jar,cacheKey:'changed'}}).engine);
  } finally { await rm(folder,{recursive:true,force:true}); }
});
