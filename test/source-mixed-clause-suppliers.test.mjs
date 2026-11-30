import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, parseText, render, validate } from '@inkstick/core';

test('qualified ports and flat State suppliers draw the requested heads without new semantic relationships', async () => {
  const source = await readFile(new URL('../examples/source-mixed-clause-suppliers.ink', import.meta.url), 'utf8');
  const compiled = compileText(source);
  assert.equal(compiled.ok, true);
  const { input, sourceMap } = compiled;
  assert.equal(input.mixedView, true);
  assert.deepEqual(input.edges.map(({ from, to, kind, style, endNotation, realizationType }) => [from, to, kind, style, endNotation, realizationType]), [
    ['Parcel', 'Gateway.Intake', 'view-connection', undefined, { target: 'generalization' }, undefined],
    ['Parcel', 'Waiting', 'view-connection', { line: 'dashed' }, { target: 'generalization' }, undefined],
    ['Parcel', 'Archive', 'view-connection', { line: 'dashed' }, { target: 'generalization' }, undefined],
    ['Parcel', 'Gateway', 'realization', undefined, undefined, 'generic'],
  ]);
  const line = source.split('\n').find(value => value.startsWith('class Parcel'));
  assert.equal(sourceMap['edges.0.to'].column, line.indexOf('Gateway.Intake') + 1);
  assert.equal(sourceMap['edges.1.realizationType'], undefined);
  assert.equal(sourceMap['edges.1.style.line'].column, line.indexOf('implements') + 1);
  assert.equal(validate({ ...input, edges: [{ from: 'Parcel', to: 'Gateway.Intake', kind: 'realization' }] }).ok, false);
  for (const renderer of ['inkstick', 'excalidraw']) {
    const { layout } = await render(input, { renderer });
    const [port] = layout.nodes.find(node => node.node.id === 'Gateway').ports;
    const tip = layout.edges[0].points.at(-1);
    assert.ok(tip.x >= port.x - 1e-6 && tip.x <= port.x + port.width + 1e-6);
    assert.ok(tip.y >= port.y - 1e-6 && tip.y <= port.y + port.height + 1e-6);
  }
});

test('namespace spelling selects a physical port and the same bare spelling infers an Interface', () => {
  const source = 'set separator ::\nallowmixing\ncomponent Gateway {\n port Intake\n}\n' +
    'class Parcel implements "Gateway::Intake", Intake';
  const model = parseText(source);
  const [physical, contract] = model.edges;
  assert.equal(physical.to, 'Gateway.Intake');
  assert.equal(physical.kind, 'view-connection');
  const supplier = model.nodes.find(node => node.id === contract.to);
  assert.deepEqual([supplier.kind, supplier.label, supplier.qualifiedName], ['interface', 'Intake', ['Intake']]);
  assert.equal(contract.realizationType, 'interface');
  assert.equal(model.nodes[0].ports[0].id, 'Intake');
});
