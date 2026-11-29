import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import {
  diagram, extractDiagramMetadata, render, renderImageMap, renderPage, renderPdf, rendererNames,
  SequenceReferenceOptionsSchema, svgToImageMap, validateModel,
} from '@inkstick/core';

const example = JSON.parse(await readFile(new URL('../examples/linked-sequence-references.json', import.meta.url), 'utf8'));
const first = 'https://example.org/dispatch/verification';
const caption = 'https://example.org/dispatch/snapshot';
const second = 'https://example.org/handoff/release';
const tip = "Record the carrier's acknowledgement";
const anchors = svg => Array.from(new DOMParser().parseFromString(svg, 'image/svg+xml').getElementsByTagName('a'));
const destinations = svg => [...new Set(anchors(svg).map(anchor => anchor.getAttribute('href')).filter(Boolean))].sort();
const toy = (over, label, options = {}) => diagram('sequence').participant('Desk').participant('Record')
  .reference(over, label, options).build();

for (const renderer of rendererNames) {
  test(`${renderer} binds the full reference frame and its browsing context`, async () => {
    const { svg } = await renderPage(example, 1, { renderer });
    const node = anchors(svg).find(anchor => anchor.getAttribute('href') === first &&
      anchor.getElementsByTagName('rect')[0]?.getAttribute('data-link-hit-area') === 'true');
    assert.equal(node.getAttribute('target'), 'dispatch-guide');
    assert.equal(node.getElementsByTagName('title')[0].textContent, 'Run the receiving verification');
    assert.equal(node.getAttribute('data-hyperlink-origin'), 'owner');
  });

  test(`${renderer} keeps an independent inline caption anchor inside a linked frame`, async () => {
    const { svg } = await renderPage(example, 1, { renderer });
    const inline = anchors(svg).find(anchor => anchor.getAttribute('href') === caption);
    assert.equal(inline.getElementsByTagName('text')[0].textContent, 'current stock');
    assert.equal(inline.hasAttribute('data-hyperlink-origin'), false);
    assert.equal(anchors(svg).some(anchor => anchor.getElementsByTagName('a').length > 0), false);
  });

  test(`${renderer} retains frame destinations only on the selected logical page`, async () => {
    const initial = await renderPage(example, 1, { renderer });
    const confirmation = await renderPage(example, 2, { renderer });
    assert.deepEqual(destinations(initial.svg), [caption, first].sort());
    assert.deepEqual(destinations(confirmation.svg), [second]);
    const passive = anchors(confirmation.svg).find(anchor => !anchor.hasAttribute('href') &&
      anchor.getElementsByTagName('title')[0]?.textContent === tip);
    assert.equal(passive.hasAttribute('target'), false);
  });

  test(`${renderer} projects measured full-frame map bounds`, async () => {
    const one = await renderImageMap(toy('Desk', 'Read', { link: { href: 'guide' } }), { renderer });
    assert.deepEqual(one.areas, [{ href: 'guide', title: 'guide', alt: 'ref', coords: [52, 150, 206, 232] }]);
    const wrapped = await renderImageMap(toy('Desk', 'Open an inspection', { link: { href: 'guide' } }), { renderer });
    assert.deepEqual(wrapped.layout.references[0].lines, ['Open an', 'inspection']);
    assert.deepEqual(wrapped.areas[0].coords, [52, 150, 206, 258]);
    const both = await renderImageMap(toy(['Record', 'Desk'], 'Read\nVerify\nFile', { link: { href: 'guide' } }), { renderer });
    assert.deepEqual(both.areas[0].coords, [52, 150, 400, 284]);
    const [frame] = both.layout.references;
    assert.deepEqual([frame.width, frame.height], [348, 134]);
  });

  test(`${renderer} orders the inline hit area ahead of the containing reference`, async () => {
    const { svg } = await renderPage(example, 1, { renderer });
    const { areas } = svgToImageMap(svg);
    assert.deepEqual(areas.map(area => area.href), [caption, first]);
    const [inline, own] = areas.map(area => area.coords);
    assert.ok(own[0] < inline[0] && own[1] < inline[1] && own[2] > inline[2] && own[3] > inline[3]);
  });

  test(`${renderer} preserves measured rows when enabling navigation`, async () => {
    const [plain, linked] = await Promise.all([
      render(toy('Record', 'Verify before sending'), { renderer }),
      render(toy('Record', 'Verify before sending', { link: { href: 'guide' } }), { renderer }),
    ]);
    assert.deepEqual([linked.width, linked.height], [plain.width, plain.height]);
    const [{ link, ...frame }] = linked.layout.references;
    assert.deepEqual(link, { href: 'guide' });
    assert.deepEqual(frame, plain.layout.references[0]);
  });

  test(`${renderer} includes both reference pages in local PDF URI actions`, async () => {
    const pdf = (await renderPdf(example, { renderer })).toString('latin1');
    for (const href of [first, caption, second]) assert.ok(pdf.includes(href), href);
    assert.ok(!pdf.includes(tip));
  });

  test(`${renderer} includes reference links in selected-page model metadata`, async () => {
    const { svg } = await renderPage(example, 2, { renderer, metadata: true });
    const meta = extractDiagramMetadata(svg);
    assert.deepEqual(meta.model.events.filter(event => event.type === 'reference'),
      example.events.filter(event => event.type === 'reference'));
  });
}

test('uses the same typed reference link options in the schema and builder', () => {
  const options = { link: { href: '#manual', tooltip: 'See manual', baseUrl: '' } };
  assert.deepEqual(SequenceReferenceOptionsSchema.parse(options), options);
  assert.deepEqual(toy('Desk', 'Read', options).events[0], { type: 'reference', over: ['Desk'], label: 'Read', ...options });
});

test('rejects unsupported reference destinations and still validates participant identity', () => {
  const invalid = options => validateModel({
    type: 'sequence', participants: [{ id: 'Desk' }],
    events: [{ type: 'reference', over: ['Desk'], label: 'Read', ...options }],
  });
  assert.equal(invalid({ link: { href: 'javascript:alert(0)' } }).ok, false);
  assert.equal(invalid({ over: ['Unknown'], link: { href: 'guide' } }).ok, false);
});
