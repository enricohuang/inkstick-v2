import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import {
  diagram, extractDiagramMetadata, GraphSchema, render, rendererNames, renderPageFromResult,
  SequenceSchema, TimingSchema, validateModel,
} from '@inkstick/core';

const fixture = async name => JSON.parse(await readFile(new URL(`../examples/${name}.json`, import.meta.url), 'utf8'));
const structure = await fixture('class-stereotype-delimiters');
const sequence = await fixture('sequence-stereotype-delimiters');
const timing = await fixture('timing-gaps');
const text = svg => Array.from(new DOMParser().parseFromString(svg, 'image/svg+xml').getElementsByTagName('text'),
  node => node.textContent);
const count = (labels, label) => labels.filter(value => value === label).length;

for (const [name, schema, input] of [
  ['Graph', GraphSchema, structure], ['Sequence', SequenceSchema, sequence], ['Timing', TimingSchema, timing],
]) {
  test(`${name} admits the shared optional delimiter setting`, () => {
    const { stereotypeDelimiters: _delimiters, ...plain } = input;
    assert.equal(schema.parse(plain).stereotypeDelimiters, undefined);
    assert.equal(schema.parse({ ...plain, stereotypeDelimiters: 'angle' }).stereotypeDelimiters, 'angle');
    assert.equal(schema.parse({ ...plain, stereotypeDelimiters: 'guillemet' }).stereotypeDelimiters, 'guillemet');
  });
}

test('the diagram takes a choice of delimiters and rejects an invalid option', () => {
  const result = validateModel({ ...sequence, stereotypeDelimiters: 'none' });
  assert.ok(result.diagnostics.some(item => item.path === 'stereotypeDelimiters'));
});

test('the Sequence builder preserves the diagram setting alongside the authored tag', () => {
  const result = diagram('sequence', { stereotypeDelimiters: 'angle' })
    .participant('Desk', 'Dispatch clerk', { stereotypes: ['sender'] }).build();
  assert.equal(result.stereotypeDelimiters, 'angle');
  assert.deepEqual(result.participants[0].stereotypes, ['sender']);
});

test('the Graph builder preserves the diagram setting alongside the authored tag', () => {
  const result = diagram('class', { stereotypeDelimiters: 'angle' })
    .class('Shipment', 'Shipment record', { stereotypes: ['ledger'] }).build();
  assert.equal(result.stereotypeDelimiters, 'angle');
  assert.deepEqual(result.nodes[0].stereotypes, ['ledger']);
});

test('metadata keeps the default and the original sequence tag declarations', async () => {
  const { svg } = await render(sequence, { metadata: true });
  const { model } = extractDiagramMetadata(svg);
  assert.equal(model.stereotypeDelimiters, 'angle');
  assert.deepEqual(model.participants.map(item => item.stereotypes), sequence.participants.map(item => item.stereotypes));
});

test('a UML relationship label keeps its own spelling when the node default changes', async () => {
  const { svg } = await render({
    type: 'package', stereotypeDelimiters: 'angle',
    nodes: [{ id: 'A', kind: 'package', stereotype: 'module' }, { id: 'B', kind: 'package' }],
    edges: [{ from: 'A', to: 'B', kind: 'import' }],
  });
  const labels = text(svg);
  assert.ok(labels.includes('<<module>>'));
  assert.ok(labels.includes('«import»'));
});

for (const renderer of rendererNames) {
  test(`${renderer} applies the Class default to string, typed, and legacy captions`, async () => {
    const { svg } = await render(structure, { renderer });
    const labels = text(svg);
    for (const caption of ['<<ledger>>', '<<warehouse source>>', '<<gateway>>', '<<dataType>>']) {
      assert.ok(labels.includes(caption), caption);
    }
  });

  test(`${renderer} honors individual Class captions and literal edge text`, async () => {
    const { svg } = await render(structure, { renderer });
    const labels = text(svg);
    for (const caption of ['«audited»', 'verified', '«retains»']) assert.ok(labels.includes(caption), caption);
  });

  test(`${renderer} keeps guillemets as the default for an omitted setting`, async () => {
    const { stereotypeDelimiters: _delimiters, ...plain } = structure;
    const { svg } = await render(plain, { renderer });
    assert.ok(text(svg).includes('«ledger»'));
    assert.ok(text(svg).includes('«dataType»'));
  });

  test(`${renderer} measures the chosen Sequence caption and leaves the spot glyph unchanged`, async () => {
    const { layout, svg } = await render(sequence, { renderer });
    const subtitles = layout.lifelines.map(line => line.stereotypes);
    assert.deepEqual(subtitles, [['<<sender>>'], ['<<ledger>>', '«receiver»']]);
    const labels = text(svg);
    assert.equal(count(labels, 'D'), 2);
    assert.equal(count(labels, '«request»'), 1);
  });

  test(`${renderer} shows the chosen Sequence caption on a selected logical page`, async () => {
    const { svg } = renderPageFromResult(await render(sequence, { renderer }), 2);
    const labels = text(svg);
    assert.equal(count(labels, '<<sender>>'), 2);
    assert.equal(count(labels, '<<ledger>>'), 2);
    assert.equal(count(labels, '«receiver»'), 2);
    assert.equal(count(labels, '«request»'), 0);
  });
}
