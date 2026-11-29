import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import {
  diagram, extractDiagramMetadata, parseModel, ParticipantSchema, render, rendererNames, renderPageFromResult, SequenceViewSchema,
} from '@inkstick/core';

const example = JSON.parse(await readFile(new URL('../examples/sequence-participant-stereotypes.json', import.meta.url), 'utf8'));
const { view: _view, ...top } = example;
const store = example.participants[1].stereotypes;
const find = (layout, id) => layout.lifelines.find(line => line.participant.id === id);
function captions(svg, attribute, id) {
  const document = new DOMParser().parseFromString(svg, 'image/svg+xml');
  const group = Array.from(document.getElementsByTagName('g')).find(node => node.getAttribute(attribute) === id);
  assert.ok(group, `${attribute} ${id}`);
  return new Map(Array.from(group.getElementsByTagName('text')).map(text => [text.textContent, {
    y: Number(text.getAttribute('y')), size: Number(text.getAttribute('font-size')),
  }]));
}

test('the canonical participant schema accepts ordered display stereotypes', () => {
  assert.deepEqual(ParticipantSchema.parse({ id: 'Register', stereotypes: store }).stereotypes, store);
});

test('an empty stereotype list is invalid on a participant', () => {
  assert.equal(ParticipantSchema.safeParse({ id: 'Register', stereotypes: [] }).success, false);
});

test('the view schema accepts visibility and vertical placement controls together', () => {
  const view = { stereotypes: false, stereotypePosition: 'top' };
  assert.deepEqual(SequenceViewSchema.parse(view), view);
  assert.equal(SequenceViewSchema.safeParse({ stereotypePosition: 'left' }).success, false);
});

test('the JavaScript builder preserves a typed participant stereotype', () => {
  const result = diagram('sequence').participant('Register', 'Stock register', { stereotypes: store }).build();
  assert.deepEqual(result.participants[0].stereotypes, store);
});

test('canonical normalization preserves stereotype identity separately from display text', () => {
  const result = parseModel(example);
  assert.deepEqual(result.participants[1].stereotypes[0], {
    name: 'warehouseRecords', label: 'warehouse records', delimiters: 'angle',
  });
});

test('a long stereotype caption wraps into measured rows', async () => {
  const long = 'A very long stereotype caption that might wrap if measured against the standard width limit';
  const input = { ...top, participants: [top.participants[0], { ...top.participants[1], stereotypes: [long] }] };
  const line = find((await render(input)).layout, 'Register');
  assert.deepEqual(line.stereotypes, [
    '«A very long stereotype caption', 'that might wrap if measured', 'against the standard width', 'limit»',
  ]);
});

test('typed stereotype captions can render without visible delimiters', async () => {
  const input = { ...top, participants: [top.participants[0], { ...top.participants[1], stereotypes: [
    { name: 'primary', label: 'Dispatch', delimiters: 'none' },
  ] }] };
  const { svg } = await render(input);
  assert.ok(captions(svg, 'data-participant', 'Register').has('Dispatch'));
});

test('SVG recovery preserves canonical tags and view controls', async () => {
  const { svg } = await render(example, { metadata: true });
  const { model } = extractDiagramMetadata(svg);
  assert.deepEqual(model.participants[1].stereotypes, store);
  assert.deepEqual(model.view, example.view);
});

for (const renderer of rendererNames) {
  test(`${renderer} paints 15 px stereotype captions above the participant by default`, async () => {
    const { svg } = await render(top, { renderer });
    const rows = captions(svg, 'data-participant', 'Register');
    assert.equal(rows.get('<<warehouse records>>').size, 15);
    assert.ok(rows.get('<<warehouse records>>').y < rows.get('«receiver»').y);
    assert.ok(rows.get('«receiver»').y < rows.get('Stock register').y);
  });

  test(`${renderer} places a bottom stereotype block below the authored name`, async () => {
    const { svg } = await render(example, { renderer });
    const rows = captions(svg, 'data-participant', 'Register');
    assert.ok(rows.get('Stock register').y < rows.get('<<warehouse records>>').y);
    const actor = captions(svg, 'data-participant', 'Desk');
    assert.ok(actor.get('Dispatch clerk').y < actor.get('«sender»').y);
  });

  test(`${renderer} measures exactly one additional line band for each visible stereotype`, async () => {
    const shown = (await render(top, { renderer })).layout;
    const hidden = (await render({ ...top, view: { stereotypes: false } }, { renderer })).layout;
    assert.equal(find(shown, 'Register').headerHeight - find(hidden, 'Register').headerHeight, 52);
    assert.equal(find(shown, 'Desk').headerHeight - find(hidden, 'Desk').headerHeight, 26);
  });

  test(`${renderer} paints stereotype captions in participant headers and footboxes on each page`, async () => {
    const image = await render(example, { renderer });
    for (const page of [1, 2]) {
      const { svg } = renderPageFromResult(image, page);
      assert.ok(captions(svg, 'data-participant', 'Register').has('«receiver»'));
      assert.ok(captions(svg, 'data-footbox', 'Register').has('«receiver»'));
    }
  });

  test(`${renderer} hides visible stereotypes while resolving the complete canonical tags`, async () => {
    const input = { ...example, view: { ...example.view, stereotypes: false } };
    const { svg } = await render(input, { renderer, metadata: true });
    const rows = captions(svg, 'data-participant', 'Register');
    assert.deepEqual([...rows.keys()], ['Stock register']);
    assert.deepEqual(extractDiagramMetadata(svg).model.participants[1].stereotypes, store);
  });
}
