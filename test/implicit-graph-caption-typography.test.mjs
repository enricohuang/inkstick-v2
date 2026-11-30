import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { extractDiagramMetadata, render, rendererNames, validate } from '@inkstick/core';

const sample = JSON.parse(readFileSync(new URL('../examples/implicit-graph-caption-typography.json', import.meta.url), 'utf8'));
const images = svg => Array.from(new DOMParser().parseFromString(svg, 'image/svg+xml').getElementsByTagName('text'));
const glyph = (rows, label) => rows.find(row => row.textContent === label);

for (const renderer of rendererNames) {
  test(renderer + ' applies typography to implicit Actor and Use Case notation', async () => {
    const result = await render(sample, { renderer, metadata: true });
    const rows = images(result.svg);
    for (const [label, size, color] of [
      ['Dispatch lead', '24', '#28546d'], ['«authorized»', '17', '#8e3a60'], ['Request release', '23', '#2a5c42'],
    ]) {
      const row = glyph(rows, label);
      assert.ok(row, label);
      assert.equal(row.getAttribute('font-size'), size);
      assert.equal(row.getAttribute('fill'), color);
    }
    assert.equal(glyph(rows, 'Dispatch lead').getAttribute('font-family'), 'Inkstick Mono');
    assert.deepEqual(extractDiagramMetadata(result.svg).model, validate(sample).diagram);
    assert.deepEqual(result.layout.edges.map(({ edge }) => [edge.from, edge.to]), [['Coordinator', 'Release']]);
  });

  test(renderer + ' draws measured caption styles in typed Component and Deployment symbols', async () => {
    for (const [type, kind] of [['component', 'component'], ['component', 'artifact'], ['deployment', 'device'], ['deployment', 'execution-environment']]) {
      const input = { type, nodes: [{ id: 'Archive', kind, label: 'Archive unit', style: { text: { font: 'mono', size: 26 } },
        headerTextStyle: { color: '#28546d' } }] };
      const result = await render(input, { renderer });
      const row = glyph(images(result.svg), 'Archive unit');
      assert.ok(row, kind);
      assert.equal(row.getAttribute('font-family'), 'Inkstick Mono');
      assert.equal(row.getAttribute('font-size'), '26');
      assert.equal(row.getAttribute('fill'), '#28546d');
    }
  });
}
