import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { compileText, createMemoryIncludeResolver, diagram, parseText, render, validateModel } from '@inkstick/core';

const example = await readFile(new URL('../examples/source-classifier-visibility.ink', import.meta.url), 'utf8');

test('visibility tokens select Class and keep independent heading and member fields', async () => {
  const model = parseText(example);
  assert.deepEqual(model.nodes.slice(0, 4).map(({ id, visibility }) => [id, visibility]), [
    ['Desk', 'public'], ['Manifest', 'private'], ['Archive', 'protected'], ['Reader', 'package'],
  ]);
  assert.equal(model.nodes[0].attributes[0].visibility, 'private');
  assert.equal(model.nodes[1].abstract, true);
  assert.equal(model.nodes[3].kind, 'interface');
  for (const renderer of ['inkstick', 'excalidraw']) {
    const { svg, layout } = await render(model, { renderer, metadata: false });
    assert.deepEqual(layout.nodes.map(({ header }) => header.map(row => row.text)), [
      ['+ Pickup desk'], ['− Manifest'], ['# Archive'], ['«interface»', '~ Seal reader'],
    ]);
    assert.equal((svg.match(/data-visibility="/g) ?? []).length, 4);
  }
});

test('prefixed bodies shield literals and preserve included heading origins', () => {
  const visible = compileText('!include receiving.ink', {
    sourceName: 'plan.ink',
    include: createMemoryIncludeResolver({
      'receiving.ink': '  - class Receiving.Parcel<T> {\n  skinparam BackgroundColor red\n  class Spare {\n  rows } stay\n}',
    }),
  });
  assert.ok(visible.ok);
  const model = validateModel(visible.input);
  assert.ok(model.ok);
  assert.deepEqual(model.diagram.nodes.map(node => [node.id, node.kind]), [['Receiving','package'],['Parcel','class']]);
  assert.equal(model.diagram.pageStyle, undefined);
  assert.deepEqual(model.diagram.nodes[1].templateParameters, ['T']);
  assert.deepEqual(model.diagram.nodes[1].attributes, [
    'skinparam BackgroundColor red', 'class Spare {', 'rows } stay',
  ]);
  assert.deepEqual(visible.sourceMap['nodes.1.visibility'], {
    line: 1, column: 3, file: 'receiving.ink', expansionTrace: [{ line: 1, column: 1, file: 'plan.ink' }],
  });
  const reopened = parseText('-abstract Parcel {\n- seal: Seal\n}\nclass Parcel');
  assert.equal(reopened.nodes[0].visibility, undefined);
  assert.equal(reopened.nodes[0].abstract, undefined);
  assert.equal(reopened.nodes[0].attributes[0].visibility, 'private');
});

test('compact symbols warn and the display field requires a classifier box', () => {
  const result = compileText('+circle Port\n-diamond Join');
  assert.ok(result.ok);
  assert.deepEqual(result.diagnostics.map(({ code, location }) => [code, location.line, location.column]), [
    ['text-notation-noop', 1, 1], ['text-notation-noop', 2, 1],
  ]);
  assert.ok(result.input.nodes.every(node => node.visibility === undefined));
  assert.equal(parseText('-object Parcel').type, 'activity');
  assert.equal(parseText('start\n-class Parcel\nstop').nodes[1].label, 'class Parcel');
  assert.equal(parseText('+entity Parcel').nodes[0].classifierNotation, 'entity');
  assert.equal(diagram('class').class('Parcel', 'Parcel', { visibility: 'package' }).build().nodes[0].visibility, 'package');
  for (const node of [
    { id:'Parcel', kind:'object', visibility:'public' },
    { id:'Port', kind:'interface', interfaceNotation:'circle', visibility:'public' },
  ]) {
    const result = validateModel({ type:'class', nodes:[node] });
    assert.equal(result.ok,false);
    assert.ok(result.diagnostics.some(row => row.code === 'classifier-visibility-owner'));
  }
});
