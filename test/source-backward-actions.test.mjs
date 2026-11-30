import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { compileText, extractDiagramMetadata, parseText, render } from '@inkstick/core';

const example = await readFile(new URL('../examples/source-backward-action.ink', import.meta.url), 'utf8');

test('the winning backward action keeps one slot and receives the styled repeat return', async () => {
  const compiled = compileText(example);
  assert.ok(compiled.ok);
  const model = parseText(example);
  const label = name => model.nodes.find(node => node.label === name);
  assert.equal(label('Record the first retry'), undefined);
  const action = label('Replace the retry record');
  const body = label('Set aside a copy');
  const condition = label('Shipment pending?');
  const entry = model.nodes.find(node => node.kind === 'merge');
  const returning = model.edges.find(edge => edge.from === condition.id && edge.to === action.id);
  assert.equal(returning.label, 'Retry after review;');
  assert.equal(returning.guard, 'again');
  assert.deepEqual(returning.style, { color: '#000080', line: 'dashed' });
  assert.ok(model.edges.some(edge => edge.from === action.id && edge.to === entry.id && !edge.style));
  assert.ok(model.edges.some(edge => edge.from === body.id && edge.to === condition.id));
  const replacement = compiled.diagnostics.find(row => row.code === 'text-backward-replaced');
  assert.deepEqual(replacement.location, { line: 8, column: 3 });
  assert.deepEqual(compiled.sourceMap[`nodes.${model.nodes.indexOf(action)}`], replacement.location);
  for (const renderer of ['inkstick', 'excalidraw']) {
    const { svg } = await render(example, { renderer, metadata: true });
    assert.deepEqual(extractDiagramMetadata(svg).model, model);
    assert.match(svg, /Replace the retry record/);
    assert.match(svg, /Retry after review;/);
  }
});

test('while return labels survive replacement and no longer constrain the forward body', () => {
  const input = [
    'start', 'while (More?)', ':Read;', 'label retry', 'backward:Pause;', ':Store;', 'backward:Wait for review;',
    'endwhile (ready)', ':Sign the record;', 'goto retry',
  ].join('\n');
  const model = parseText(input);
  const [anchor] = model.flowAnchors;
  const returnAction = model.nodes.find(node => node.id === anchor.before);
  assert.equal(returnAction.label, 'Wait for review');
  assert.equal(anchor.after, undefined);
  assert.equal(model.flowJumps[0].to, anchor.id);
  assert.equal(model.edges.find(edge => edge.id === model.flowJumps[0].edge).to, returnAction.id);
  const stored = model.nodes.find(node => node.label === 'Store');
  const condition = model.nodes.find(node => node.label === 'More?');
  assert.ok(model.edges.some(edge => edge.from === stored.id && edge.to === returnAction.id));
  assert.ok(model.edges.some(edge => edge.from === returnAction.id && edge.to === condition.id));
});

test('backward acts directly inside its own loop and has a physical error outside that scope', () => {
  const outside = compileText('start\n  backward:No loop;');
  assert.equal(outside.ok, false);
  assert.equal(outside.diagnostics[0].code, 'text-syntax');
  assert.deepEqual(outside.diagnostics[0].location, { line: 2, column: 3 });
  const insideArm = compileText('start\nrepeat\nif (Ready?) then (yes)\n  backward:Bad scope;');
  assert.equal(insideArm.ok, false);
  assert.match(insideArm.diagnostics[0].message, /directly inside/);
});
