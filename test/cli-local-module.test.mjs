import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { access, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const cli = fileURLToPath(new URL('../dist/cli.js', import.meta.url));
const example = fileURLToPath(new URL('../examples/cli-manifest-module.mjs', import.meta.url));
const model = { type: 'class', nodes: [{ kind: 'class', id: 'Manifest' }] };
const run = (...args) => spawnSync(process.execPath, [cli, ...args], { encoding: 'utf8', timeout: 20_000 });

test('CLI loads a default builder only with an explicit module option', async t => {
  const workspace = await mkdtemp(join(tmpdir(), 'inkstick-cli-module-'));
  t.after(() => rm(workspace, { recursive: true, force: true }));
  const local = join(workspace, 'cargo seal #receipt.mjs');
  const receipt = join(workspace, 'executed');
  await writeFile(local, [
    'import { writeFileSync } from "node:fs";',
    'writeFileSync(new URL("executed", import.meta.url), "yes");',
    'export default ' + JSON.stringify(model) + ';',
  ].join('\n'));
  for (const [args, error] of [
    [['compile', local], /pass --module/],
    [['compile', local, '--module', '--input-format', 'json'], /cannot be combined/],
    [['encode', local, '--module'], /--module applies/],
    [['preprocess', local, '--module'], /--module applies/],
    [['compile', '-', '--module'], /requires a local module file/],
  ]) {
    const result = run(...args);
    assert.equal(result.status, 1, result.stderr);
    assert.match(result.stderr, error);
    await assert.rejects(access(receipt));
  }
  const modelResult = run('compile', local, '--module');
  assert.equal(modelResult.status, 0, modelResult.stderr);
  assert.equal(JSON.parse(modelResult.stdout).nodes[0].id, 'Manifest');
  assert.equal(await readFile(receipt, 'utf8'), 'yes');
  const svg = join(workspace, 'manifest.svg');
  const rendered = run('render', example, '--module', '-o', svg);
  assert.equal(rendered.status, 0, rendered.stderr);
  assert.match(await readFile(svg, 'utf8'), /Cargo seal/);
});

test('directory validation selects module suffixes only in module mode', async t => {
  const workspace = await mkdtemp(join(tmpdir(), 'inkstick-cli-module-batch-'));
  t.after(() => rm(workspace, { recursive: true, force: true }));
  const module = join(workspace, 'manifest.cjs');
  const source = join(workspace, 'manifest.ink');
  await Promise.all([writeFile(module, 'module.exports = ' + JSON.stringify(model)), writeFile(source, 'class Manifest\n')]);
  for (const [args, selected] of [[['--module'], module], [[], source]]) {
    const result = run('validate', workspace, '--json', ...args);
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(JSON.parse(result.stdout).results.map(entry => [entry.file, entry.ok]), [[selected, true]]);
  }
});
