import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import {
  diagram, exportXmi, extractDiagramMetadata, inkstickXmiNamespace, render, renderImageMap, renderPage,
  rendererNames, SequenceNoteOptionsSchema, svgToImageMap, validateModel,
} from '@inkstick/core';

const example = JSON.parse(await readFile(new URL('../examples/sequence-aligned-notes.json', import.meta.url), 'utf8'));
const build = () => diagram('sequence').participant('A').participant('B').participant('C');
const rows = result => result.layout.rows.filter(row => row.event.type === 'note');
const note = (over, label, options = {}) => ({ type: 'note', over: [over], label, ...options });
const aligned = { aligned: true };
const chapter = 'https://example.org/dispatch/';

for (const renderer of rendererNames) {
  test(`${renderer} places aligned notes at the same top and reserves the tallest caption`, async () => {
    const result = await render(example, { renderer });
    const placed = rows(result);
    assert.deepEqual(placed.map(note => note.y), [150, 150, 150]);
    const tallest = Math.max(...placed.map(note => note.bounds.height));
    assert.ok(placed[1].bounds.height === tallest && tallest > placed[0].bounds.height);
    assert.equal(result.layout.rows.at(-1).y, 150 + tallest + 50);
  });

  test(`${renderer} preserves the taller predecessor's row reservation`, async () => {
    const input = build().note('A', 'Read\nRecord\nSign').note('B', 'Check', aligned).message('A', 'B', 'Done');
    const result = await render(input, { renderer });
    assert.deepEqual(rows(result).map(row => [row.y, row.bounds.height]), [[150, 102], [150, 50]]);
    assert.equal(result.layout.rows.at(-1).y, 302);
  });

  test(`${renderer} keeps the authored paint order for overlapping aligned note links`, async () => {
    const input = build().note('A', 'Read', { link: { href: 'first' } })
      .note('A', 'File', { ...aligned, link: { href: 'second' } });
    const result = await renderImageMap(input, { renderer });
    assert.deepEqual(result.areas.map(area => area.href), ['second', 'first']);
    assert.deepEqual(result.areas[0].coords, result.areas[1].coords);
  });

  test(`${renderer} aligns notes placed beside separate Lifelines`, async () => {
    const input = build().note('A', 'Read', { position: 'left' })
      .note('B', 'Read\nRecord\nSign', { ...aligned, position: 'right' });
    const result = await render(input, { renderer });
    const [left, right] = rows(result);
    assert.equal(result.width, 733);
    assert.deepEqual([left.y, right.y], [150, 150]);
    assert.ok(left.bounds.x + left.bounds.width < right.bounds.x);
  });

  test(`${renderer} projects an aligned note pair together onto its logical page`, async () => {
    const input = build().message('A', 'B', 'Open').pageBreak('Review')
      .note('A', 'Read', { link: { href: 'first' } }).note('B', 'Confirm', { ...aligned, link: { href: 'later' } });
    const first = await renderPage(input, 1, { renderer });
    const later = await renderPage(input, 2, { renderer, metadata: true });
    assert.deepEqual(rows(first), []);
    assert.equal(rows(later)[0].y, rows(later)[1].y);
    assert.deepEqual(svgToImageMap(later.svg).areas.map(area => area.href), ['later', 'first']);
    assert.equal(extractDiagramMetadata(later.svg).model.events.at(-1).aligned, true);
  });

  test(`${renderer} applies alignment within the current operand`, async () => {
    const input = build().fragment('opt', [{ guard: 'Filed', build: operand =>
      operand.note('B', 'Read').note('C', 'File', aligned).message('B', 'C', 'Proceed'),
    }]);
    const result = await render(input, { renderer });
    const [first, second, call] = result.layout.rows;
    assert.equal(first.y, second.y);
    assert.ok(first.y > result.layout.frames[0].y);
    assert.equal(call.y - first.y, 100);
  });

  test(`${renderer} retains separate rows when alignment is false`, async () => {
    const input = build().note('A', 'Read', { link: { href: chapter + 'read' } })
      .note('B', 'File', { aligned: false, link: { href: chapter + 'file' } });
    const result = await renderImageMap(input, { renderer });
    assert.deepEqual(rows(result).map(row => row.y), [150, 250]);
    assert.deepEqual(result.areas.map(area => area.href), [chapter + 'file', chapter + 'read']);
  });
}

function check(events) {
  return validateModel({ type: 'sequence', participants: [{ id: 'A' }, { id: 'B' }], events });
}

test('rejects an aligned note at the start of the event list', () => {
  const [error] = check([note('A', 'Read', aligned)]).diagnostics;
  assert.equal(error.code, 'sequence-note-alignment');
  assert.equal(error.path, 'events.0');
  assert.equal(error.message, 'An aligned note must immediately follow another note.');
});

test('requires immediate note adjacency and stops alignment across a page break', () => {
  for (const separator of [
    { type: 'message', from: 'A', to: 'B', label: 'Start' },
    { type: 'space', height: 5 },
    { type: 'page-break' },
  ]) {
    const [error] = check([note('A', 'Read'), separator, note('B', 'Confirm', aligned)]).diagnostics;
    assert.equal(error.code, 'sequence-note-alignment');
    assert.equal(error.path, 'events.2');
  }
});

test('rejects alignment across the boundary of an operand', () => {
  const result = check([note('A', 'Read'), { type: 'fragment', operator: 'opt', operands: [{ events: [note('B', 'File', aligned)] }] }]);
  assert.equal(result.ok, false);
  assert.equal(result.diagnostics[0].path, 'events.1.operands.0.events.0');
});

test('stores the authored alignment in optional XMI view metadata', () => {
  const options = SequenceNoteOptionsSchema.parse(aligned);
  const input = build().note('A', 'Read').note('B', 'File', options);
  const output = exportXmi(input, { metadata: true });
  const document = new DOMParser().parseFromString(output.xml, 'application/xml');
  const item = document.getElementsByTagNameNS(inkstickXmiNamespace, 'metadata')[0];
  assert.equal(JSON.parse(item.getAttribute('model')).events[1].aligned, true);
});
