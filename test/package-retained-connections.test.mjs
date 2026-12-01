import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, parseText, render, rendererNames, textCapabilities } from '@inkstick/core';

const source = await readFile(new URL('../examples/package-retained-connections.ink', import.meta.url), 'utf8');

test('earlier clauses and Map links retain endpoints after their owning Package is declared', async () => {
  const view = parseText(source);
  assert.deepEqual(view.edges.map(edge => [edge.kind, edge.from, edge.to]), [
    ['view-connection', 'Intake', 'Procedure'],
    ['realization', 'Intake', 'Reviewed'],
    ['dependency', 'Desk', 'Archive'],
  ]);
  assert.deepEqual(view.edges[0].endNotation, { target: 'generalization' });
  assert.equal(view.edges[1].realizationType, 'generic');
  assert.equal(view.edges[2].fromEntry, undefined);
  const result = compileText(source);
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  assert.deepEqual(result.diagnostics[0].location, { line: 10, column: 3 });
  assert.equal(result.sourceMap['edges.2.fromEntry'], undefined);
  assert.match(textCapabilities.packageBindings.canonical, /view-connection/);
  for (const renderer of rendererNames) {
    const artifact = await render(view, { renderer });
    assert.match(artifact.svg, /Archive/);
    assert.doesNotMatch(artifact.svg, /assignment/);
  }
});

test('a Map whose target becomes a Package continues to receive links at its original row', () => {
  const source = 'object Audit\nmap Review {\n  owner *-> Audit\n}\npackage Audit {\n  class Entry\n}';
  const view = parseText(source);
  assert.deepEqual(view.edges.map(edge => [edge.from, edge.fromEntry, edge.to]), [['Review', 'owner', 'Audit']]);
  const conflict = compileText('class Client extends Target\nobject Target');
  assert.equal(conflict.ok, false);
  assert.deepEqual(conflict.diagnostics[0].location, { line: 2, column: 8 });
});
