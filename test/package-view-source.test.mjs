import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, exportXmi, render, rendererNames, validate } from '@inkstick/core';

const source = await readFile(new URL('../examples/package-view-source.ink', import.meta.url), 'utf8');

test('Package text keeps written ends for view connections and authored Dependency semantics', () => {
  const result = compileText(source, { sourceName: 'returns.ink' });
  assert.equal(result.ok, true);
  const view = result.input.edges.map(edge => [edge.from, edge.to, edge.kind, edge.navigation]);
  assert.deepEqual(view, [
    ['FrontDesk', 'Records', 'view-connection', 'target'],
    ['Records', 'Archive', 'view-connection', 'source'],
    ['Records', 'Archive', 'dependency', undefined],
  ]);
  const painted = result.input.edges[0];
  assert.deepEqual(painted.style, { color: '#358367', line: 'dotted' });
  assert.deepEqual([painted.sourceRole, painted.targetRole], ['7..2', 'signed copies']);
  const arrow = result.sourceMap['edges.1.navigation'];
  assert.equal(arrow.file, 'returns.ink');
  assert.equal(source.split('\n')[arrow.line - 1].slice(arrow.column - 1, arrow.column + 2), '<--');
  assert.equal(exportXmi(source, { metadata: false }).relationshipCount, 1);
});

for (const renderer of rendererNames) {
  test(`${renderer} draws opposite view navigation and the selected Package ink`, async () => {
    const result = await render(source, { renderer, metadata: false });
    assert.match(result.svg, /data-edge="0"[^>]*data-kind="view-connection"[^>]*data-target-marker="open"/);
    assert.match(result.svg, /data-edge="1"[^>]*data-kind="view-connection"[^>]*data-source-marker="open"/);
    assert.match(result.svg, /stroke="#358367"/);
  });
}

test('dotted relationship heads keep semantic client direction and plain dots keep a drawing route', () => {
  const intro = 'package Desk\npackage Ledger\n';
  const backward = validate(intro + 'Desk <.. Ledger: Uses');
  const plain = validate(intro + 'Desk .. Ledger: Handoff');
  assert.equal(backward.ok, true);
  assert.deepEqual([backward.diagram.edges[0].from, backward.diagram.edges[0].kind], ['Ledger', 'dependency']);
  assert.equal(plain.ok, true);
  assert.deepEqual([plain.diagram.edges[0].kind, plain.diagram.edges[0].style.line], ['view-connection', 'dashed']);
});

test('legacy Package source retains its declared UML edition and drawing connection', () => {
  const source = 'uml 1.4\npackage Desk\npackage Ledger\nDesk --> Ledger: Handoff\n';
  const result = validate(source);
  assert.equal(result.ok, true);
  assert.equal(result.diagram.umlVersion, '1.4');
  assert.equal(result.diagram.edges[0].kind, 'view-connection');
});
