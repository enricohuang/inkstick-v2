import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { extractDiagramMetadata } from '@inkstick/core';

const cli = fileURLToPath(new URL('../dist/cli.js', import.meta.url));
const run = (args, input, cwd) => spawnSync(process.execPath, [cli, ...args], { input, cwd, encoding: 'utf8' });
const latin = 'title Colis reçu\nclass Dispatch';
const bytes = Buffer.from(latin, 'latin1');
const success = result => { assert.equal(result.status, 0, result.stderr); return result.stdout; };

test('compile, validate, preprocess and render consume the selected source charset', async t => {
  const cwd = await mkdtemp(join(tmpdir(), 'inkstick-charset-'));
  t.after(() => rm(cwd, { recursive: true, force: true }));
  await writeFile(join(cwd, 'dispatch.ink'), bytes);
  const model = JSON.parse(success(run(['compile', 'dispatch.ink', '--charset', 'ISO-8859-1', '--json'], undefined, cwd)));
  assert.equal(model.title, 'Colis reçu');
  assert.equal(JSON.parse(success(run(['validate', '-', '--json', '-charset', 'latin1'], bytes))).ok, true);
  assert.equal(success(run(['preprocess', '-', '--charset', 'ISO-8859-1'], bytes)).trimEnd(), latin);
  const svg = success(run(['render', '-', '--charset', 'ISO-8859-1', '--metadata', '--json'], bytes));
  assert.equal(extractDiagramMetadata(svg).source, latin);
  assert.equal(extractDiagramMetadata(svg).model.title, 'Colis reçu');
});

test('configuration and metadata-token authoring use the selected decoder', async t => {
  const cwd = await mkdtemp(join(tmpdir(), 'inkstick-config-charset-'));
  t.after(() => rm(cwd, { recursive: true, force: true }));
  await writeFile(join(cwd, 'appearance.cfg'), Buffer.from('title Protocole signé', 'latin1'));
  await writeFile(join(cwd, 'dispatch.ink'), Buffer.from('class Dispatch', 'latin1'));
  const configured = JSON.parse(success(run(['compile', 'dispatch.ink', '--charset', 'ISO-8859-1', '--config', 'appearance.cfg'], undefined, cwd)));
  assert.equal(configured.title, 'Protocole signé');
  const token = success(run(['encode', '-', '--charset', 'ISO-8859-1', '--encoding', 'hex'], bytes)).trim();
  assert.equal(success(run(['decode', token])), latin);
  const utf16 = Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from('title 東京\nclass Dispatch', 'utf16le')]);
  assert.equal(JSON.parse(success(run(['compile', '-', '--charset', 'UTF-16'], utf16))).title, '東京');
});

test('byte errors have physical locations and preserve the output target', async t => {
  const cwd = await mkdtemp(join(tmpdir(), 'inkstick-invalid-charset-'));
  t.after(() => rm(cwd, { recursive: true, force: true }));
  await writeFile(join(cwd, 'dispatch.ink'), bytes);
  await writeFile(join(cwd, 'stable.svg'), 'previous output');
  for (const [source, supplied, id] of [['dispatch.ink', undefined, join(cwd, 'dispatch.ink')], ['-', bytes, '<stdin>']]) {
    const result = run(['render', source, '--json', '-o', 'stable.svg'], supplied, cwd);
    assert.equal(result.status, 1);
    const [issue] = JSON.parse(result.stderr).diagnostics;
    assert.equal(issue.code, 'source-encoding');
    assert.deepEqual(issue.location, { file: id, column: 1, line: 1 });
    assert.equal(await readFile(join(cwd, 'stable.svg'), 'utf8'), 'previous output');
  }
  const rejected = run(['compile', '-', '--charset', 'not-a-charset', '--json'], bytes);
  assert.equal(JSON.parse(rejected.stderr).diagnostics[0].code, 'source-encoding');
  const unrelated = run(['schema', '--charset', 'latin1']);
  assert.notEqual(unrelated.status, 0);
  assert.match(unrelated.stderr, /--charset applies to source input/);
});
