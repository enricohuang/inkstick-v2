import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { ArrowHeadColorSchema, ColorSchema, exportXmi, render, rendererNames, validateModel } from '@inkstick/core';

const example = JSON.parse(await readFile(new URL('../examples/graph-endpoint-colors.json', import.meta.url), 'utf8'));
const viewGroup = (result, id) => Array.from(new DOMParser().parseFromString(result.svg, 'image/svg+xml').getElementsByTagName('g'))
  .find(node => node.getAttribute('data-edge') === id);

for (const renderer of rendererNames) {
  test(`${renderer} uses separate shaft and endpoint colors and retains hidden marker semantics`, async () => {
    const svg = await render(example, { renderer, metadata: false });
    const stored = viewGroup(svg, 'store');
    const visible = Array.from(stored.getElementsByTagName('path')).map(path => path.getAttribute('stroke'));
    assert.ok(visible.includes('#6c46a0'));
    assert.ok(visible.some(color => color?.startsWith('url(#inkstick-gradient-')));
    const trace = viewGroup(svg, 'trace');
    assert.equal(trace.getAttribute('data-target-marker'), 'open');
    const hidden = Array.from(trace.getElementsByTagName('path'));
    assert.ok(hidden.length);
    assert.ok(hidden.every(path => path.getAttribute('stroke') === '#358367' && path.hasAttribute('stroke-dasharray')));
    assert.deepEqual(svg.layout.edges.map(({ edge }) => [edge.id, edge.kind, edge.from, edge.to]),
      [['store', 'directed-association', 'Dispatch', 'Archive'], ['trace', 'dependency', 'Audit', 'Archive']]);
  });
}

test('head color remains an edge-only schema and drawing transport value', () => {
  assert.equal(ArrowHeadColorSchema.safeParse('none').success, true);
  assert.equal(ColorSchema.safeParse('none').success, false);
  const illegal = { ...example, styleRules: [{ selector: { target: 'edge', diagram: 'sequence' }, style: { headColor: 'none' } }] };
  assert.equal(validateModel(illegal).ok, false);
  const model = exportXmi(example).model;
  assert.equal(model.edges[0].style.headColor, undefined);
  assert.equal(model.edges[1].style.headColor, 'none');
  assert.deepEqual(model.styleRules, example.styleRules);
});
