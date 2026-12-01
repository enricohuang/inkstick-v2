import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmod, mkdtemp, readFile, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { compileText, imageToSprite, render, spriteSource } from '@inkstick/core';

const cli = fileURLToPath(new URL('../dist/cli.js', import.meta.url));
const artwork = fileURLToPath(new URL('../examples/receiving-stamp.svg', import.meta.url));
const call = (...args) => spawnSync(process.execPath, [cli, ...args], { encoding: 'utf8' });

test('local sprite encoding uses the SDK and replays the compressed declaration', async () => {
  const bytes = await readFile(artwork);
  const bitmap = imageToSprite(bytes, 8);
  const expected = spriteSource(bitmap, { name: 'receipt', compressed: true });
  const result = call('sprite', artwork, '--levels', '8', '--name', 'receipt', '--compressed', '--json');
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), { source: expected, sprite: bitmap });
  const authored = expected + 'Clerk -> Desk: Delivered <$receipt>';
  const model = compileText(authored);
  assert.equal(model.ok, true);
  assert.deepEqual(model.input.sprites.receipt, bitmap);
  assert.match((await render(model.input)).svg, /data-sprite="receipt"/);
});

test('local sprite names derive from the file and read-only output retains overwrite protection', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'inkstick-sprite-cli-'));
  try {
    const file = join(directory, 'receipt.ink');
    const first = call('sprite', artwork, '-o', file);
    assert.equal(first.status, 0, first.stderr);
    const declaration = await readFile(file, 'utf8');
    assert.match(declaration, /^sprite \$receiving-stamp \[12x8\/16\]/);
    await chmod(file, 0o444);
    assert.equal(call('sprite', artwork, '--levels', '4', '-o', file).status, 1);
    assert.equal(await readFile(file, 'utf8'), declaration);
    const replace = call('sprite', artwork, '--levels', '4', '-o', file, '--overwrite');
    assert.equal(replace.status, 0, replace.stderr);
    assert.match(await readFile(file, 'utf8'), /^sprite \$receiving-stamp \[12x8\/4\]/);
    assert.equal((await stat(file)).mode & 0o777, 0o444);
    assert.match(call('sprite', artwork, '--levels', '2').stderr, /--levels must be 4, 8 or 16/);
    assert.equal(call('sprite', '-').status, 1);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
