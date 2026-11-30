import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compileText, parseText, render } from '@inkstick/core';

test('single native note tethers choose a callout and keep the written ends', async () => {
  const text = 'class Receipt\nnote "Retain the record" as Audit\nReceipt <.. Audit : inspect';
  const model = parseText(text);
  const note = model.nodes.find(node => node.id === 'Audit');
  assert.equal(note.noteShape, 'callout');
  assert.deepEqual(model.edges.map(edge => [edge.from, edge.to, edge.kind, edge.label, edge.navigation]),
    [['Receipt', 'Audit', 'annotation', undefined, undefined]]);
  const checked = compileText(text);
  assert.ok(checked.diagnostics.some(item => item.code === 'text-note-connection-noop' &&
    item.location.line === 3 && item.location.column === 21));
  for (const renderer of ['inkstick', 'excalidraw']) {
    const output = await render(model, { renderer });
    assert.match(output.svg, /data-callout-target="Receipt"/);
  }
});

test('multiple targets keep their tether paint, annotations and display captions', () => {
  const source = 'class Receipt\nclass Dispatch\nnote "Retain the record" as Audit\n' +
    'Audit --[#red]> Receipt : hold\nDispatch "log" .. "record" Audit';
  const model = parseText(source);
  const note = model.nodes.find(node => node.id === 'Audit');
  assert.equal(note.noteShape, undefined);
  assert.deepEqual(model.edges.map(edge => [edge.from, edge.to, edge.kind, edge.style?.line, edge.label]),
    [['Audit', 'Receipt', 'annotation', 'solid', 'hold'], ['Dispatch', 'Audit', 'annotation', 'dashed', undefined]]);
  assert.equal(model.edges[0].style.color, '#ff0000');
  assert.equal(model.edges[0].navigation, 'target');
  assert.deepEqual([model.edges[1].sourceRole, model.edges[1].targetRole], ['log', 'record']);
  const invalid = compileText('class Receipt\nFuture .. Receipt\nnote "Retain" as Future');
  assert.equal(invalid.ok, false);
  assert.match(invalid.diagnostics[0].message, /earlier classifier identity/);
});
