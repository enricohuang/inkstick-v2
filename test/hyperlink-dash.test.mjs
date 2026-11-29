import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { extractDiagramMetadata, HyperlinkDashSchema, render, rendererNames, svgToImageMap, svgToPng, validate } from '@inkstick/core';

const sample = JSON.parse(readFileSync(new URL('../examples/hyperlink-dash.json', import.meta.url)));
function underlines(svg) {
  const root = new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement;
  return Object.fromEntries(Array.from(root.getElementsByTagName('a')).filter(el => el.getElementsByTagName('text').length)
    .map(el => [el.getAttribute('href'), Array.from(el.getElementsByTagName('path')).map(path => ({
      width: Number(path.getAttribute('stroke-width') || 1),
      dash: (path.getAttribute('stroke-dasharray') ?? '').split(/\s+/).filter(Boolean).map(Number),
    }))]));
}

function graphGeometry(layout) {
  return {
    width: layout.width, height: layout.height,
    nodes: layout.nodes.map(({ x, y, width, height, header }) => ({
      x, y, width, height, rows: header.map(row => [row.width, row.height]),
    })),
    edges: layout.edges.map(({ points }) => points),
  };
}

test('canonical hyperlink dash arrays admit a solid reset and bound the number of lengths', () => {
  for (const value of [[], [0, 0], [0, 2], [3, 0], [3, 1.5, 2], Array(16).fill(2)])
    assert.deepEqual(HyperlinkDashSchema.parse(value), value);
  for (const value of [[2], [2, -1], [1, Infinity], Array(17).fill(2)])
    assert.equal(HyperlinkDashSchema.safeParse(value).success, false);
});

for (const renderer of rendererNames) {
  test(`${renderer} dashes an inline link, resets another and preserves a UML static underline`, async () => {
    const { svg, layout } = await render(sample, { renderer });
    const styles = underlines(svg);
    assert.deepEqual(styles['https://example.org/depot'], [{ width: 2.5, dash: [4, 2] }]);
    assert.deepEqual(styles['https://example.org/dispatch'], [{ width: 1, dash: [] }]);
    assert.deepEqual(styles['https://example.org/counter'], [{ width: 1, dash: [] }]);
    const control = structuredClone(sample);
    control.styleRules[0].style.text.hyperlinkDash = [0, 0];
    const fixed = await render(control, { renderer });
    assert.deepEqual(graphGeometry(layout), graphGeometry(fixed.layout));
    assert.deepEqual(underlines(fixed.svg)['https://example.org/depot'], [{ width: 2.5, dash: [] }]);
    assert.notDeepEqual(svgToPng(svg), svgToPng(fixed.svg));
    assert.equal(svgToImageMap(svg).areas.filter(area => area.href).length, 3);
    const recorded = await render(sample, { renderer, metadata: true });
    assert.deepEqual(extractDiagramMetadata(recorded.svg).model, validate(sample).diagram);
  });
}
