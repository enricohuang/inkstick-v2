import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { access, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const cli = fileURLToPath(new URL('../dist/cli.js', import.meta.url));
const run = (input, ...args) => spawnSync(process.execPath, [cli, ...args], { input, encoding: 'utf8', timeout: 30_000 });

test('preprocess aliases share stdout, logs and explicit destinations', async t => {
  const source = '!$name = "Dock"\n!dump_memory\nclass $name\n';
  const ordinary = run(source, 'preprocess', '-', '--json', '--verbose');
  assert.equal(ordinary.status, 0, ordinary.stderr);
  assert.equal(JSON.parse(ordinary.stdout).source.trim(), 'class Dock');
  for (const flags of [['--format', 'preproc'], ['--preproc'], ['-preproc']]) {
    const aliased = run(source, 'render', '-', '--json', '-verbose', ...flags);
    assert.equal(aliased.status, 0, aliased.stderr);
    assert.equal(aliased.stdout, ordinary.stdout);
    assert.equal(aliased.stderr, ordinary.stderr);
  }
  const directory = await mkdtemp(join(tmpdir(), 'inkstick-source-operations-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const output = join(directory, 'expanded.ink');
  const result = run(source, 'render', '-', '--preproc', '-o', output);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout, '');
  assert.equal((await readFile(output, 'utf8')).trim(), 'class Dock');
  assert.equal(run(undefined, '--help-more').stdout, run(undefined, '--help').stdout);
});

test('check-syntax reports every selected input without opening a drawing destination', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'inkstick-syntax-check-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const valid = join(directory, 'dispatch.ink');
  const invalid = join(directory, 'damaged.ink');
  await Promise.all([writeFile(valid, 'class Dispatch\n'), writeFile(invalid, 'class \n')]);
  const pattern = join(directory, '*.ink');
  const ordinary = run(undefined, 'validate', pattern, '--json');
  const alias = run(undefined, 'render', pattern, '--check-syntax', '--json');
  assert.equal(alias.status, 1, alias.stderr);
  assert.equal(alias.stdout, ordinary.stdout);
  assert.deepEqual(JSON.parse(alias.stdout).results.map(item => item.ok), [false, true]);
  const target = join(directory, 'report.png');
  const accepted = run(undefined, 'render', valid, '--check-syntax', '--format', 'png', '-o', target);
  assert.equal(accepted.status, 0, accepted.stderr);
  await assert.rejects(access(target));
  await assert.rejects(access(join(directory, 'dispatch.svg')));
});
