import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import {
  diagram, extractDiagramMetadata, parseModel, render, renderImageMap, renderPdf, renderSvg, rendererNames, validateModel,
} from '@inkstick/core';

const example = JSON.parse(await readFile(new URL('../examples/linked-class-members.json', import.meta.url), 'utf8'));
const base = example.linkOptions.topUrl;
const owner = base + 'ledger';
const field = base + 'stock/count';
const method = base + 'scan';
const location = 'https://example.org/reference/location-codes';
const inline = base + 'warehouse-map';
const all = (node, name) => Array.from(node.getElementsByTagName(name));
const xml = value => new DOMParser().parseFromString(value, 'image/svg+xml');
const links = (doc, href) => all(doc, 'a').filter(anchor => anchor.getAttribute('href') === href);
const caption = anchor => all(anchor, 'text').map(row => row.textContent).join('');
const ancestor = (node, predicate) => {
  for (let parent = node.parentNode; parent?.nodeType === 1; parent = parent.parentNode) {
    if (predicate(parent)) return parent;
  }
};
const memberKey = anchor => ancestor(anchor, element => element.hasAttribute('data-member-key'))?.getAttribute('data-member-key');

for (const renderer of rendererNames) {
  test(`${renderer} places field and operation anchors in their member rows`, async () => {
    const doc = xml(await renderSvg(example, { renderer }));
    for (const [href, text, key] of [[field, 'shipped: Integer', 'attributes.0'], [method, 'scan(): Receipt', 'operations.0']]) {
      const [anchor] = links(doc, href);
      assert.equal(memberKey(anchor), key);
      assert.equal(caption(anchor), text);
      assert.equal(anchor.getAttribute('target'), 'operations-manual');
      assert.equal(anchor.getAttribute('data-hyperlink-origin'), 'owner');
    }
    assert.equal(all(links(doc, field)[0], 'title')[0].textContent, 'How dispatched parcels are counted');
  });

  test(`${renderer} keeps visibility glyphs with their classifier`, async () => {
    const doc = xml(await renderSvg(example, { renderer }));
    const glyphs = all(doc, '*').filter(element => element.hasAttribute('data-visibility-icon'));
    assert.deepEqual(glyphs.map(glyph => glyph.getAttribute('data-visibility-icon')).sort(), ['private', 'public']);
    assert.ok(glyphs.every(glyph => ancestor(glyph, element => element.localName === 'a')?.getAttribute('href') === owner));
    const disabled = xml(await renderSvg({ ...example, visibilityIcons: { size: 0 } }, { renderer }));
    assert.equal(caption(links(disabled, field)[0]), '− shipped: Integer');
    assert.equal(caption(links(disabled, method)[0]), '+ scan(): Receipt');
  });

  test(`${renderer} preserves an inline caption destination inside a linked member and classifier`, async () => {
    const doc = xml(await renderSvg(example, { renderer }));
    const [own] = links(doc, location);
    const [independent] = links(doc, inline);
    assert.equal(caption(own), 'Location code ');
    assert.equal(caption(independent), 'warehouse map');
    assert.equal(memberKey(own), memberKey(independent));
    assert.equal(all(own, 'a').length, 0);
    assert.equal(all(doc, 'a').filter(anchor => ancestor(anchor, element => element.localName === 'a')).length, 0);
  });

  test(`${renderer} emits a passive tooltip on an operation`, async () => {
    const doc = xml(await renderSvg(example, { renderer }));
    const tip = all(doc, 'a').find(anchor => memberKey(anchor) === 'operations.1' && !anchor.hasAttribute('href'));
    assert.equal(all(tip, 'title')[0].textContent, 'Select packaging that matches the parcel size');
    assert.equal(caption(tip), 'pack(): Parcel');
    assert.equal(tip.hasAttribute('target'), false);
  });

  test(`${renderer} keeps wrapped caption geometry when adding member links`, async () => {
    const row = { name: 'dispatch', display: 'Show the full dispatch inventory with every parcel code and assigned destination '.repeat(3).trim() };
    const make = member => diagram('class').class('Ledger', 'Ledger', { attributes: [member] }).build();
    const previous = await render(make(row), { renderer });
    const linked = await render(make({ ...row, link: { href: '#dispatch', baseUrl: '' } }), { renderer });
    const wraps = previous.layout.nodes[0].compartments[0];
    assert.ok(wraps.length >= 3);
    assert.deepEqual([linked.width, linked.height], [previous.width, previous.height]);
    assert.deepEqual(linked.layout.nodes[0].compartments[0].map(({ link, ...line }) => line), wraps);
    assert.deepEqual(links(xml(linked.svg), '#dispatch').map(caption), wraps.map(line => line.text));
  });

  test(`${renderer} puts member image-map areas ahead of the classifier area`, async () => {
    const { areas } = await renderImageMap(example, { renderer });
    assert.deepEqual(areas.map(area => area.href), [inline, undefined, method, location, field, owner]);
    assert.deepEqual(areas.at(-2).alt, 'shipped: Integer');
    const [x, y, right, bottom] = areas.at(-2).coords;
    const [ownerX, ownerY, ownerRight, ownerBottom] = areas.at(-1).coords;
    assert.ok(x > ownerX && y > ownerY && right < ownerRight && bottom < ownerBottom);
  });

  test(`${renderer} emits URI actions for member and inline links in PDF`, async () => {
    const pdf = (await renderPdf(example, { renderer })).toString('latin1');
    for (const href of [inline, method, location, field, owner]) assert.ok(pdf.includes(href), href);
    assert.ok(!pdf.includes('Select packaging that matches the parcel size'));
  });

  test(`${renderer} includes typed member links in embedded canonical metadata`, async () => {
    const svg = await renderSvg(example, { renderer, metadata: true });
    const [node] = extractDiagramMetadata(svg).model.nodes;
    assert.deepEqual(node.attributes, example.nodes[0].attributes);
    assert.deepEqual(node.operations, example.nodes[0].operations);
  });
}

test('preserves an explicit typed Object slot link through builders and validation', async () => {
  const slot = { name: 'processed = 12', display: 'processed = 12', link: { href: 'receipts' } };
  const model = diagram('object').object('Dispatch', 'Dispatch', { attributes: [slot] }).build();
  assert.deepEqual(parseModel(model).nodes[0].attributes, [slot]);
  assert.equal(caption(links(xml(await renderSvg(model)), 'receipts')[0]), 'processed = 12');
});

test('requires passive typed member links and keeps body presentation metadata strict', () => {
  const make = (attributes, bodyPresentations) => ({ type: 'class', nodes: [{ id: 'Ledger', kind: 'class', attributes, body: ['Row'], bodyPresentations }] });
  for (const link of [{}, { href: 'javascript:alert(1)' }, { href: 'guide', target: '_blank' }]) {
    assert.equal(validateModel(make([{ name: 'item', link }])).ok, false);
  }
  assert.equal(validateModel(make([], [{ link: { href: 'guide' } }])).ok, false);
  assert.equal(validateModel(make(['item [[[guide]]]'])).ok, true);
});
