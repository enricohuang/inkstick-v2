import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { diagram, edgeNotation, parseModel, render, rendererNames, validateModel } from '@inkstick/core';

const input = JSON.parse(await readFile(new URL('../examples/component-assembly.json', import.meta.url), 'utf8'));

test('Assembly models keep the builder provider and consumer endpoints in order', () => {
  const built = diagram('component', { title: input.title })
    .component('Events', 'Parcel events', { ports: [{ id: 'publish' }] })
    .component('Notify', 'Notifications', { ports: [{ id: 'receive', side: 'west' }] })
    .assemble('Events.publish', 'Notify.receive').build();
  assert.deepEqual(built, parseModel(input));
  assert.deepEqual(edgeNotation(built.edges[0]), { source: 'none', target: 'none', dashed: false });
});

for (const renderer of rendererNames) test(`Assembly ball orientation follows the preserved route in ${renderer}`, async () => {
  for (const [direction, vector] of Object.entries({ right: [1, 0], left: [-1, 0], up: [0, -1], down: [0, 1] })) {
    const source = diagram('component', { direction }).component('Provider').component('Consumer').assemble('Provider', 'Consumer').build();
    const { layout, svg } = await render(source, { renderer });
    const [glyph] = layout.interfaceGlyphs;
    assert.deepEqual([glyph.direction.x, glyph.direction.y], vector);
    assert.equal(glyph.kind, 'assembly-right');
    assert.equal(glyph.end - glyph.start, 20);
    assert.match(svg, /data-interface-position="middle" data-interface-kind="assembly-right"/);
    assert.deepEqual(layout.edges.map(({ edge }) => [edge.from, edge.to]), [['Provider', 'Consumer']]);
  }
});

test('an Assembly between named interfaces retains the symbols and orients the socket toward the ball', async () => {
  const model = diagram('component', { direction: 'right' })
    .node('provided-interface', 'Events').node('required-interface', 'Receive').assemble('Events', 'Receive').build();
  const { layout, svg } = await render(model);
  assert.deepEqual(layout.nodes[1].interfaceOpening, { x: -1, y: 0 });
  assert.equal(layout.interfaceGlyphs, undefined);
  assert.equal((svg.match(/data-interface-symbol=/g) ?? []).length, 2);
  assert.equal(layout.edges[0].edge.kind, 'assembly');
});

test('the canonical Assembly relation stays within Component and Composite Structure', () => {
  const model = parseModel(input);
  const validation = validateModel({ ...model, type: 'class', nodes: model.nodes.map(node => ({ ...node, kind: 'class' })) });
  assert.equal(validation.ok, false);
  assert.deepEqual(validation.diagnostics.map(({ code, path }) => [code, path]), [['notation', 'edges.0.kind']]);
});
