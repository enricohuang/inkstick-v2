import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { extractDiagramMetadata } from '@inkstick/core';

const cli = fileURLToPath(new URL('../dist/cli.js', import.meta.url));
const source = 'class Desk\nclass Permit\nDesk --> Permit : check';
const run = (input, args) => spawnSync(process.execPath, [cli, ...args], { input, encoding: 'utf8', maxBuffer: 4_000_000 });

function stdout(result) {
  assert.equal(result.status, 0, result.stderr);
  return result.stdout;
}

test('CLI presentation flags take precedence before source and JSON validation', () => {
  const compiled = run('theme unavailable\n' + source, ['compile', '-', '--theme', 'chalk', '--dark-mode', '--seed', '47']);
  const diagram = JSON.parse(stdout(compiled));
  assert.equal(diagram.type, 'class');
  assert.equal(diagram.theme, 'chalk');
  assert.equal(diagram.colorScheme, 'dark');
  assert.equal(diagram.seed, 47);
  const raw = { type: 'class', colorScheme: 'unavailable', nodes: [{ id: 'Desk', kind: 'class' }] };
  const selected = run(JSON.stringify(raw), ['compile', '-', '--dark-mode']);
  assert.equal(JSON.parse(stdout(selected)).colorScheme, 'dark');
});

test('CLI flags apply to each named document and preserve the original editable source', () => {
  const packet = '@startuml(id=counter)\nclass Desk\n@enduml\n@startuml(id=permits)\nclass Permit\n@enduml';
  const compiled = run(packet, ['compile', '-', '--document-set', '--dark-mode', '--theme', 'clean', '--seed', '37']);
  const value = JSON.parse(stdout(compiled));
  assert.deepEqual(value.documents.map(({ id, sourceId, diagram }) => [id, sourceId, diagram.theme, diagram.colorScheme, diagram.seed]), [
    ['document-1', 'counter', 'clean', 'dark', 37], ['document-2', 'permits', 'clean', 'dark', 37],
  ]);
  const rendered = run(packet, ['render', '-', '--document', 'permits', '--metadata', '--theme', 'chalk', '--dark-mode']);
  const svg = stdout(rendered);
  assert.match(svg, /<rect[^>]+width="100%"[^>]+fill="#22352e"/);
  const metadata = extractDiagramMetadata(svg);
  assert.equal(metadata.source, packet);
  assert.equal(metadata.document.id, 'document-2');
  assert.equal(metadata.document.sourceId, 'permits');
  assert.equal(metadata.model.colorScheme, 'dark');
});

test('CLI validates the selected seed in the canonical model', () => {
  const result = run(source, ['validate', '-', '--seed=-4', '--json']);
  assert.equal(result.status, 1);
  const report = JSON.parse(result.stdout);
  assert.equal(report.ok, false);
  assert.equal(report.diagnostics[0].path, 'seed');
});

test('CLI freshness distinguishes two appearances of the same source', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'inkstick-appearance-'));
  try {
    const path = join(dir, 'view.svg');
    const command = ['render', '-', '--skip-fresh', '-o', path];
    stdout(run(source, command));
    const light = extractDiagramMetadata(await readFile(path));
    const selected = [...command, '--dark-mode', '--seed', '71'];
    stdout(run(source, selected));
    const dark = extractDiagramMetadata(await readFile(path));
    assert.notDeepEqual(dark.renderFingerprint, light.renderFingerprint);
    assert.equal(dark.model.colorScheme, 'dark');
    assert.equal(dark.model.seed, 71);
    assert.equal(dark.source, source);
    const repeat = run(source, selected);
    stdout(repeat);
    assert.match(repeat.stderr, /Skipped fresh output/);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
