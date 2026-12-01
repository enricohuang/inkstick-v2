import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { diagram, extractDiagramMetadata, render, rendererNames, validateModel } from '@inkstick/core';

const input = JSON.parse(await readFile(new URL('../examples/object-slot-visibility-filters.json', import.meta.url), 'utf8'));
const rows = result => result.layout.nodes.find(node => node.node.id === 'Desk').compartments.flat().map(row => row.text);

test('field visibility membership can overlap a method glyph without changing its slot', async () => {
  for (const renderer of rendererNames) {
    const filtered = await render(input, { renderer, metadata: true });
    assert.deepEqual(rows(filtered), ['status()', 'batchId = 417']);
    const { model } = extractDiagramMetadata(filtered.svg);
    assert.equal(model.nodes[0].attributes[0].filterAsField, true);
    assert.equal(model.nodes[0].operations.length, 0);
    const unfiltered = await render({ ...input, viewRules: undefined }, { renderer });
    assert.deepEqual(rows(unfiltered), ['record()', 'status()', 'batchId = 417']);
    assert.match(unfiltered.svg, /data-member-kind="operation"[^>]*data-member-key="attributes\.0"/);
  }
});

test('custom Object rows and attached notes share the whole fields control', async () => {
  const model = diagram('object').object('Desk', 'Receiving desk', {
    memberCompartments: [{
      title: 'Slots', separator: 'solid', rows: [{ kind: 'literal', member: '-receive()', presentation: {
        visibility: 'private', displayKind: 'method', filterAsField: true,
      } }],
    }],
  }).note('Hint', 'Check the specimen seal', { attachment: { of: 'Desk', member: 'receive' } }).build();
  const filter = (area, visibility) => ({ action: 'hide', selector: { kind: 'id', value: 'Desk' }, area, ...(visibility && { visibility }) });
  const cases = [[filter('operations'), true], [filter('attributes'), false], [filter('attributes', 'private'), false]];
  for (const renderer of rendererNames) for (const [rule, visible] of cases) {
    const { layout } = await render({ ...model, viewRules: [rule] }, { renderer });
    assert.equal(layout.nodes.some(node => node.node.id === 'Hint'), visible);
    assert.equal(rows({ layout }).includes('receive()'), visible);
  }
});

test('slot filter membership accepts booleans in body and structured rows', async () => {
  const model = diagram('object').object('Desk', 'Desk', {
    body: ['-caption'], bodyPresentations: { 0: { filterAsField: false, visibility: 'private' } },
  }).build();
  assert.equal(validateModel(model).ok, true);
  const filtered = await render({ ...model, viewRules: input.viewRules });
  assert.deepEqual(rows(filtered), ['caption']);
  const malformed = structuredClone(input);
  malformed.nodes[0].attributes[0].filterAsField = 'true';
  assert.equal(validateModel(malformed).ok, false);
});
