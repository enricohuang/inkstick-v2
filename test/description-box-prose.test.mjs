import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { DescriptionSectionSchema, diagram, exportXmi, layoutGraph, parseModel, render, rendererNames, validateModel } from '@inkstick/core';

const example = JSON.parse(await readFile(new URL('../examples/description-box-prose.json', import.meta.url), 'utf8'));

test('ordered description sections have stable defaults and typed XMI identity', () => {
  assert.deepEqual(DescriptionSectionSchema.parse({}), { separator: 'solid', rows: [] });
  const model = diagram('deployment').description('artifact', 'replica', 'Service replica', {
    descriptionSections: [{ title: 'Backup', rows: ['Rotate every hour'] }, { separator: 'none', rows: ['Verify receipt'] }],
  }).build();
  assert.deepEqual(model.nodes[0].descriptionSections.map(section => section.separator), ['solid', 'none']);
  assert.deepEqual(exportXmi(model).model.nodes[0].descriptionSections, model.nodes[0].descriptionSections);
  assert.match(exportXmi(model).xml, /xmi:type="uml:Artifact"/);
});

test('description prose requires a stencil and rejects classifier rows on that stencil', () => {
  const original = example.nodes[0];
  for (const [node, code, path] of [
    [{ ...original, kind: 'class', descriptionShape: undefined }, 'description-sections-owner', 'nodes.0.descriptionSections'],
    [{ ...original, body: ['conflicting member'] }, 'description-members', 'nodes.0'],
    [{ ...original, descriptionSections: [] }, 'schema', 'nodes.0.descriptionSections'],
    [{ ...original, descriptionSections: [{ separator: 'unknown' }] }, 'schema', 'nodes.0.descriptionSections.0.separator'],
  ]) {
    const result = validateModel({ type: 'class', nodes: [node] });
    assert.equal(result.ok, false);
    assert.ok(result.diagnostics.some(row => row.code === code && row.path === path));
  }
});

test('State scope layout reserves the description band before placing child vertices', async () => {
  const model = parseModel({ type: 'state', nodes: [
    { id: 'receipt', kind: 'group', descriptionShape: 'artifact', descriptionSections: [{ rows: ['Check the tray'] }] },
    { id: 'ready', kind: 'state', parent: 'receipt' },
    { id: 'auxiliary', kind: 'state', regionLayout: 'stacked' },
    { id: 'review', kind: 'region', parent: 'auxiliary' },
  ] });
  const { nodes: [receipt, ready] } = await layoutGraph(model);
  assert.ok(ready.y >= receipt.y + receipt.headerHeight + receipt.descriptionProse.height + 20);
});

for (const renderer of rendererNames) {
  test(`${renderer} keeps ordered prose above children and gives each separator its own geometry`, async () => {
    const result = await render(example, { renderer, metadata: false });
    const [manifest, storage, dispatch] = result.layout.nodes;
    assert.ok(manifest.descriptionProse.height > 100);
    assert.ok(storage.y >= manifest.y + manifest.headerHeight + manifest.descriptionProse.height + 20);
    assert.equal(dispatch.descriptionProse.sections.length, 2);
    const document = new DOMParser().parseFromString(result.svg, 'image/svg+xml');
    const groups = [...document.getElementsByTagName('g')].filter(group => group.hasAttribute('data-description-separator'));
    assert.deepEqual(groups.map(group => group.getAttribute('data-description-separator')), ['double', 'dotted', 'thin']);
    assert.ok(groups[0].getElementsByTagName('path').length >= 2);
    assert.match(groups[1].toString(), /stroke-dasharray="/);
    assert.match(groups[2].toString(), /stroke-width="0.75"/);
    assert.match(result.svg, /arrival code/);
    assert.match(result.svg, /font-size="15"[^>]*>Before handling/);
    assert.deepEqual(exportXmi(parseModel(example)).model.nodes[0].descriptionSections, example.nodes[0].descriptionSections);
  });
}
