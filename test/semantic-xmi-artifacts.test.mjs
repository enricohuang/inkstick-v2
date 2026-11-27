import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  nativeXmiProfile, prepareNativeXmiExportArtifacts, prepareNativeXmiImportArtifacts,
} from '@inkstick/core';
import { auditXmiModel } from '../examples/semantic/xmi-audit-profile.mjs';

const cli = fileURLToPath(new URL('../dist/cli.js', import.meta.url));
const fixture = fileURLToPath(new URL('../examples/semantic/xmi-collection.model.json', import.meta.url));
const run = (args, input) => spawnSync(process.execPath, [cli, ...args], { input, encoding: 'utf8' });
const exportArgs = ['semantic-xmi-export', fixture, '--profile', nativeXmiProfile];
const prepare = model => prepareNativeXmiExportArtifacts(model, { profile: nativeXmiProfile });
const load = file => JSON.parse(readFileSync(file, 'utf8'));
const sha256 = content => createHash('sha256').update(content).digest('hex');
const scratch = (context) => {
  const directory = mkdtempSync(join(tmpdir(), 'inkstick-xmi-'));
  context.after(() => rmSync(directory, { recursive: true, force: true }));
  return directory;
};

test('SDK artifact manifests hash literal XML and retain the canonical imported model', () => {
  const model = load(fixture);
  const prepared = prepare(model);
  assert.deepEqual(prepared.files.map(file => file.fileName), ['resource-0.xmi', 'resource-1.xmi', 'bundle.json', 'manifest.json']);
  for (const [index, record] of prepared.manifest.files.entries()) {
    const file = prepared.files[index];
    assert.equal(record.bytes, Buffer.byteLength(file.content));
    assert.equal(record.sha256, sha256(file.content));
  }
  assert.equal(prepared.files[0].content, prepared.bundle.resources[0].xml);
  const imported = prepareNativeXmiImportArtifacts(prepared.bundle);
  assert.deepEqual(imported.files.map(file => file.fileName), ['model.json', 'extensions.json', 'import.json', 'manifest.json']);
  assert.deepEqual(JSON.parse(imported.files[0].content), model);
  assert(Object.isFrozen(prepared.files));
});

test('CLI accepts a UTF-8 model file and an XMI bundle on stdin', () => {
  const exported = run(exportArgs);
  assert.equal(exported.status, 0, exported.stderr);
  assert.deepEqual(JSON.parse(exported.stdout), prepare(load(fixture)).bundle);
  const imported = run(['semantic-xmi-import', '-'], exported.stdout);
  assert.equal(imported.status, 0, imported.stderr);
  assert.deepEqual(JSON.parse(imported.stdout).model, load(fixture));
});

test('CLI directory publication writes all files and hashes and leaves existing outputs intact', context => {
  const directory = scratch(context);
  const exported = join(directory, 'exported');
  const result = run([...exportArgs, '--output-dir', exported]);
  assert.equal(result.status, 0, result.stderr);
  const report = JSON.parse(result.stdout);
  assert.equal(report.directory, exported);
  assert.deepEqual(report.manifest, load(join(exported, 'manifest.json')));
  for (const entry of report.manifest.files) {
    assert.equal(sha256(readFileSync(join(exported, entry.fileName))), entry.sha256);
  }
  const sentinel = join(exported, 'note.txt');
  writeFileSync(sentinel, 'Keep this note.');
  const repeated = run([...exportArgs, '--output-dir', exported]);
  assert.equal(repeated.status, 1);
  assert.match(repeated.stderr, /already exists/);
  assert.equal(readFileSync(sentinel, 'utf8'), 'Keep this note.');
  assert.deepEqual(readdirSync(directory), ['exported']);

  const imported = join(directory, 'imported');
  const read = run(['semantic-xmi-import', join(exported, 'bundle.json'), '--output-dir', imported]);
  assert.equal(read.status, 0, read.stderr);
  assert.deepEqual(load(join(imported, 'model.json')), load(fixture));
});

test('CLI reads expanded instances with an explicit primary-only import policy', () => {
  const input = auditXmiModel();
  const result = run(['semantic-xmi-export', '-', '--profile', nativeXmiProfile, '--complete-profiles'], JSON.stringify(input));
  assert.equal(result.status, 0, result.stderr);
  const { profile, resources } = JSON.parse(result.stdout);
  const read = run(['semantic-xmi-import', '-', '--expanded-profiles', '--complete-profiles'], JSON.stringify({ profile, resources }));
  assert.equal(read.status, 0, read.stderr);
  const { model } = JSON.parse(read.stdout);
  assert.equal(model.profileData.version, 2);
  assert.deepEqual(model.profileData.instances.map(({ base }) => base.ref), ['Dispatch', 'Customer']);
});

test('CLI validates native options and leaves a refused export destination absent', context => {
  const path = join(scratch(context), 'refused');
  const bad = run([...exportArgs, '--max-xmi-bytes', '1', '--output-dir', path, '--json']);
  assert.equal(bad.status, 1);
  assert.equal(JSON.parse(bad.stderr).diagnostics[0].code, 'xmi-byte-limit');
  assert.equal(existsSync(path), false);

  const ambiguous = run([...exportArgs, '-o', path, '--output-dir', path]);
  assert.equal(ambiguous.status, 1);
  assert.match(ambiguous.stderr, /Choose -o/);
  const crossCommand = run(['validate', fixture, '--complete-profiles']);
  assert.equal(crossCommand.status, 1);
  assert.match(crossCommand.stderr, /Native XMI options apply/);
});

test('CLI reports the actual JSON source or the inconclusive work budget', () => {
  const json = run(['semantic-xmi-import', '-', '--json'], '{\n  "profile": !\n}');
  assert.equal(json.status, 1);
  const [diagnostic] = JSON.parse(json.stderr).diagnostics;
  assert.equal(diagnostic.code, 'json-syntax');
  assert.equal(diagnostic.source.name, '<stdin>');
  assert.equal(diagnostic.source.line, 2);
  const budget = run(['semantic-xmi-export', '-', '--profile', nativeXmiProfile, '--max-profile-steps', '1', '--json'], JSON.stringify(auditXmiModel()));
  assert.equal(budget.status, 2, budget.stderr);
  assert.equal(JSON.parse(budget.stderr).status, 'inconclusive');
});

test('CLI writes the requested JSON file and keeps stdout available for pipelines', context => {
  const path = join(scratch(context), 'published.json');
  const result = run([...exportArgs, '-o', path]);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout, '');
  assert.deepEqual(load(path), prepare(load(fixture)).bundle);
});
