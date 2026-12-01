import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdir, mkdtemp, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { extractDiagramMetadata, parseText, render, rendererNames } from '@inkstick/core';

const cli = fileURLToPath(new URL('../dist/cli.js', import.meta.url));
const exec = promisify(execFile);
const run = (dir, ...args) => exec(process.execPath, [cli, 'render', ...args], { cwd: dir });
const sources = {
  'samples/parcel.ink': 'class Parcel\nclass Label\nParcel -- Label',
  'samples/nested/receipt.ink': 'class Receipt\nclass Stamp\nReceipt -- Stamp',
  'samples/nested/skip.ink': 'class Ignore',
};

async function fixture(t) {
  const dir = await mkdtemp(join(tmpdir(), 'inkstick-render-batch-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  await mkdir(join(dir, 'samples', 'nested'), { recursive: true });
  for (const [name, source] of Object.entries(sources)) await writeFile(join(dir, name), source);
  return dir;
}

for (const renderer of rendererNames) test(renderer + ' renders selected local inputs like individual SDK drawings', async t => {
  const dir = await fixture(t);
  const output = join(dir, 'pictures');
  await run(dir, 'samples/**/*.ink', '-x', '**/skip*', '--renderer', renderer, '--no-metadata', '--output-dir', output);
  assert.deepEqual((await readdir(output)).sort(), ['parcel.svg', 'receipt.svg']);
  for (const [name, source] of Object.entries(sources).slice(0, 2)) {
    const file = join(output, name.split('/').at(-1).replace('.ink', '.svg'));
    assert.equal(await readFile(file, 'utf8'), (await render(source, { renderer, metadata: false })).svg);
  }
});

test('relative destinations follow batch sources and one explicit file still uses the current directory', async t => {
  const dir = await fixture(t);
  await run(dir, 'samples/parcel.ink', 'samples/nested/receipt.ink', '--output-dir', 'preview', '--metadata');
  for (const [file, source] of [
    ['samples/preview/parcel.svg', sources['samples/parcel.ink']],
    ['samples/nested/preview/receipt.svg', sources['samples/nested/receipt.ink']],
  ]) {
    const bytes = await readFile(join(dir,file));
    assert.deepEqual(extractDiagramMetadata(bytes).model, parseText(source));
  }
  await run(dir, 'samples/parcel.ink', '--output-dir', 'single');
  assert.deepEqual(await readdir(join(dir, 'single')), ['parcel.svg']);
});

test('render failures report the selected source and preserve later outputs', async t => {
  const dir = await fixture(t);
  await writeFile(join(dir,'samples','invalid.ink'), 'diagram class\nclass {');
  await assert.rejects(run(dir, 'samples/invalid.ink', 'samples/parcel.ink', '--output-dir', 'preview', '--json'), error => {
    assert.equal(error.code, 1);
    const report = JSON.parse(error.stderr.split('\n').find(line => line.startsWith('{')));
    assert.equal(report.file, 'samples/invalid.ink');
    assert.ok(report.diagnostics[0].location.line === 2);
    return true;
  });
  assert.deepEqual(await readdir(join(dir,'samples','preview')), ['parcel.svg']);
});

test('a second batch reuses current outputs independently with --skip-fresh', async t => {
  const dir = await fixture(t);
  const output = join(dir,'fresh');
  const arguments_ = ['samples/parcel.ink', 'samples/nested/receipt.ink', '--output-dir', output, '--skip-fresh'];
  await run(dir, ...arguments_);
  const artifact = join(output,'parcel.svg');
  const time = (await stat(artifact)).mtimeMs;
  const result = await run(dir, ...arguments_);
  assert.match(result.stderr, /Skipped fresh output/);
  assert.equal((await stat(artifact)).mtimeMs, time);
  await assert.rejects(run(dir, ...arguments_.slice(0,2), '-o', 'one.svg'), /Multiple inputs need/);
});
