import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  compileText, parseText, preprocessText, preprocessTextAsync, preprocessingCapabilities, render,
} from '@inkstick/core';

const source = await readFile(new URL('../examples/runtime-context.ink', import.meta.url), 'utf8');
const packageInfo = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));
const expand = (input, options) => {
  const result = preprocessText(input, options);
  assert.equal(result.ok, true, JSON.stringify(result.diagnostics));
  return result.value.source;
};

test('explicit environment lookup is case-sensitive and uses only supplied names', () => {
  const environment = { Route: 'Morning', BROKEN: '%now()', ['__proto__']: 'an ordinary name' };
  const calls = '[%getenv("ROUTE")], [%getenv("Route")], [%getenv("BROKEN")], [%getenv("__proto__")]';
  assert.equal(expand(calls, { runtime: { environment } }), '[], [Morning], [%now()], [an ordinary name]');
  assert.equal(expand('[%getenv("PATH")] [%getenv("Route")]'), '[] []');
  assert.ok(preprocessingCapabilities.builtins.includes('%getenv'));
});

test('runtime data is snapshotted before an asynchronous module resolver runs', async () => {
  const runtime = { version: 'preview', environment: { TASK: 'Queue' } };
  const result = await preprocessTextAsync('!include job.ink', {
    runtime, include: async () => {
      runtime.environment.TASK = 'Later';
      runtime.version = 'changed';
      return { id: 'job.ink', source: '%getenv("TASK") %version()' };
    },
  });
  assert.equal(result.value.source, 'Queue preview');
  assert.deepEqual(runtime, { version: 'changed', environment: { TASK: 'Later' } });
});

test('the default version stays aligned with the package and an override affects only generated text', () => {
  assert.equal(expand('%version()'), packageInfo.version);
  assert.equal(expand('[%version()]', { runtime: { version: '' } }), '[]');
  const plain = parseText(source);
  const custom = parseText(source, { runtime: { version: 'release-candidate' } });
  assert.equal(plain.caption.text, 'Source frontend ' + packageInfo.version);
  assert.equal(custom.caption.text, 'Source frontend release-candidate');
  assert.deepEqual({ ...custom, caption: plain.caption }, plain);
});

test('environment map and version validation use located, bounded failures', () => {
  for (const value of [{ environment: [] }, { environment: { '': 'x' } },
    { environment: { 'nul\0key': 'x' } }, { environment: { entry: 7 } }, { version: 'v'.repeat(8001) }]) {
    const outcome = compileText('A -> B: Test', { runtime: value });
    assert.equal(outcome.ok, false);
    assert.equal(outcome.diagnostics[0].code, 'text-syntax');
    assert.deepEqual(outcome.diagnostics[0].location, { line: 1, column: 1 });
  }
  for (const environment of [{ VALUE: 'v'.repeat(199_996) }, Object.fromEntries(
    Array.from({ length: 1001 }, (_, index) => ['name' + index, '']),
  )]) {
    const outcome = preprocessText('%version()', { runtime: { environment } });
    assert.equal(outcome.diagnostics[0].code, 'text-unsupported');
    assert.match(outcome.diagnostics[0].message, /1000 entries\/200000 characters/);
  }
});

test('argument counts reject incomplete or extra calls at the source token', () => {
  for (const [call, name] of [['%getenv()', '%getenv'], ['%getenv("A","B")', '%getenv'], ['%version("1")', '%version']]) {
    const outcome = compileText('A -> B: ' + call);
    assert.equal(outcome.diagnostics[0].message, 'Invalid argument count for ' + name + '.');
    assert.equal(outcome.diagnostics[0].location.column, 9);
  }
});

test('the rendered example uses the supplied value and has the same SVG as canonical JSON', async () => {
  const options = { runtime: { version: '1.2.3', environment: { ROUTE: 'Express' } } };
  const actual = parseText(source, options);
  assert.equal(actual.events[0].label, 'Use route Express');
  assert.equal(parseText(source).events[0].label, 'Use route Standard');
  for (const renderer of ['inkstick', 'excalidraw']) {
    assert.equal((await render(source, { renderer, preprocess: options })).svg, (await render(actual, { renderer })).svg);
  }
});

test('CLI entries preserve equals and allow an explicitly empty value', () => {
  const cli = fileURLToPath(new URL('../dist/cli.js', import.meta.url));
  const input = 'A -> B: [%getenv("PATH")] [%getenv("ROUTE")] [%getenv("EMPTY")] %version()';
  const bytes = execFileSync(process.execPath, [cli, 'compile', '-', '--env', 'ROUTE=East=Express',
    '--env', 'EMPTY=', '--runtime-version', 'draft'], { input, encoding: 'utf8' });
  assert.equal(JSON.parse(bytes).events[0].label, '[] [East=Express] [] draft');
  const invalid = spawnSync(process.execPath, [cli, 'compile', '-', '--env', 'MISSING'], { input, encoding: 'utf8' });
  assert.equal(invalid.status, 1);
  assert.match(invalid.stderr, /--env requires NAME=VALUE/);
});
