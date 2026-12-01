import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const cli = fileURLToPath(new URL('../dist/cli.js', import.meta.url));
const run = (cwd, ...args) => spawnSync(process.execPath, [cli, ...args], { cwd, encoding: 'utf8' });
const files = ['first.puml', 'broken.puml', 'next.puml'];

async function fixture(t) {
  const cwd = await mkdtemp(join(tmpdir(), 'inkstick-controls-'));
  t.after(() => rm(cwd, { recursive: true, force: true }));
  const bodies = ['class Parcel', 'class {', 'class Receipt'];
  for (const [index, file] of files.entries()) await writeFile(join(cwd,file), '@startuml\n' + bodies[index] + '\n@enduml\n');
  return cwd;
}

test('precheck validates all selected files before opening an output', async t => {
  const cwd = await fixture(t);
  await writeFile(join(cwd,'other-broken.puml'), '@startuml\nclass {\n@enduml\n');
  const result = run(cwd, 'render', ...files, 'other-broken.puml', '-failfast2', '--output-dir', 'artifacts', '--json');
  assert.equal(result.status, 1);
  assert.equal(result.stdout, '');
  const reports = result.stderr.trim().split('\n').map(line => JSON.parse(line));
  assert.deepEqual(reports.map(report => report.file), ['broken.puml', 'other-broken.puml']);
  assert.ok(reports.every(report => !report.ok && report.diagnostics[0].location.line === 2));
  await assert.rejects(stat(join(cwd,'artifacts')), { code: 'ENOENT' });
  const valid = run(cwd, 'render', files[0], files[2], '--check-before-run', '--output-dir', 'artifacts');
  assert.equal(valid.status, 0, valid.stderr);
  assert.deepEqual((await readdir(join(cwd,'artifacts'))).sort(), ['first.svg','next.svg']);
});

test('stop-on-error keeps the preceding result and skips the following input', async t => {
  const cwd = await fixture(t);
  const result = run(cwd, 'render', ...files, '-failfast', '--output-dir', 'artifacts', '--json');
  assert.equal(result.status, 1);
  assert.deepEqual(await readdir(join(cwd,'artifacts')), ['first.svg']);
  const check = run(cwd, 'validate', ...files, '--stop-on-error', '--json');
  assert.deepEqual(JSON.parse(check.stdout).results.map(({file,ok}) => [file,ok]), [['first.puml',true],['broken.puml',false]]);
});

test('standard reports keep source locations and require one report format', async t => {
  const cwd = await fixture(t);
  const single = run(cwd, 'validate', 'broken.puml', '-stdrpt');
  assert.equal(single.status, 1);
  assert.match(single.stdout, /broken\.puml:2:7:error:text-syntax:/);
  assert.match(single.stdout, /Hint: /);
  const verbose = run(cwd, 'render', 'broken.puml', '-stdrpt:1');
  assert.equal(verbose.status, 1);
  assert.match(verbose.stderr, /^protocolVersion=1\nstatus=ERROR\nfile=.*broken\.puml\nlineNumber=2\ncolumnNumber=7/m);
  const json = run(cwd, 'validate', 'broken.puml', '--report', 'verbose', '--json');
  assert.equal(json.stdout, '');
  assert.match(JSON.parse(json.stderr).diagnostics[0].message, /Choose --json or --report/);
});

test('one input matched by a pattern can use one explicit filename', async t => {
  const cwd = await fixture(t);
  const result = run(cwd, 'render', 'first*.puml', '-o', 'parcel.svg');
  assert.equal(result.status, 0, result.stderr);
  assert.match(await readFile(join(cwd,'parcel.svg'),'utf8'), />Parcel<\/text>/);
});
