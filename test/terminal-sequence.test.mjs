import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DiagramError, diagram, parseText, renderText, terminalWidth, textExportFormats } from '@inkstick/core';
import { TerminalCanvas } from '../dist/render/terminal-canvas.js';

const source = 'Client -> Dispatch: Stage pallet\nDispatch --> Client: Bay assigned\nClient -> Client: File receipt';
const dimensions = ({ text, columns, rows }) => {
  const lines = text.slice(0, -1).split('\n');
  assert.equal(rows, lines.length);
  assert.equal(columns, Math.max(...lines.map(terminalWidth)));
};

test('keeps byte-stable terminal text, canonical models and semantic arrow directions', async () => {
  const model = parseText(source);
  const before = structuredClone(model);
  for (const format of textExportFormats) {
    const result = await renderText(source, { format });
    assert.deepEqual(result.model, before);
    assert.equal((await renderText(model, { format })).text, result.text);
    assert.equal(result.mimeType, 'text/plain; charset=utf-8');
    assert.equal(result.units, 'terminal cells');
    assert.equal(result.width, result.columns);
    assert.equal(result.height, result.rows);
    for (const caption of ['Stage pallet', 'Bay assigned', 'File receipt']) assert.ok(result.text.includes(caption), caption);
    assert.match(result.text, format === 'utxt' ? /─+>/ : /-+>/);
    assert.match(result.text, format === 'utxt' ? /<[─ ]+─/ : /<[- ]+-/);
    dimensions(result);
  }
  assert.deepEqual(model, before);
});

test('draws the same Sequence builder semantics in Unicode by default', async () => {
  const builder = diagram('sequence').participant('Client').participant('Dispatch').message('Client', 'Dispatch', 'Ready');
  const result = await renderText(builder);
  assert.equal(result.format, 'utxt');
  assert.match(result.text, /┌─+┐/);
  assert.deepEqual(result.model, builder.build());
});

test('keeps wide graphemes, actor labels, combining accents and literal caption lines', async () => {
  const input = {
    type: 'sequence',
    participants: [{ id: 'Runner', kind: 'actor', label: '積荷' }, { id: 'Queue', label: 'Cafe\u0301' }],
    events: [{ type: 'message', from: 'Runner', to: 'Queue', label: '👩‍💻 task\nOrder  ready' }],
  };
  const result = await renderText(input);
  for (const caption of ['積荷', 'Cafe\u0301', '👩‍💻 task', 'Order  ready']) assert.ok(result.text.includes(caption), caption);
  dimensions(result);
});

test('projects frames, visible operands and passive references from the shared layout', async () => {
  const fixture = JSON.parse(await readFile(new URL('../examples/sequence-operands.json', import.meta.url), 'utf8'));
  const { text } = await renderText(fixture);
  for (const caption of [fixture.mainframe.label, 'alt', 'loop', 'attempts < 3', 'ref']) assert.ok(text.includes(caption), caption);
});

test('seed, graphical renderer and physical export scale leave terminal cells unchanged', async () => {
  const model = parseText(source);
  const changed = { ...model, seed: 19, exportOptions: { dpi: 300, scale: 2 } };
  assert.equal((await renderText(changed, { renderer: 'excalidraw' })).text, (await renderText(model)).text);
});

test('retains source diagnostics and rejects invalid terminal formats', async () => {
  await assert.rejects(renderText('uml 99.0\nClient -> Dispatch: Dry run'), error =>
    error instanceof DiagramError && error.diagnostics[0].location?.line === 1);
  await assert.rejects(renderText(source, { format: 'svg' }), /atxt or utxt/);
});

test('cell captions preserve text over strokes and reflow without splitting a wide span', () => {
  const canvas = new TerminalCanvas('utxt');
  canvas.line([{ x: 0, y: 0 }, { x: 100, y: 0 }], 'top');
  canvas.text('積荷', 40, 0);
  canvas.text('Cafe\u0301', 40, 0);
  canvas.text('A\tB\u001b[31m', 40, 70);
  const result = canvas.output();
  assert.deepEqual([...canvas.reflowed], ['Cafe\u0301']);
  for (const caption of ['積荷', 'Cafe\u0301', 'A    B�[31m']) assert.ok(result.text.includes(caption), caption);
  assert.ok(!result.text.includes('\u001b'));
  dimensions(result);
});

test('checks cell bounds before allocating an oversized line or caption', () => {
  const canvas = new TerminalCanvas('atxt');
  assert.throws(() => canvas.line([{ x: 0, y: 0 }, { x: 40960, y: 0 }], 'line'), /limited/);
  assert.throws(() => canvas.text('x'.repeat(4097), 0, 0), /limited/);
});
