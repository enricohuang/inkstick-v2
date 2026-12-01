import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { render, rendererNames } from '@inkstick/core';

const model = JSON.parse(await readFile(new URL('../examples/association-tether-ends.json', import.meta.url), 'utf8'));
const groupsOf = svg => Array.from(new DOMParser().parseFromString(svg, 'image/svg+xml').getElementsByTagName('g'));

for (const renderer of rendererNames) test(`attachment end symbols retain their own order and paint in ${renderer}`, async () => {
  const { svg, layout } = await render(model, { renderer });
  const groups = groupsOf(svg);
  const tether = groups.find(group => group.getAttribute('data-association-attachment') === 'Receipt');
  assert.equal(tether.getAttribute('data-attachment-source-marker'), 'non-navigable');
  assert.equal(tether.getAttribute('data-attachment-target-marker'), 'triangle');
  const paths = Array.from(tether.getElementsByTagName('path'));
  assert.ok(paths.some(path => path.getAttribute('stroke') === '#000080' && path.getAttribute('stroke-dasharray') === '6 4'));
  assert.ok(paths.some(path => /^url\(#/.test(path.getAttribute('stroke'))));
  const main = groups.find(group => group.getAttribute('data-edge') === 'Feeds');
  assert.equal(main.getAttribute('data-source-marker'), 'diamond-filled');
  assert.equal(main.getAttribute('data-target-marker'), 'none');
  assert.deepEqual([layout.edges[0].edge.from, layout.edges[0].edge.to], ['Rack', 'Sensor']);
  assert.ok(tether.textContent.includes('archive copy'));
});

test('navigation on an undecorated end draws an open marker without moving the route', async () => {
  const input = structuredClone(model);
  const tether = input.edges[0].associationAttachment;
  delete tether.endNotation;
  tether.navigation = 'target';
  const open = await render(input);
  const group = groupsOf(open.svg).find(g => g.hasAttribute('data-association-attachment'));
  assert.equal(group.getAttribute('data-attachment-source-marker'), 'none');
  assert.equal(group.getAttribute('data-attachment-target-marker'), 'open');
  delete tether.navigation;
  const plain = await render(input);
  assert.deepEqual(open.layout.associationClassLinks[0].points, plain.layout.associationClassLinks[0].points);
  assert.deepEqual(open.layout.edges[0].points, plain.layout.edges[0].points);
});
