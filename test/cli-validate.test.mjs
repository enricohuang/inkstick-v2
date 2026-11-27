import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { validate } from '@inkstick/core';

const cli = fileURLToPath(new URL('../dist/cli.js', import.meta.url));
const sample = await readFile(new URL('../examples/sequence.ink', import.meta.url), 'utf8');
const run = (args, input) => spawnSync(process.execPath, [cli, ...args], { input, encoding: 'utf8' });

test('validate reports structured SDK diagnostics and exit status', () => {
  const good = run(['validate', '-', '--json'], sample);
  assert.equal(good.status, 0, good.stderr);
  assert.deepEqual(JSON.parse(good.stdout), { ok: true, diagnostics: [] });
  const source = 'diagram class\n  class ';
  const bad = run(['validate', '-', '--json'], source);
  assert.equal(bad.status, 1);
  const { ok, diagnostics } = validate(source);
  assert.deepEqual(JSON.parse(bad.stdout), { ok, diagnostics });
});

test('validate provides a human-readable success and an actionable failure', () => {
  const good = run(['validate', '-'], sample);
  assert.equal(good.stdout, 'Valid diagram\n');
  const bad = run(['validate', '-'], '  participant ');
  assert.equal(bad.status, 1);
  assert.match(bad.stderr, /1:14:.*Expected a participant ID/);
  assert.match(bad.stderr, /Hint:/);
});

test('the CLI and build publish the same validation shape', async () => {
  const r = run(['schema']);
  assert.equal(r.status, 0, r.stderr);
  const schema = JSON.parse(await readFile(new URL('../schema/diagram-v1.json', import.meta.url), 'utf8'));
  const { $id, title, ...published } = schema;
  assert.deepEqual(JSON.parse(r.stdout), published);
});
