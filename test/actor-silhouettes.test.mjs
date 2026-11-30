import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { actorStyles, applyStyleRules, diagram, parseDiagram, render, renderPage, rendererNames } from '@inkstick/core';

async function example(name) {
  return parseDiagram(JSON.parse(await readFile(new URL('../examples/' + name + '.json', import.meta.url), 'utf8')));
}

function geometry({ nodes, edges }) {
  return [nodes.map(({ x, y, width, height }) => [x, y, width, height]), edges.map(({ points }) => points)];
}

function count(svg, value) {
  return (svg.match(new RegExp('data-actor-style="' + value + '"', 'g')) ?? []).length;
}

test('canonical Actor artwork preserves measured positions and relationship receptions', async () => {
  assert.deepEqual(actorStyles, ['stickman', 'awesome', 'hollow']);
  const model = await example('actor-silhouettes');
  const baseline = structuredClone(model);
  for (const node of baseline.nodes) if (node.style) delete node.style.actorStyle;
  for (const renderer of rendererNames) {
    const painted = await render(model, { renderer });
    assert.deepEqual(geometry(painted.layout), geometry((await render(baseline, { renderer })).layout));
    assert.equal(count(painted.svg, 'awesome'), 1);
    assert.equal(count(painted.svg, 'hollow'), 1);
    assert.equal(painted.svg, (await render(model, { renderer })).svg);
  }
});

test('only Actor participants own a silhouette on each logical page', async () => {
  const model = await example('sequence-actor-silhouette');
  model.styleRules = [{ selector: { target: 'element' }, style: { actorStyle: 'awesome' } }];
  const applied = applyStyleRules(model);
  assert.equal(applied.participants[0].style.actorStyle, 'hollow');
  assert.equal(applied.participants[1].style, undefined);
  assert.equal(applied.events[0].style, undefined);
  for (const renderer of rendererNames) {
    for (const page of [1, 2]) {
      const { svg } = await renderPage(model, page, { renderer });
      assert.equal(count(svg, 'hollow'), 2);
      assert.equal(count(svg, 'awesome'), 0);
    }
  }
});

test('business Actor and ordinary use case symbols keep their own silhouettes', async () => {
  const model = diagram('use-case').description('actor-business', 'Steward').usecase('Borrow')
    .connect('Steward', 'Borrow', 'directed-association').build();
  const ruled = { ...model, styleRules: [{ selector: { target: 'element' }, style: { actorStyle: 'hollow' } }] };
  for (const renderer of rendererNames) {
    const painted = await render(ruled, { renderer });
    const original = await render(model, { renderer });
    assert.match(painted.svg, /data-business-actor-slash="true"/);
    assert.equal(count(painted.svg, 'hollow'), 0);
    assert.deepEqual(geometry(painted.layout), geometry(original.layout));
    assert.match(original.svg, /data-business-actor-slash="true"/);
  }
});
