import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, exportXmi, render, rendererNames } from '@inkstick/core';

const example = await readFile(new URL('../examples/class-compound-endpoints.ink', import.meta.url), 'utf8');
const read = (arrow, family = 'class') => compileText(`${family} Depot\n${family} Archive\nDepot ${arrow} Archive`);

test('compound source keeps written endpoints, view glyphs and literal display roles', () => {
  const result = compileText(example);
  assert.ok(result.ok);
  const [registration, review, handoff, finding] = result.input.edges;
  assert.deepEqual(registration.endNotation, { source: 'square', target: 'encircled-plus' });
  assert.deepEqual([registration.sourceRole, registration.targetRole], ['intake', 'lookup']);
  assert.deepEqual(review.endNotation, { source: 'non-navigable' });
  assert.equal(review.navigation, 'target');
  assert.equal(handoff.kind, 'association');
  assert.deepEqual(handoff.endNotation, { source: 'generalization', target: 'composition' });
  assert.deepEqual([handoff.from, handoff.to, handoff.sourceRole, handoff.targetRole], ['Archive', 'Inspector', '2', '8']);
  assert.equal(handoff.sourceMultiplicity, undefined);
  assert.equal(finding.style.line, 'dashed');
  assert.deepEqual(finding.layout, { direction: 'down', priority: 'normal', length: 3 });
  assert.deepEqual(result.sourceMap['edges.0.endNotation'], { line: 8, column: 15 });
  assert.deepEqual(result.sourceMap['edges.3.layout.length'], { line: 11, column: 11 });
  assert.deepEqual(exportXmi(result.input).model.edges.map(edge => edge.endNotation), result.input.edges.map(edge => edge.endNotation));
});

test('semantic single and navigable whole-part forms retain their canonical direction', () => {
  for (const [arrow, expected] of [
    ['<|-.', ['Archive', 'Depot', 'realization', 'up', undefined]],
    ['-.>', ['Depot', 'Archive', 'dependency', 'down', undefined]],
    ['<--o', ['Archive', 'Depot', 'aggregation', 'up', 'target']],
    ['<-->', ['Depot', 'Archive', 'association', 'down', 'both']],
  ]) {
    const result = read(arrow);
    assert.ok(result.ok, arrow);
    const edge = result.input.edges[0];
    assert.deepEqual([edge.from, edge.to, edge.kind, edge.layout.direction, edge.navigation], expected);
    assert.equal(edge.endNotation, undefined);
  }
});

test('Object compounds preserve instance identities and the decoration of each link end', () => {
  const result = read('x--#', 'object');
  assert.ok(result.ok);
  assert.deepEqual(result.input.nodes.map(node => node.kind), ['object', 'object']);
  const link = result.input.edges[0];
  assert.deepEqual([link.from, link.to, link.kind], ['Depot', 'Archive', 'link']);
  assert.deepEqual(link.endNotation, { source: 'non-navigable', target: 'square' });
});

test('mixed default strokes, bracket overrides and the shaft span retain their source locations', () => {
  const result = read('--[dotted,#red]--#');
  assert.ok(result.ok);
  const edge = result.input.edges[0];
  assert.deepEqual(edge.style, { line: 'dotted', color: '#ff0000' });
  assert.equal(edge.layout.length, 4);
  assert.deepEqual(result.sourceMap['edges.0.style.line'], { line: 3, column: 10 });
  assert.deepEqual(result.sourceMap['edges.0.endNotation'], { line: 3, column: 7 });
  assert.deepEqual(read('+-[plain].+').input.edges[0].style, { line: 'dashed' });
  const malformed = read('++--');
  assert.equal(malformed.ok, false);
  assert.equal(malformed.diagnostics[0].code, 'text-syntax');
  assert.deepEqual(malformed.diagnostics[0].location, { line: 3, column: 7 });
  const excessive = read('-'.repeat(8001));
  assert.equal(excessive.ok, false);
  assert.equal(excessive.diagnostics[0].code, 'text-unsupported');
});

for (const renderer of rendererNames) {
  test(`${renderer} renders compact view endpoints through the canonical model`, async () => {
    const drawing = await render(example, { renderer });
    assert.match(drawing.svg, /data-source-marker="square" data-target-marker="encircled-plus"/);
    assert.match(drawing.svg, /data-source-marker="non-navigable" data-target-marker="open"/);
    assert.match(drawing.svg, /data-source-marker="triangle" data-target-marker="diamond-filled"/);
  });
}
