import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { diagram, parseModel, render, rendererNames, validate } from '@inkstick/core';

const sample = JSON.parse(await readFile(new URL('../examples/classifier-row-typography.json', import.meta.url), 'utf8'));

for (const renderer of rendererNames) test(renderer + ' measures typed and opaque rows with independent typography', async () => {
  const model = parseModel(sample);
  const { layout, svg } = await render(model, { renderer });
  const rows = new Map(layout.nodes[0].compartments.flat().map(row => [row.key, row]));
  const sizes = ['attributes.0','attributes.1','operations.0','body.0','body.1']
    .map(key => rows.get(key).appearance.size);
  assert.deepEqual(sizes, [20,15,18,15,19]);
  assert.equal(rows.get('attributes.0').appearance.typography.font, 'mono');
  assert.equal(rows.get('operations.0').underline, true);
  assert.equal(rows.get('body.1').appearance.style.color, '#155c4f');
  assert.match(svg, /fill="#155c4f"[^>]*>Keep the original receipt<\/text>/);
  assert.ok(rows.get('body.1').height > rows.get('body.0').height);
  assert.equal(model.nodes[0].body[1], 'Keep the original receipt');
});

test('builder options and font validation keep the authored row address', () => {
  const model = diagram('class').class('Parcel', 'Parcel', {
    body: ['Signed confirmation'], bodyTextStyles: { 0: { font: 'mono' } },
    attributes: [{ name: 'signature', textStyle: { size: 20 } }],
  }).build();
  assert.deepEqual(model.nodes[0].bodyTextStyles, { 0: { font: 'mono' } });
  assert.equal(model.nodes[0].attributes[0].textStyle.size, 20);
  const missing = validate({ type: 'class', edges: [], nodes: [{ id: 'Parcel', kind: 'class', body: ['Signed'],
    bodyTextStyles: { 0: { font: 'UnregisteredTestFamily' } } }] });
  assert.equal(missing.ok, false);
  assert.ok(missing.diagnostics.some(diagnostic => diagnostic.code === 'font-unregistered'
    && diagnostic.path === 'nodes.0.bodyTextStyles.0.font'));
});
