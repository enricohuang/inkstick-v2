import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { diagram, render, rendererNames } from '@inkstick/core';

const sample = JSON.parse(await readFile(new URL('../examples/classifier-heading-fill.json', import.meta.url), 'utf8'));

for (const renderer of rendererNames) test(renderer + ' clips the header fill without changing compartments or marker positions', async () => {
  const { layout, svg } = await render(sample, { renderer });
  assert.match(svg, /data-header-fill="Register"/);
  assert.match(svg, /data-header-fill="Receipt"/);
  assert.match(svg, /clip-path="url\(#box-clip-[a-f0-9]+\)"/);
  assert.match(svg, /fill="#153b54"/);
  assert.match(svg, /fill="#f4e8d4"/);
  assert.match(svg, /fill="#ffffff"[^>]*>Custody register<\/text>/);
  assert.match(svg, /stop-color="#b8d8cd"/);
  const baseline = structuredClone(sample);
  delete baseline.nodes[0].headerFillStyle;
  delete baseline.styleRules;
  const without = (await render(baseline, { renderer })).layout;
  const extent = node => [node.x, node.y, node.width, node.height, node.headerHeight,
    node.compartments.flat().map(row => row.key)];
  assert.deepEqual(layout.nodes.map(extent), without.nodes.map(extent));
  assert.deepEqual(layout.edges.map(edge => edge.points), without.edges.map(edge => edge.points));
});

test('the builder retains an independent header paint and honors a disabled fill', async () => {
  const drawing = diagram('class').class('Paid', 'Paid receipt', {
    headerFillStyle: { fill: 'none', background: '#121c23' }, style: { background: '#ebe2d9' },
  });
  assert.deepEqual(drawing.build().nodes[0].headerFillStyle, { fill: 'none', background: '#121c23' });
  const { svg } = await render(drawing);
  assert.doesNotMatch(svg, /data-header-fill="Paid"/);
  assert.match(svg, /fill="#ebe2d9"/);
});
