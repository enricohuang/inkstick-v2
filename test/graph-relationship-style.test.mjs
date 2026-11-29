import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { diagram, exportXmi, render, rendererNames, validateModel } from '@inkstick/core';

const example = JSON.parse(await readFile(new URL('../examples/graph-relationship-style.json', import.meta.url), 'utf8'));
const edgeGroup = (svg, id) => Array.from(new DOMParser().parseFromString(svg, 'image/svg+xml').getElementsByTagName('g'))
  .find(group => group.getAttribute('data-edge') === id);
const pens = group => Array.from(group.getElementsByTagName('path'));

for (const renderer of rendererNames) {
  test(`${renderer} paints a shared graph shaft and keeps the target marker independent`, async () => {
    const options = { renderer, metadata: false };
    const result = await render(example, options);
    const first = edgeGroup(result.svg, 'file');
    assert.equal(first.getAttribute('data-target-marker'), 'open');
    const shaft = pens(first).find(path => path.hasAttribute('stroke-dasharray'));
    assert.ok(shaft);
    assert.equal(shaft.getAttribute('stroke-dasharray'), '8 3 2 3');
    assert.equal(shaft.getAttribute('stroke-width'), '3');
    assert.equal(shaft.getAttribute('stroke'), '#326b7b');
    assert.ok(pens(first).some(path => !path.hasAttribute('stroke-dasharray')));

    const review = edgeGroup(result.svg, 'review');
    assert.ok(pens(review).every(path => !path.hasAttribute('stroke-dasharray')));
    assert.ok(pens(review).some(path => path.getAttribute('stroke') === '#9e3e24'));
    assert.deepEqual(result.layout.edges.map(({ edge }) => [edge.from, edge.to, edge.style.text.size]),
      [['Intake', 'Archive', 17], ['Audit', 'Archive', undefined]]);
    assert.equal(result.svg, (await render(example, options)).svg);
  });

  test(`${renderer} retains the navigation mark when the shaft width is zero`, async () => {
    const result = await render({ ...example, styleRules: undefined,
      edges: [{ ...example.edges[0], style: { width: 0 } }] }, { renderer, metadata: false });
    const paths = pens(edgeGroup(result.svg, 'file'));
    assert.ok(paths.some(path => path.getAttribute('stroke-width') === '0' && path.getAttribute('stroke') === 'none'));
    assert.ok(paths.some(path => path.getAttribute('stroke-width') !== '0' && path.getAttribute('stroke') !== 'none'));
  });
}

test('class rules and inline styles do not rewrite the drawing transport', () => {
  const model = validateModel(example);
  assert.ok(model.ok);
  const transported = exportXmi(model.diagram).model;
  assert.deepEqual(transported.edges, model.diagram.edges);
  assert.deepEqual(transported.styleRules, model.diagram.styleRules);
  assert.equal(transported.edges[0].style, undefined);
});

test('the Class builder accepts stable graph relationship classes and a scalar pen', async () => {
  const built = diagram('class', { styleRules: example.styleRules })
    .class('Intake').class('Archive')
    .associate('Intake', 'Archive', { id: 'file', styleClasses: ['filing'], style: { width: 2.5 } })
    .build();
  assert.deepEqual(built.edges[0].styleClasses, ['filing']);
  const view = await render(built, { metadata: false });
  assert.equal(view.layout.edges[0].edge.style.width, 2.5);
  assert.equal(view.layout.edges[0].edge.style.color, '#326b7b');
});
