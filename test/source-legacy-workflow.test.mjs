import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { compileText, extractDiagramMetadata, parseText, render } from '@inkstick/core';

const source = await readFile(new URL('../examples/source-legacy-workflow.ink', import.meta.url), 'utf8');

test('classic Activity arrows preserve aliases, written directions and original transition captions', async () => {
  const model = parseText(source);
  assert.equal(model.type, 'activity');
  assert.equal(model.umlVersion, '2.5.1');
  assert.deepEqual(model.nodes.map(node => [node.id, node.kind, node.label]), [
    ['_legacy_1', 'initial', ''], ['find', 'action', 'Find the docket'],
    ['verify', 'action', 'Verify the seal'], ['attach', 'action', 'Attach the receipt'], ['_legacy_2', 'final', ''],
  ]);
  assert.deepEqual(model.edges.map(edge => [edge.from, edge.to, edge.label, edge.layout?.direction]), [
    ['_legacy_1', 'find', undefined, undefined], ['find', 'verify', 'record found', undefined],
    ['verify', 'attach', undefined, 'right'], ['attach', '_legacy_2', undefined, undefined],
  ]);
  for (const renderer of ['inkstick', 'excalidraw']) {
    const actual = await render(source, { renderer, metadata: true });
    assert.deepEqual(extractDiagramMetadata(actual.svg).model, model);
    assert.ok(actual.layout.edges.every(route => route.points.length >= 2));
  }
});

test('shared markers and leading arrows retain the current endpoint across repeated declarations', () => {
  const model = parseText(['(*top) --> Approve', '(*) --> File archive', 'Approve --> (*)',
    '"File archive" --> (*)', 'left to right direction'].join('\n'));
  assert.deepEqual(model.nodes.map(node => [node.kind, node.label]), [
    ['initial', ''], ['action', 'Approve'], ['action', 'File archive'], ['final', ''],
  ]);
  assert.deepEqual(model.edges.map(edge => [edge.from, edge.to]), [
    ['_legacy_1', '_legacy_2'], ['_legacy_1', '_legacy_3'], ['_legacy_2', '_legacy_4'], ['_legacy_3', '_legacy_4'],
  ]);
  assert.equal(model.direction, 'right');
  const layout = parseText('(*) -> "Prepare"\n-up-> (*)\nleft to right direction');
  assert.deepEqual(layout.edges.map(edge => edge.layout?.direction), ['down', 'left']);
});

test('classic detection leaves other families and explicit editions intact', () => {
  assert.equal(parseText('Alice -> Bob: Check status').type, 'sequence');
  assert.equal(parseText('(Inspect) --> (Record)').type, 'use-case');
  assert.equal(parseText('class Shipment\nclass Record\nShipment --> Record').type, 'class');
  assert.equal(parseText('start\n:Inspect;\nstop').nodes[1].id, '_text_action_2');
  assert.equal(parseText('uml 1.5\n(*) --> "Review"\n--> (*)').umlVersion, '1.5');
  const chart = parseText('diagram flowchart\n(*) --> "Review"\n--> (*)');
  assert.deepEqual(chart.nodes.map(node => node.kind), ['terminator', 'process', 'terminator']);
});

test('located transition captions and unsupported mixed Activity syntax carry helpful errors', () => {
  const text = '  (*) --> [record [local] found] "Open" as open\n--> (*)';
  const model = parseText(text), result = compileText(text);
  assert.equal(model.edges[0].label, 'record [local] found');
  assert.equal(result.sourceMap['nodes.1.id'].column, text.indexOf('open') + 1);
  assert.equal(result.sourceMap['edges.0.label'].column, text.indexOf('record') + 1);
  const mixed = compileText('(*) --> "Open"\n  :Wait;\n--> (*)');
  assert.equal(mixed.ok, false);
  assert.deepEqual([mixed.diagnostics[0].code, mixed.diagnostics[0].location.line, mixed.diagnostics[0].location.column],
    ['text-unsupported', 2, 3]);
});
