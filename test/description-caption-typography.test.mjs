import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { extractDiagramMetadata, render, rendererNames, validate } from '@inkstick/core';

const sample = JSON.parse(readFileSync(new URL('../examples/description-caption-typography.json', import.meta.url), 'utf8'));
const svgRoot = svg => new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement;

for (const renderer of rendererNames) {
  test(renderer + ' measures internal and external stencil captions with their authored styling', async () => {
    const options = { renderer, metadata: true };
    const unstyled = { ...sample, nodes: sample.nodes.map(({ style, headerTextStyle, stereotypeTextStyle, ...node }) => node) };
    const [styled, control] = await Promise.all([render(sample, options), render(unstyled, options)]);
    assert.deepEqual(extractDiagramMetadata(styled.svg).model, validate(sample).diagram);
    assert.ok(styled.layout.nodes.find(placed => placed.node.id === 'Archive').headerHeight >
      control.layout.nodes.find(placed => placed.node.id === 'Archive').headerHeight);
    const root = svgRoot(styled.svg);
    const rows = Array.from(root.getElementsByTagName('text'));
    for (const [text, size, color] of [
      ['Transfer window', '25', '#28546d'],
      ['Records locker', '22', '#28546d'],
      ['«certified»', '17', '#8e3a60'],
    ]) {
      const glyph = rows.find(node => node.textContent === text);
      assert.ok(glyph, text);
      assert.equal(glyph.getAttribute('font-size'), size);
      assert.equal(glyph.getAttribute('fill'), color);
      if (text !== 'Transfer window') assert.equal(glyph.getAttribute('font-family'), 'Inkstick Mono');
    }
    assert.deepEqual(styled.layout.edges.map(({ edge }) => [edge.from, edge.to]), [['Intake', 'Archive']]);
  });

  test(renderer + ' resolves description label rules before the inline typography', async () => {
    const input = { ...sample, styleRules: [
      { selector: { target: 'node-header', id: 'Intake' }, style: { text: { font: 'mono', size: 20, color: '#2a5c42' } } },
    ] };
    const { svg } = await render(input, { renderer });
    const node = Array.from(svgRoot(svg).getElementsByTagName('text')).find(node => node.textContent === 'Transfer window');
    assert.equal(node.getAttribute('font-family'), 'Inkstick Mono');
    assert.equal(node.getAttribute('font-size'), '25');
    assert.equal(node.getAttribute('fill'), '#28546d');
  });
}
