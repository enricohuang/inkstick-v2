import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { diagram, parseText, render, rendererNames } from '@inkstick/core';

const source = await readFile(new URL('../examples/source-use-case-actor-silhouette.ink', import.meta.url), 'utf8');
const actorGlyphs = svg => [...svg.matchAll(/data-actor-style="([^\"]+)"/g)].map(row => row[1]);

function reception({ nodes, edges }) {
  return [nodes.map(({ x, y, width, height }) => [x, y, width, height]), edges.map(edge => edge.points)];
}

test('compact Graph ActorStyle reaches the drawn Actor with fixed reception', async () => {
  const model = parseText(source);
  const { styleRules, ...baseline } = model;
  for (const renderer of rendererNames) {
    const ruled = await render(model, { renderer });
    const unruled = await render(baseline, { renderer });
    assert.deepEqual(actorGlyphs(ruled.svg), ['awesome']);
    assert.ok(ruled.layout.edges.every(({ edge }) => edge.style?.actorStyle === undefined));
    assert.deepEqual(reception(ruled.layout), reception(unruled.layout));
  }
});

test('Graph Actor rules honor a family, a node selector and inline choices', async () => {
  const rule = { selector: { target: 'node', kind: 'actor', diagram: 'communication' }, style: { actorStyle: 'awesome' } };
  const model = diagram('communication', { styleRules: [rule] }).actor('Borrower').actor('Steward', 'Tool steward', { style: { actorStyle: 'hollow' } })
    .object('Desk').connect('Borrower', 'Desk', 'link').connect('Steward', 'Desk', 'link').build();
  for (const renderer of rendererNames) {
    const ruled = await render(model, { renderer });
    assert.deepEqual(actorGlyphs(ruled.svg), ['awesome', 'hollow']);
    const inactive = { ...model, styleRules: [{ ...rule, selector: { ...rule.selector, diagram: 'use-case' } }] };
    assert.deepEqual(actorGlyphs((await render(inactive, { renderer })).svg), ['hollow']);
  }
});

test('a compact Graph Actor setting preserves the Business Actor emblem', async () => {
  const model = parseText('skinparam actorStyle hollow\nactor/ Steward\nusecase Return\nSteward --> Return');
  for (const renderer of rendererNames) {
    const { svg } = await render(model, { renderer });
    assert.deepEqual(actorGlyphs(svg), []);
    assert.match(svg, /data-business-actor-slash="true"/);
  }
});
