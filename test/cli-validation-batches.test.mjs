import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtemp, mkdir, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const cli = fileURLToPath(new URL('../dist/cli.js', import.meta.url));
const exec = promisify(execFile);
const invoke = (cwd, ...args) => exec(process.execPath, [cli, 'validate', ...args, '--json'], { cwd });

async function fixture(t) {
  const dir = await mkdtemp(join(tmpdir(), 'inkstick-validation-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  await mkdir(join(dir, 'samples', 'nested'), { recursive: true });
  for (const name of ['a.ink', 'space name.ink', 'nested/b.ink', 'nested/skip.ink', 'ignored.tmp']) {
    await writeFile(join(dir, 'samples', name), 'class Receipt\nclass Parcel\nReceipt -- Parcel');
  }
  return dir;
}

test('quoted wildcards and repeatable exclusions select distinct paths in authored order', async t => {
  const dir = await fixture(t);
  const { stdout } = await invoke(dir, 'samples/nested/b.ink', 'samples/**/*.ink', 'samples/a.ink',
    '--exclude', '**/skip*', '-x', '**/space*');
  const result = JSON.parse(stdout);
  assert.equal(result.ok, true);
  assert.deepEqual(result.results.map(row => row.file), [join('samples','nested','b.ink'), join('samples','a.ink')]);
  const single = JSON.parse((await invoke(dir, 'samples/a.ink')).stdout);
  assert.deepEqual(single, { ok: true, diagnostics: [] });
});

test('a directory batch reports an invalid file and then validates later inputs', async t => {
  const dir = await fixture(t);
  await writeFile(join(dir, 'samples','a.ink'), 'diagram class\nclass {');
  await assert.rejects(invoke(dir, 'samples', '--recursive'), error => {
    const report = JSON.parse(error.stdout);
    assert.equal(error.code, 1);
    assert.equal(report.ok, false);
    assert.deepEqual(report.results.map(row => [row.file, row.ok]), [
      [join('samples','a.ink'), false], [join('samples','nested','b.ink'), true],
      [join('samples','nested','skip.ink'), true], [join('samples','space name.ink'), true],
    ]);
    assert.ok(report.results[0].diagnostics.some(diagnostic => diagnostic.location?.line === 2 && diagnostic.hint));
    return true;
  });
});

test('walking a recursive glob terminates at a symlink cycle and retains explicit aliases', async t => {
  const dir = await fixture(t);
  await symlink(join(dir,'samples'), join(dir,'samples','nested','cycle'), 'junction');
  await symlink(join(dir,'samples','a.ink'), join(dir,'alias.ink'), 'file');
  const report = JSON.parse((await invoke(dir, 'alias.ink', 'samples/**.ink')).stdout);
  assert.equal(report.results[0].file, 'alias.ink');
  assert.equal(report.results.length, 5);
});

test('empty matches and mixed stdin produce actionable errors', async t => {
  const dir = await fixture(t);
  for (const [args, message] of [
    [['samples/*.bad'], /No source files match/],
    [['samples/*.ink','-x','**'], /No source files remain/],
    [['-', 'samples/a.ink'], /Stdin cannot/],
  ]) await assert.rejects(invoke(dir, ...args), error => {
    const report = JSON.parse(error.stderr);
    return error.code === 1 && message.test(report.diagnostics[0].message) && Boolean(report.diagnostics[0].hint);
  });
});
