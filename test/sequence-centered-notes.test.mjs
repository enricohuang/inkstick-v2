import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import {
  diagram, extractDiagramMetadata, render, renderImageMap, renderPage, renderPdf, renderSvg, renderText, rendererNames,
  SequenceNoteOptionsSchema, validateModel,
} from '@inkstick/core';

const example = JSON.parse(await readFile(new URL('../examples/sequence-centered-notes.json', import.meta.url), 'utf8'));
const base = 'https://example.org/dispatch/';
const first = base + 'procedures';
const inline = base + 'schedule';
const later = base + 'acceptance';
const all = (node, tag) => Array.from(node.getElementsByTagName(tag));
const document = svg => new DOMParser().parseFromString(svg, 'image/svg+xml');
const groups = doc => all(doc, 'g').filter(group => group.getAttribute('data-event') === 'note');
const hrefs = svg => [...new Set(all(document(svg), 'a').map(anchor => anchor.getAttribute('href')).filter(Boolean))].sort();
const noted = (over, label, options = {}) => diagram('sequence').participant('A').participant('B').participant('C')
  .note(over, label, options);
const notes = result => result.layout.rows.filter(row => row.event.type === 'note');

for (const renderer of rendererNames) {
  test(`${renderer} wraps one participant's note inside its measured header width`, async () => {
    const model = noted('A', 'Read the shipping record', { link: { href: 'guide' } });
    const rendered = await renderImageMap(model, { renderer });
    const [row] = notes(rendered);
    assert.equal(row.bounds.x, 64);
    assert.equal(row.bounds.width, 130);
    assert.equal(row.bounds.height, row.lines.length * 26 + 24);
    assert.equal(row.y, 150);
    assert.ok(row.lines.length > 1);
    assert.deepEqual(rendered.areas[0].coords, [64, 150, 194, 150 + row.bounds.height]);
    assert.equal(rendered.areas[0].href, 'guide');
  });

  test(`${renderer} measures across and reversed participant spans without changing IDs`, async () => {
    const model = noted(['C', 'B', 'A'], 'Review', { position: 'across' }).note(['B', 'A'], 'Confirm');
    const [wide, pair] = notes(await render(model, { renderer }));
    assert.deepEqual(model.build().events[0].over, ['C', 'B', 'A']);
    assert.deepEqual(wide.event.over, ['A', 'B', 'C']);
    assert.deepEqual(wide.bounds, { x: 64, width: 518, height: 50 });
    assert.deepEqual(pair.event.over, ['B', 'A']);
    assert.deepEqual(pair.bounds, { x: 64, width: 324, height: 50 });
    assert.equal(pair.y - wide.y, 100);
  });

  test(`${renderer} paints each note outline around the same caption box`, async () => {
    const palette = renderer === 'inkstick' ? '#fffae5' : '#ffec99';
    const outlines = [];
    for (const shape of ['folded', 'rectangle', 'hexagon']) {
      const model = noted(['A', 'B'], 'Review', { shape, link: { href: 'guide' } });
      const drawn = await render(model, { renderer });
      const [group] = groups(document(drawn.svg));
      const underlay = all(group, 'path').find(path => path.getAttribute('fill') === palette);
      assert.ok(underlay, shape);
      assert.deepEqual(notes(drawn)[0].bounds, { x: 64, width: 324, height: 50 });
      assert.equal(all(group, 'text')[0].textContent, 'Review');
      outlines.push(underlay.getAttribute('d'));
    }
    assert.equal(new Set(outlines).size, 3);
  });

  test(`${renderer} projects note directions and destinations onto their selected pages`, async () => {
    const firstPage = await renderPage(example, 1, { renderer });
    const secondPage = await renderPage(example, 2, { renderer });
    assert.deepEqual(hrefs(firstPage.svg), [first, inline].sort());
    assert.deepEqual(hrefs(secondPage.svg), [later]);
    assert.equal(groups(document(firstPage.svg)).length, 2);
    assert.equal(groups(document(secondPage.svg)).length, 1);
    assert.deepEqual(notes(secondPage)[0].event.over, ['Carrier']);
  });

  test(`${renderer} keeps caption anchors distinct from the whole note and saves the canonical events`, async () => {
    const svg = await renderSvg(example, { renderer, metadata: true });
    const anchors = all(document(svg), 'a');
    const label = anchors.find(anchor => anchor.getAttribute('href') === inline);
    const owner = anchors.find(anchor => anchor.getAttribute('href') === first);
    assert.equal(label.hasAttribute('data-hyperlink-origin'), false);
    assert.equal(owner.getAttribute('data-hyperlink-origin'), 'owner');
    assert.equal(all(label, 'text')[0].textContent, 'delivery schedule');
    assert.deepEqual(extractDiagramMetadata(svg).model.events.filter(event => event.type === 'note'),
      example.events.filter(event => event.type === 'note'));
  });

  test(`${renderer} passes passive hints and independent destinations into map and PDF outputs`, async () => {
    const { areas } = await renderImageMap(example, { renderer });
    const passive = areas.find(area => area.title === 'File a copy with the dispatch register');
    assert.equal(passive.href, undefined);
    assert.equal(areas[0].href, inline);
    const pdf = (await renderPdf(example, { renderer })).toString('latin1');
    for (const href of [first, later, inline]) assert.ok(pdf.includes(href), href);
    assert.ok(!pdf.includes(passive.title));
  });

  test(`${renderer} keeps centered notes separate from numbered messages inside an operand`, async () => {
    const input = {
      type: 'sequence', numbering: true, participants: [{ id: 'A' }, { id: 'B' }],
      events: [
        { type: 'message', from: 'A', to: 'B', label: 'Start' },
        { type: 'fragment', operator: 'opt', operands: [{ guard: 'Ready', events: [
          { type: 'note', over: ['A', 'B'], label: 'Review' },
          { type: 'message', from: 'B', to: 'A', label: 'Finish' },
        ] }] },
      ],
    };
    const result = await render(input, { renderer });
    const [start, note, finish] = result.layout.rows;
    assert.deepEqual([start.number, finish.number], [1, 2]);
    assert.ok(start.y < note.y && note.y + note.bounds.height < finish.y);
    assert.equal(groups(document(result.svg)).length, 1);
  });
}

test('Sequence builder note options share the canonical schema', () => {
  const options = { shape: 'rectangle', link: { tooltip: 'Review the receipt' } };
  assert.deepEqual(SequenceNoteOptionsSchema.parse(options), options);
  assert.deepEqual(noted('A', 'Review', options).build().events, [
    { type: 'note', over: ['A'], label: 'Review', ...options },
  ]);
});

test('requires explicit participant coverage for an across note', () => {
  const result = validateModel({
    type: 'sequence', participants: [{ id: 'A' }, { id: 'B' }],
    events: [{ type: 'note', position: 'across', over: ['A'], label: 'Review' }],
  });
  assert.equal(result.ok, false);
  assert.equal(result.diagnostics[0].path, 'events.0.over');
  assert.equal(result.diagnostics[0].message, 'An across note must cover every participant.');
});

test('validates note participant identities and passive targets', () => {
  const fixture = (over, link) => ({
    type: 'sequence', participants: [{ id: 'A' }, { id: 'B' }], events: [{ type: 'note', over, label: '', link }],
  });
  assert.equal(validateModel(fixture(['Missing'])).diagnostics[0].code, 'unknown-participant');
  assert.equal(validateModel(fixture(['A', 'A'])).diagnostics[0].code, 'sequence-annotation-participants');
  assert.equal(validateModel(fixture(['A'], { href: 'javascript:alert(0)' })).ok, false);
});

test('renders a visible centered note in the terminal projection', async () => {
  const result = await renderText(noted(['A', 'B', 'C'], 'Signed record', { position: 'across', shape: 'rectangle' }));
  assert.match(result.text, /Signed record/);
});
