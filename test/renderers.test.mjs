import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { getRenderingBackend, parseText, render, rendererNames, renderPng } from '@inkstick/core';

const root = new URL('../', import.meta.url);
const classText = await readFile(new URL('examples/class.ink', root), 'utf8');
const sequenceText = await readFile(new URL('examples/sequence.ink', root), 'utf8');

test('Excalidraw measures and paints with the pinned Excalifont derivative', async () => {
  assert.deepEqual(rendererNames, ['inkstick', 'excalidraw']);
  const provenance = JSON.parse(await readFile(new URL('third_party/excalidraw/font-provenance.json', root), 'utf8'));
  const bytes = await readFile(new URL(provenance.output, root));
  assert.equal(createHash('sha256').update(bytes).digest('hex'), provenance.sha256);
  const backend = getRenderingBackend('excalidraw');
  assert.equal(backend.text.family, 'Inkstick Excalifont');
  assert.equal(backend.text.embeddedFont, bytes.toString('base64'));
  const model = parseText(classText);
  model.nodes[0].label = 'Library Catalogue Collections and Archives';
  const { layout, svg } = await render(model, { renderer: 'excalidraw' });
  assert.ok(svg.includes(backend.text.embeddedFont));
  assert.match(svg, /font-family="Inkstick Excalifont"/);
  assert.equal(layout.nodes[0].width, Math.max(192, ...layout.nodes[0].header.map(line => backend.text.measure(line.text) + 40)));
});

test('both backends keep Class endpoints and Sequence message order', async () => {
  for (const renderer of rendererNames) {
    const graph = await render(classText, { renderer });
    assert.deepEqual(graph.layout.edges.map(({ edge }) => [edge.from, edge.to]), [['Article', 'Entry']]);
    assert.match(graph.svg, /data-target-marker="triangle"/);
    const sequence = await render(sequenceText, { renderer });
    assert.deepEqual(sequence.layout.rows.map(({ event }) => [event.from, event.to]), [
      ['Reader', 'Library'], ['Library', 'Reader'],
    ]);
    assert.match(sequence.svg, /data-kind="reply" data-target-marker="open"/);
  }
});

test('Excalidraw SVG is seeded and PNG uses the same scene dimensions', async () => {
  const options = { renderer: 'excalidraw' };
  const image = await render(sequenceText, options);
  assert.equal(image.svg, (await render(sequenceText, options)).svg);
  assert.notEqual(image.svg, (await render({ ...parseText(sequenceText), seed: 317 }, options)).svg);
  const png = await renderPng(sequenceText, options);
  assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [image.width, image.height]);
});
