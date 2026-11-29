import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { exportXmi, render, rendererNames, validateModel, ViewSelectorSchema } from '@inkstick/core';

const example = JSON.parse(await readFile(new URL('../examples/graph-tag-port-views.json', import.meta.url), 'utf8'));

test('canonical tags and owned Port selectors keep interchange data and report missing Port IDs', () => {
  assert.deepEqual(ViewSelectorSchema.parse({ kind: 'tag', value: '部署' }), { kind: 'tag', value: '部署' });
  assert.equal(ViewSelectorSchema.safeParse({ kind: 'tag', value: '$internal' }).success, false);
  const model = exportXmi(example).model;
  assert.deepEqual(model.nodes[0].ports[0].tags, ['internal']);
  assert.deepEqual(model.nodes[1].tags, ['internal']);
  assert.equal(model.edges.length, 3);
  const bad = validateModel({ ...example, viewRules: [
    { action: 'hide', selector: { kind: 'port', owner: 'Desk', value: 'missing' } },
  ] });
  assert.equal(bad.ok, false);
  assert.deepEqual(bad.diagnostics.map(({ code, path }) => [code, path]), [['view-reference', 'viewRules.0.selector.value']]);
});

for (const renderer of rendererNames) {
  test(`${renderer} keeps hidden Port geometry and removes only selected Port connectivity`, async () => {
    const options = { renderer, metadata: false };
    const picture = await render(example, options);
    const current = picture.layout.nodes.find(({ node }) => node.id === 'Desk');
    assert.deepEqual(current.ports.map(({ id, hidden }) => [id, hidden ?? false]), [['draft', true], ['publish', false]]);
    assert.deepEqual(picture.layout.edges.map(({ edge }) => edge.id).sort(), ['draftRoute', 'publishRoute']);
    assert.doesNotMatch(picture.svg, /Draft socket|Private review|Archive socket|data-edge="(?:draft|archive)Route"|Desk\.draft/);
    assert.match(picture.svg, /data-port-owner="Desk" data-port="publish"/);
    assert.match(picture.svg, /data-edge="publishRoute"/);
    const visible = await render({ ...example, viewRules: [example.viewRules[1]] }, options);
    const control = visible.layout.nodes.find(({ node }) => node.id === 'Desk');
    const { hidden, ...geometry } = current.ports[0];
    assert.equal(hidden, true);
    assert.deepEqual(geometry, control.ports[0]);
  });
}
