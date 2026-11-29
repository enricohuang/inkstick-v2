import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { ViewOptionsSchema, exportXmi, render, rendererNames, validateModel } from '@inkstick/core';

const example = JSON.parse(await readFile(new URL('../examples/graph-ancestor-mask.json', import.meta.url), 'utf8'));

test('frame policies validate against real scopes and preserve interchange ownership', () => {
  assert.deepEqual(ViewOptionsSchema.parse(example.viewOptions), example.viewOptions);
  const exported = exportXmi(example).model;
  assert.equal(exported.nodes[1].parent, 'Workshop');
  assert.equal(exported.edges[0].from, 'Desk.outbound');
  assert.deepEqual(exported.viewOptions, example.viewOptions);
  const invalid = validateModel({ ...example, viewOptions: { retainHiddenFrames: [{ owner: 'Board', when: 'always' }] } });
  assert.deepEqual(invalid.diagnostics.map(({ code, path }) => [code, path]), [
    ['view-frame-reference', 'viewOptions.retainHiddenFrames.0.owner'],
    ['view-frame-policy', 'viewOptions.retainHiddenFrames.0.owner'],
  ]);
});

for (const renderer of rendererNames) {
  test(`${renderer} keeps a requested empty frame and removes masked contents from layout`, async () => {
    const options = { renderer, metadata: false };
    const picture = await render(example, options);
    assert.deepEqual(picture.layout.nodes.map(({ node }) => node.id).sort(), ['Board', 'Workshop']);
    assert.equal(picture.layout.nodes.find(({ node }) => node.id === 'Workshop').node.container, true);
    assert.equal(picture.layout.edges.length, 0);
    assert.match(picture.svg, /Dispatch workshop/);
    assert.doesNotMatch(picture.svg, /Sorting desk|Outbound queue|publish dispatch/);

    const conditional = await render({ ...example, viewOptions: { hiddenAncestors: 'mask',
      retainHiddenFrames: [{ owner: 'Workshop', when: 'enclosed-content' }],
    } }, options);
    assert.deepEqual(conditional.layout.nodes.map(({ node }) => node.id), ['Board']);
    assert.doesNotMatch(conditional.svg, /Dispatch workshop/);
  });
}
