import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { exportXmi, render, rendererNames, validateModel } from '@inkstick/core';

const example = JSON.parse(await readFile(new URL('../examples/graph-relationship-gradients.json', import.meta.url), 'utf8'));
const inspect = svg => {
  const document = new DOMParser().parseFromString(svg, 'image/svg+xml');
  const gradients = new Map(Array.from(document.getElementsByTagName('linearGradient'), gradient => [
    gradient.getAttribute('id'), { units: gradient.getAttribute('gradientUnits'),
      colors: Array.from(gradient.getElementsByTagName('stop'), stop => stop.getAttribute('stop-color')) },
  ]));
  const edge = id => Array.from(document.getElementsByTagName('g')).find(group => group.getAttribute('data-edge') === id);
  const shapePaints = group => Array.from(group.getElementsByTagName('*')).flatMap(node =>
    ['fill', 'stroke'].flatMap(name => {
      const id = /^url\(#([^\)]+)\)$/.exec(node.getAttribute(name))?.[1];
      return id ? [gradients.get(id)] : [];
    }));
  return { gradients, edge, shapePaints };
};

for (const renderer of rendererNames) {
  test(`${renderer} draws shaft and open-head gradients while keeping a cleared diamond scalar`, async () => {
    const options = { renderer, metadata: false };
    const result = await render(example, options);
    const { edge, shapePaints } = inspect(result.svg);
    const shaft = { units: 'userSpaceOnUse', colors: ['#bb2025', '#2b479e'] };
    const head = { units: 'userSpaceOnUse', colors: ['#2a7947', '#d8a530'] };
    assert.equal(edge('file').getAttribute('data-target-marker'), 'open');
    const firstPaints = shapePaints(edge('file'));
    assert.ok(firstPaints.some(paint => paint.colors[0] === shaft.colors[0]));
    assert.ok(firstPaints.some(paint => paint.colors[0] === head.colors[0]));
    for (const paint of firstPaints) assert.deepEqual(paint, paint.colors[0] === shaft.colors[0] ? shaft : head);
    const retain = edge('retain');
    assert.equal(retain.getAttribute('data-source-marker'), 'diamond-filled');
    assert.ok(shapePaints(retain).length);
    assert.ok(shapePaints(retain).every(paint => paint.colors[0] === shaft.colors[0]));
    assert.equal(retain.getElementsByTagName('polygon')[0].getAttribute('fill'), '#354759');

    const plain = await render({ ...example, styleRules: undefined,
      edges: example.edges.map(edge => ({ ...edge, style: undefined })) }, options);
    assert.deepEqual(result.layout.edges.map(({ points }) => points), plain.layout.edges.map(({ points }) => points));
  });
}

test('the drawing XMI projection preserves the authored graph gradients and scalar reset', () => {
  const checked = validateModel(example);
  assert.ok(checked.ok);
  const fixture = exportXmi(checked.diagram).model;
  assert.deepEqual(fixture.styleRules, checked.diagram.styleRules);
  assert.equal(fixture.edges[1].style.headGradient, null);
  assert.equal(fixture.edges[0].style, undefined);
});
