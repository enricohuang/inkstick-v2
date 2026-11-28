import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { render } from '@inkstick/core';

const renderBlock = (text, wrapWidth, renderer = 'inkstick') => render({
  type: 'class', nodes: [], legend: { text, textFormat: 'creole', style: { text: { wrapWidth } } },
}, { renderer });
const tags = (root, name) => Array.from(root.getElementsByTagName(name));
const parts = (view, kind) => tags(new DOMParser().parseFromString(view.svg, 'image/svg+xml'), 'g')
  .filter(node => node.getAttribute('data-rich-block') === kind);
const words = rows => rows.flatMap(row => tags(row, 'text').map(node => node.textContent));
const lineLength = node => Number(node.getAttribute('x2')) - Number(node.getAttribute('x1'));

test('Fenced code wraps using the same bundled mono face in both renderers', async () => {
  const sample = '<code>\nreading = getTemperature(sensor)\n</code>';
  for (const renderer of ['inkstick', 'excalidraw']) {
    const view = await renderBlock(sample, 120, renderer);
    const rows = parts(view, 'code');
    assert.deepEqual(words(rows), ['reading = ge', 'tTemperature', '(sensor)']);
    assert.deepEqual([view.document.blocks[0].width, view.document.blocks[0].height], [148, 110]);
    assert.ok(rows.every(row => tags(row, 'text')[0].getAttribute('font-family') === 'Inkstick Mono'));
  }
});

test('Tabs expand to space cells and empty literal rows still reserve their line', async () => {
  const tabbed = await renderBlock('<code>\n\tread(sensorA)\n</code>', 91);
  const blank = await renderBlock('<code>\n\n  **cool**\n  <sensor>\n</code>', 96);
  assert.deepEqual(words(parts(tabbed, 'code')), ['        r', 'ead(senso', 'rA)']);
  assert.equal(parts(blank, 'code').length, 3);
  assert.deepEqual(words(parts(blank, 'code')), ['  **cool**', '  <sensor>']);
});

test('Narrow fenced code preserves literal bracket pairs without reparsing them', async () => {
  const view = await renderBlock('<code>\n[[box]]\n</code>', 23);
  const rows = parts(view, 'code');
  assert.deepEqual(words(rows), ['[[', 'bo', 'x]', ']']);
  assert.equal(rows.flatMap(row => tags(row, 'a')).length, 0);
});

test('Both segments of a wrapped rule leave the same label aperture', async () => {
  const view = await renderBlock('--Transfer to the insulated storage room--', 125);
  const [rule] = parts(view, 'rule');
  const [left, right] = tags(rule, 'line');
  assert.deepEqual(words([rule]), ['Transfer to', 'the insulated', 'storage room']);
  assert.equal(lineLength(left), lineLength(right));
  assert.ok(Number(right.getAttribute('x1')) > Number(left.getAttribute('x2')));
  assert.deepEqual([view.document.blocks[0].width, view.document.blocks[0].height], [153, 110]);
});

test('Double, strong and dotted wrapped rules retain their distinct vector strokes', async () => {
  const view = await renderBlock('==Intake tracking==\n__Bay number__\n..Storage temperature..', 122);
  const [double, strong, dotted] = parts(view, 'rule').map(row => tags(row, 'line'));
  assert.equal(double.length, 4);
  assert.equal(Number(double[1].getAttribute('y1')) - Number(double[0].getAttribute('y1')), 3);
  assert.ok(strong.every(line => line.getAttribute('stroke-width') === '2.5'));
  assert.ok(dotted.every(line => line.getAttribute('stroke-dasharray') === '2 3'));
});

test('An unlabeled rule retains a minimum length and can grow with a sibling', async () => {
  const narrow = await renderBlock('----', 25);
  const wide = await renderBlock('= Intake records\n----\nChecking arrival', 180);
  const [narrowRule] = parts(narrow, 'rule');
  assert.equal(lineLength(tags(narrowRule, 'line')[0]), 80);
  assert.ok(lineLength(tags(parts(wide, 'rule')[0], 'line')[0]) > 80);
});

test('Wrapped rule labels preserve passive links across each continuation', async () => {
  const view = await renderBlock('--[[https://example.org Dispatch confirmation]]--', 113);
  const [rule] = parts(view, 'rule');
  assert.deepEqual(words([rule]), ['Dispatch', 'confirmatio', 'n']);
  assert.deepEqual(tags(rule, 'a').map(node => node.getAttribute('href')), Array(3).fill('https://example.org'));
});

test('The runnable code example leaves the full literal and both labels in reading order', async () => {
  const source = JSON.parse(await readFile(new URL('../examples/document-code-wrapping.json', import.meta.url), 'utf8'));
  const view = await render(source);
  assert.match(words(parts(view, 'code')).join(''), /\[frontRack, rearRack\]\.map\(readTemperature\);/);
  assert.deepEqual(parts(view, 'rule').map(rule => words([rule]).join(' ')), [
    'Collect readings from the two current locations', 'Record the collection time',
  ]);
});
