import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { exportXmi, render, rendererNames, renderText, validateModel } from '@inkstick/core';

const example = JSON.parse(await readFile(new URL('../examples/graph-element-views.json', import.meta.url), 'utf8'));
const original = { ...example, viewRules: undefined };
const renderWith = (viewRules, renderer) => render({ ...original, viewRules }, { renderer, metadata: false });
const rule = (action, value) => ({ action, selector: { kind: 'id', value } });

for (const renderer of rendererNames) {
  test(`${renderer} keeps hidden geometry and filters hidden ink and descriptions`, async () => {
    const unfiltered = await renderWith(undefined, renderer);
    const hidden = await renderWith([rule('hide', 'Draft')], renderer);
    assert.deepEqual(hidden.layout, unfiltered.layout);
    assert.doesNotMatch(hidden.svg, /Draft worksheet|prepares draft|data-edge="draftRoute"/);
    assert.match(hidden.svg, /data-node="Archive"/);

    const current = await render(example, { renderer, metadata: false });
    assert.equal(current.layout.nodes.some(node => node.node.id === 'Draft'), true);
    assert.equal(current.layout.nodes.some(node => node.node.id === 'Archive'), false);
    assert.equal(current.layout.edges.some(item => item.edge.id === 'archiveRoute'), false);
    assert.doesNotMatch(current.svg, /Draft worksheet|Old archive|prepares draft|consults archive/);
    assert.match(current.svg, /data-edge="receiptRoute"/);

    const restored = await renderWith([rule('hide', 'Draft'), rule('remove', 'Draft'), rule('restore', 'Draft')], renderer);
    assert.equal(restored.svg, hidden.svg);
    const shown = await renderWith([rule('hide', 'Draft'), rule('show', 'Draft')], renderer);
    assert.equal(shown.svg, unfiltered.svg);
  });
}

test('an explicitly removed owner takes its descendants out of layout', async () => {
  const tree = {
    type: 'class', edges: [],
    nodes: [{ kind: 'package', id: 'Shelf' }, { kind: 'class', id: 'Box', parent: 'Shelf' }],
  };
  const removed = await render({ ...tree, viewRules: [rule('remove', 'Shelf'), rule('restore', 'Box')] });
  assert.equal(removed.layout.nodes.length, 0);
  const emptyShelf = await render({ ...tree, viewRules: [rule('remove', 'Box')] });
  assert.equal(emptyShelf.layout.nodes[0].node.container, true);
  assert.equal(emptyShelf.layout.nodes[0].node.id, 'Shelf');
});

test('terminal views and interchange share the source while projecting different output', async () => {
  const terminal = await renderText(example);
  assert.match(terminal.text, /Receipt/);
  assert.doesNotMatch(terminal.text, /Old archive|Draft worksheet/);
  const xmi = exportXmi(example);
  assert.deepEqual(xmi.model.nodes.map(node => node.id), example.nodes.map(node => node.id));
  assert.deepEqual(xmi.model.edges.map(edge => edge.id), example.edges.map(edge => edge.id));
  const invalid = validateModel({ ...example, viewRules: [{ ...rule('remove', 'Archive'), area: 'spot' }] });
  assert.equal(invalid.ok, false);
  assert.deepEqual(invalid.diagnostics.map(({ code, path }) => [code, path]), [['view-rule', 'viewRules.0']]);
});
