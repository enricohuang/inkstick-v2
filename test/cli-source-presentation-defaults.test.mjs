import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import test from 'node:test';
const cli=new URL('../dist/cli.js',import.meta.url).pathname;
const source='class Intake\nclass Dispatch\nIntake --> Dispatch : manifest';
const run=(command, ...args)=>spawnSync(process.execPath,[cli,command,'-',...args],{input:source,encoding:'utf8'});

test('CLI replaces the previous value for each source key before applying source precedence',()=>{
  const compiled=run('compile','-Playout=elk','-Playout=vizjs','-Snodesep=36','-Snodesep=28','--skinparam','ranksep=76');
  assert.equal(compiled.status,0,compiled.stderr);
  assert.deepEqual(JSON.parse(compiled.stdout).layoutOptions,{engine:'graphviz',nodeSpacing:28,rankSpacing:76});
  const expanded=run('preprocess','--pragma','layout=elk','--skinparam','ranksep=76');
  assert.equal(expanded.status,0,expanded.stderr);
  assert.match(expanded.stdout,/!pragma layout elk\r?\nskinparamlocked ranksep 76/);
});

test('invalid keys report a physical command-line source origin',()=>{
  const validation=run('validate','--json','--pragma','layout=imaginary');
  assert.equal(validation.status,0,validation.stderr);
  const [warning]=JSON.parse(validation.stdout).diagnostics;
  assert.equal(warning.code,'text-pragma-noop');
  assert.equal(warning.location.file,'<command-line>');
  assert.equal(warning.location.line,1);
});
