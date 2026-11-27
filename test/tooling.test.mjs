import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { pruneBuild } from '../scripts/prune-build.mjs';
import { buildFingerprint, updateFingerprint } from '../scripts/build-fingerprint.mjs';

test('the actual build identity matches the entry points and current inputs', async () => {
  const root = new URL('../', import.meta.url).pathname;
  assert.deepEqual(await updateFingerprint({ check: true, root }), await buildFingerprint(root));
});

test('the packaging check refuses a stale source build or missing entry point', async t => {
  const root = await mkdtemp(join(tmpdir(), 'inkstick-build-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  for (const dir of ['assets', 'dist', 'schema', 'scripts', 'src', 'third_party']) {
    await mkdir(join(root, dir));
  }
  for (const file of ['package.json', 'package-lock.json', 'tsconfig.json', 'scripts/schema.mjs', 'scripts/check-semantic-catalog.mjs',
    'scripts/build-fingerprint.mjs', 'scripts/prune-build.mjs', 'src/index.ts']) {
    await writeFile(join(root, file), 'initial');
  }
  await writeFile(join(root, 'schema/diagram-v1.json'), '{}');
  await updateFingerprint({ root });
  await assert.rejects(updateFingerprint({ check: true, root }), /Missing built SDK\/CLI\/MCP/);
  for (const file of ['index.js', 'index.d.ts', 'cli.js', 'mcp-cli.js', 'mcp.js', 'mcp.d.ts']) {
    await writeFile(join(root, 'dist', file), 'built');
  }
  await updateFingerprint({ check: true, root });
  await writeFile(join(root, 'src/index.ts'), 'changed');
  await assert.rejects(updateFingerprint({ check: true, root }), /Built output is stale/);
});

test('a rebuilt package drops stale module output and retains current modules and assets', async t => {
  const root = await mkdtemp(join(tmpdir(), 'inkstick-prune-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await pruneBuild(root);
  await mkdir(join(root, 'src', 'render'), { recursive: true });
  await mkdir(join(root, 'dist', 'render'), { recursive: true });
  await writeFile(join(root, 'src', 'render', 'current.ts'), '');
  for (const file of ['current.js', 'current.d.ts', 'retired.js', 'retired.js.map', 'retired.d.ts', 'manifest.json']) {
    await writeFile(join(root, 'dist', 'render', file), '');
  }
  await pruneBuild(root);
  assert.deepEqual((await readdir(join(root, 'dist', 'render'))).sort(), ['current.d.ts', 'current.js', 'manifest.json']);
});
