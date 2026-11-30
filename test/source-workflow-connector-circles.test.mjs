import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { compileText, createMemoryIncludeResolver, extractDiagramMetadata, parseText, render } from '@inkstick/core';

const example = await readFile(new URL('../examples/source-workflow-connector-circles.ink', import.meta.url), 'utf8');

test('each compact marker owns a circle, an optional color and its own continuing flow', async () => {
  const model = parseText(example);
  const markers = model.nodes.filter(node => node.kind === 'flow-connector');
  assert.equal(markers.length, 2);
  assert.notEqual(markers[0].id, markers[1].id);
  assert.deepEqual(markers.map(node => [node.label, node.style?.background]), [['A', 'lightblue'], ['A', undefined]]);
  for (const marker of markers) {
    assert.equal(model.edges.filter(edge => edge.to === marker.id).length, 1);
    assert.equal(model.edges.filter(edge => edge.from === marker.id).length, 1);
  }
  for (const renderer of ['inkstick', 'excalidraw']) {
    const { svg } = await render(example, { renderer, metadata: true });
    assert.equal([...svg.matchAll(/data-workflow-shape="flow-connector"/g)].length, 2);
    assert.deepEqual(extractDiagramMetadata(svg).model, model);
  }
});

test('workflow evidence disambiguates Use Case spelling, and start begins a new flow', () => {
  assert.equal(parseText('(A)').type, 'use-case');
  assert.equal(parseText('(A) --> (B)').type, 'use-case');
  assert.equal(parseText('(A)\n:Resume;').nodes[0].kind, 'flow-connector');
  const model = parseText('(A)\nstart\n:Resume;');
  assert.deepEqual(model.edges.map(({ from, to }) => [from, to]), [[model.nodes[1].id, model.nodes[2].id]]);
  const orphan = compileText('start\n:Old flow;\n-> previous caption;\nstart\n(A)\nstop');
  assert.ok(orphan.ok);
  assert.equal(orphan.diagnostics[0].code, 'text-arrow-noop');
  assert.equal(orphan.diagnostics[0].location.line, 3);
  assert.equal(orphan.input.edges[1].label, undefined);
});

test('one Unicode character and its color preserve physical source locations', () => {
  const source = compileText('start\n!include handoff.ink\nstop', {
    sourceName: 'shift.ink', include: createMemoryIncludeResolver({ 'handoff.ink': '  #9:(🧭)' }),
  });
  assert.ok(source.ok);
  assert.equal(source.input.nodes[1].label, '🧭');
  assert.equal(source.input.nodes[1].style.background, '#999999');
  const expansionTrace = [{ line: 2, column: 1, file: 'shift.ink' }];
  assert.deepEqual(source.sourceMap['nodes.1.label'], { line: 1, column: 7, file: 'handoff.ink', expansionTrace });
  assert.deepEqual(source.sourceMap['nodes.1.style.background'], { line: 1, column: 3, file: 'handoff.ink', expansionTrace });
  for (const [marker, code, column] of [['(AB)', 'text-syntax', 4], ['( )', 'text-syntax', 4], ['#bogus:(A)', 'text-unsupported', 3]]) {
    const bad = compileText('start\n  ' + marker);
    assert.equal(bad.ok, false);
    assert.deepEqual([bad.diagnostics[0].code, bad.diagnostics[0].location.column], [code, column]);
  }
});
