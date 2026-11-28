import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { exportScxmlDocuments, parseDocumentSet } from '@inkstick/core';
import { parcelDocumentSet } from '../examples/parcel-document-set.mjs';

const source = await readFile(new URL('../examples/parcel-document-set.puml', import.meta.url), 'utf8');
const binary = fileURLToPath(new URL('../dist/cli.js', import.meta.url));
const run = (args, input) => spawnSync(process.execPath, [binary, ...args], {
  input, encoding: 'utf8', maxBuffer: 16_000_000,
});

test('CLI schema and compile publish the same canonical document-set contract', () => {
  const schema = run(['schema', '--document-set']);
  assert.equal(schema.status, 0, schema.stderr);
  const types = JSON.parse(schema.stdout);
  assert.equal(types.$defs.DocumentSet.properties.type.const, 'document-set');
  const compiled = run(['compile', '-'], source);
  assert.equal(compiled.status, 0, compiled.stderr);
  assert.deepEqual(JSON.parse(compiled.stdout), parseDocumentSet(source));
  const validated = run(['validate', '-', '--document-set', '--json'], compiled.stdout);
  assert.equal(validated.status, 0, validated.stderr);
  assert.equal(JSON.parse(validated.stdout).ok, true);
});

test('CLI document and page selections stream the same SCXML bytes as SDK', async () => {
  const [expected] = await exportScxmlDocuments(source, { document: 'events', profile: 'statechart' });
  const result = run(['render', '-', '--format', 'scxml', '--document', 'events', '--scxml-profile', 'statechart'], source);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout, expected.xml);
  const positioned = run(['render', '-', '--format', 'svg', '--page', '1'], source);
  assert.equal(positioned.status, 0, positioned.stderr);
  assert.match(positioned.stdout, /Parcel locker/);
});

test('CLI writes named visual artifacts and preflights requested collisions', async () => {
  const scratch = await mkdtemp(join(tmpdir(), 'inkstick-collection-'));
  try {
    const images = join(scratch, 'images');
    const output = run(['render', '-', '--output-dir', images, '--format', 'svg'], source);
    assert.equal(output.status, 0, output.stderr);
    assert.deepEqual((await readdir(images)).sort(), ['locker-flow.svg', 'parcel-types.svg']);
    const duplicate = parcelDocumentSet();
    duplicate.documents[1].outputName = duplicate.documents[0].outputName;
    const refused = run(['render', '-', '--output-dir', scratch, '--collisions', 'error'], JSON.stringify(duplicate));
    assert.equal(refused.status, 1, refused.stderr);
    assert.match(refused.stderr, /requested more than once/);
    assert.deepEqual(await readdir(scratch), ['images']);
  } finally {
    await rm(scratch, { recursive: true, force: true });
  }
});

test('mixed-family SCXML refuses before writing any selected files', async () => {
  const scratch = await mkdtemp(join(tmpdir(), 'inkstick-collection-'));
  try {
    const result = run(['render', '-', '--output-dir', scratch, '--format', 'scxml', '--json'], source);
    assert.equal(result.status, 1);
    assert.ok(JSON.parse(result.stderr).diagnostics.some(row => row.code === 'scxml-family'));
    assert.deepEqual(await readdir(scratch), []);
  } finally {
    await rm(scratch, { recursive: true, force: true });
  }
});
