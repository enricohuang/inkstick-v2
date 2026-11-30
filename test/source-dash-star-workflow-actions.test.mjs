import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { compileText, createMemoryIncludeResolver, extractDiagramMetadata, parseText, render } from '@inkstick/core';

const example = await readFile(new URL('../examples/source-workflow-list-actions.ink', import.meta.url), 'utf8');

test('dash and star rows create one stable vertex each with caption bullets and separate paint', async () => {
  const model = parseText(example);
  assert.deepEqual(model.nodes.slice(1, -1).map(node => node.label), [
    'Open the handoff packet', 'Confirm the package seal', '* Capture the seal number', 'Sign the handoff', '<size:28><&check>',
  ]);
  assert.equal(new Set(model.nodes.map(node => node.id)).size, model.nodes.length);
  assert.equal(model.nodes[4].style.background, 'lightgreen');
  assert.equal(model.nodes[5].activityShape, 'icon');
  assert.equal(model.edges.length, model.nodes.length - 1);
  assert.ok(model.nodes.every(node => node.parent === undefined));
  for (const renderer of ['inkstick', 'excalidraw']) {
    const { svg } = await render(example, { renderer, metadata: true });
    assert.deepEqual(extractDiagramMetadata(svg).model, model);
    assert.ok(svg.includes('Capture the seal number'));
    assert.ok(svg.includes('data-icon="check"'));
  }
});

test('list suffixes and escapes preserve physical include columns and typed action boundaries', () => {
  const written = '  - Report\\nstatus; <<audit>> <<output>>';
  const result = compileText('diagram flowchart\n!include tasks.ink\nstop', {
    sourceName: 'shipment.ink',
    include: createMemoryIncludeResolver({ 'tasks.ink': written }),
  });
  assert.ok(result.ok);
  const [node] = result.input.nodes;
  assert.equal(node.kind, 'process');
  assert.equal(node.label, 'Report\nstatus;');
  assert.equal(node.stereotype, 'audit');
  assert.equal(node.activityShape, undefined);
  assert.deepEqual(result.sourceMap['nodes.0.label'], {
    line: 1, column: 5, file: 'tasks.ink', expansionTrace: [{ line: 2, column: 1, file: 'shipment.ink' }],
  });
  assert.equal(result.sourceMap['nodes.0.stereotype'].column, written.indexOf('audit') + 1);
  assert.equal(parseText('start\n- Compare <<service>> and transfer\nstop').nodes[1].label, 'Compare «service» and transfer');
});

test('implicit sequence endpoints and active Activity list fallback keep their own grammar', () => {
  assert.equal(parseText('--> Collect').type, 'sequence');
  assert.equal(parseText('class Desk\nDesk --> Warehouse').type, 'class');
  assert.equal(parseText('-object Record').type, 'activity');
  const explicit = parseText('start\n-class Desk\n-[mystery]->;\n--Copies\nstop');
  assert.deepEqual(explicit.nodes.slice(1, -1).map(node => node.label), ['class Desk', '[mystery]->;', '-Copies']);
  assert.equal(parseText('*').nodes[0].label, '');
});
