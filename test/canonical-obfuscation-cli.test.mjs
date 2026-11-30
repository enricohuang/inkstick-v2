import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { extractDiagramMetadata, obfuscate } from '@inkstick/core';

const exe = fileURLToPath(new URL('../dist/cli.js', import.meta.url));
const sourcePath = fileURLToPath(new URL('../examples/anonymous-dispatch.ink', import.meta.url));
const run = (args, input) => spawnSync(process.execPath, [exe, ...args], { input, encoding: 'utf8', maxBuffer: 4_000_000 });

test('all CLI spellings write the same deterministic canonical JSON', () => {
  const source = readFileSync(sourcePath, 'utf8');
  const expected = obfuscate(source);
  for (const args of [['obfuscate'], ['render', '--obfuscate'], ['render', '--format', 'obfuscate']]) {
    const result = run([...args, '-'], source);
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(JSON.parse(result.stdout), expected);
    assert.doesNotMatch(result.stdout, /warehouse|intake|pallet/i);
  }
});

test('obfuscation compiles supplied source before writing and keeps error locations', t => {
  const root = mkdtempSync(join(tmpdir(), 'inkstick-opaque-source-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const member = join(root, 'entry.iuml');
  writeFileSync(member, 'class Ledger');
  const input = join(root, 'dispatch.ink');
  writeFileSync(input, '!include entry.iuml\nclass Fleet\nLedger -- Fleet');
  const result = run(['obfuscate', input]);
  assert.equal(result.status, 0, result.stderr);
  assert.doesNotMatch(result.stdout, /Ledger|Fleet/);
  writeFileSync(member, 'class Ledger\n!include absent.iuml');
  const refused = run(['obfuscate', input, '--json']);
  assert.equal(refused.status, 1);
  assert.equal(JSON.parse(refused.stderr).diagnostics[0].location.file, member);
});

test('a rendered obfuscated packet carries aliases without either source stream', t => {
  const root = mkdtempSync(join(tmpdir(), 'inkstick-opaque-packet-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const source = '@startuml first\nLoader -> Ramp: ready\n@enduml\n@startuml second\nRamp -> Loader: ack\n@enduml';
  const model = run(['obfuscate', '-'], source);
  assert.equal(model.status, 0, model.stderr);
  const packet = JSON.parse(model.stdout);
  assert.equal(packet.documents.length, 2);
  const target = join(root, 'anon.svg');
  const rendered = run(['render', '-', '--document', '1', '--metadata', '-o', target], model.stdout);
  assert.equal(rendered.status, 0, rendered.stderr);
  const metadata = extractDiagramMetadata(readFileSync(target, 'utf8'));
  assert.equal(metadata.source, undefined);
  assert.equal(metadata.expandedSource, undefined);
  assert.equal(metadata.model.events[0].from, packet.documents[0].diagram.events[0].from);
});
