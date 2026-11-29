import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { diagram, extractDiagramMetadata, ParticipantSchema, parseModel, render, rendererNames, renderPageFromResult } from '@inkstick/core';

const example = JSON.parse(await readFile(new URL('../examples/sequence-participant-symbols.json', import.meta.url), 'utf8'));
const roles = ['boundary', 'control', 'entity'];
const outlines = [['Counter', 3], ['Review', 2], ['Receipt', 3]];

const xml = svg => new DOMParser().parseFromString(svg, 'image/svg+xml');
function shape(document, attribute, id) {
  const node = Array.from(document.getElementsByTagName('g')).find(group => group.getAttribute(attribute) === id);
  assert.ok(node, `${attribute} ${id}`);
  return node;
}

const texts = group => Array.from(group.getElementsByTagName('text'), element => element.textContent);
const strokes = (group, color) => Array.from(group.getElementsByTagName('path')).filter(path => path.getAttribute('stroke') === color);
const line = (result, id) => result.layout.lifelines.find(item => item.participant.id === id);

function creation(kind, from) {
  return {
    version: 1, type: 'sequence',
    participants: [{ id: 'Intake' }, { id: 'Target', kind }, { id: 'Archive' }],
    events: [{ type: 'message', from, to: 'Target', kind: 'create', label: 'Prepare' }],
  };
}

function arrowPoint(result) {
  const group = shape(xml(result.svg), 'data-message', '0');
  const path = group.getElementsByTagName('path')[0];
  const coordinates = path.getAttribute('d').match(/-?\d+(?:\.\d+)?/g).map(Number);
  return { x: coordinates.at(-2), y: coordinates.at(-1) };
}

function near(observed, expected) {
  assert.ok(Math.abs(observed - expected) < 0.001, `${observed} != ${expected}`);
}

for (const kind of roles) {
  test(`canonical participants admit the ${kind} head`, () => {
    assert.equal(ParticipantSchema.parse({ id: 'Desk', kind }).kind, kind);
  });
}

test('the Sequence builder retains the head selection and message roles', () => {
  const built = diagram('sequence').participant('Counter', 'Intake counter', { kind: 'boundary' })
    .participant('Review', 'Stock review', { kind: 'control' }).message('Counter', 'Review', 'Review').build();
  assert.deepEqual(built.participants.map(row => row.kind), ['boundary', 'control']);
  assert.deepEqual([built.events[0].from, built.events[0].to], ['Counter', 'Review']);
});

test('omitting a head selection continues to use the participant rectangle', () => {
  const model = parseModel(creation('control', 'Intake'));
  assert.deepEqual(model.participants.map(participant => participant.kind), ['participant', 'control', 'participant']);
  assert.equal(ParticipantSchema.safeParse({ id: 'Desk', kind: 'device' }).success, false);
});

test('SVG metadata preserves the canonical participant kinds beside the received roles', async () => {
  const { svg } = await render(example, { metadata: true });
  const { model } = extractDiagramMetadata(svg);
  assert.deepEqual(model.participants.map(item => item.kind), roles);
  assert.deepEqual(model.events.filter(item => item.type === 'message').map(item => [item.from, item.to]), [
    ['Counter', 'Review'], ['Review', 'Receipt'], ['Receipt', 'Counter'],
  ]);
});

for (const renderer of rendererNames) {
  const colors = renderer === 'inkstick'
    ? ['#315d91', '#327560', '#7652a0']
    : ['#1971c2', '#2f9e44', '#6741d9'];

  test(`${renderer} paints distinct open role symbols without changing the label text`, async () => {
    const result = await render(example, { renderer });
    const document = xml(result.svg);
    for (const [index, [id, count]] of outlines.entries()) {
      const head = shape(document, 'data-participant', id);
      const paths = strokes(head, colors[index]);
      assert.equal(paths.length, count, id);
      assert.ok(paths.every(path => path.getAttribute('fill') === 'none'));
      assert.ok(texts(head).includes(line(result, id).participant.label));
    }
    assert.deepEqual(result.layout.lifelines.map(item => item.headerHeight), [96, 122, 96]);
    const reordered = { ...example, view: { unlinked: 'hide' },
      participants: [{ id: 'Unused', kind: 'boundary' }, ...example.participants.map((item, index) => ({ ...item, order: 3 - index }))] };
    const selected = await render(reordered, { renderer });
    assert.deepEqual(selected.layout.lifelines.map(item => item.participant.id), ['Receipt', 'Review', 'Counter']);
    assert.equal(strokes(shape(xml(selected.svg), 'data-participant', 'Receipt'), colors[0]).length, 3);
  });

  test(`${renderer} repeats the symbols according to the selected page's head and footbox rosters`, async () => {
    const result = await render(example, { renderer });
    for (const page of [1, 2]) {
      const view = xml(renderPageFromResult(result, page).svg);
      for (const [index, [id, count]] of outlines.entries()) {
        assert.equal(strokes(shape(view, 'data-footbox', id), colors[index]).length, count);
        if (page === 1 || id !== 'Receipt') assert.equal(strokes(shape(view, 'data-participant', id), colors[index]).length, count);
      }
      const heads = Array.from(view.getElementsByTagName('g')).filter(item => item.hasAttribute('data-participant'));
      assert.deepEqual(heads.map(item => item.getAttribute('data-participant')),
        page === 1 ? ['Counter', 'Review', 'Receipt'] : ['Counter', 'Review']);
      const caption = page === 1 ? 'Record the verified count' : 'Release the shipment receipt';
      assert.ok(texts(view).includes(caption));
    }
  });

  test(`${renderer} attaches a creation from the left to the Boundary stem`, async () => {
    for (const sender of ['Intake', {kind:'boundary', side:'left'}]) {
      const result = await render(creation('boundary', sender), { renderer });
      const target = line(result, 'Target');
      const end = arrowPoint(result);
      near(end.x, target.x - 26);
      near(end.y, target.headerY + 22);
    }
  });

  test(`${renderer} attaches a creation from the right to the Boundary circle`, async () => {
    const result = await render(creation('boundary', 'Archive'), { renderer });
    const target = line(result, 'Target');
    const end = arrowPoint(result);
    near(end.x, target.x + 17);
    near(end.y, target.headerY + 22);
  });

  test(`${renderer} attaches to the Control and Entity circles on the sender side`, async () => {
    for (const kind of ['control', 'entity']) for (const sender of ['Intake', 'Archive']) {
      const result = await render(creation(kind, sender), { renderer });
      const target = line(result, 'Target');
      const end = arrowPoint(result);
      near(end.x, target.x + (sender === 'Intake' ? -17 : 17));
      near(end.y, target.headerY + 22);
    }
  });

  test(`${renderer} displays the Entity spot inside the link and preserves the circular outline`, async () => {
    const result = await render(example, { renderer });
    const head = shape(xml(result.svg), 'data-participant', 'Receipt');
    const glyph = Array.from(head.getElementsByTagName('text')).find(element => element.textContent === 'R');
    assert.equal(glyph.parentNode.getAttribute('href'), 'https://example.org/warehouse');
    assert.equal(strokes(head, colors[2]).length, 3);
    assert.ok(Array.from(head.getElementsByTagName('path')).some(path => path.getAttribute('fill') === '#add1b2'));
  });
}
