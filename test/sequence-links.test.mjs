import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import {
  diagram, exportXmi, extractDiagramMetadata, parseModel, render, renderImageMap,
  renderPages, renderPdf, renderSvg, rendererNames, renderText, validateModel,
} from '@inkstick/core';

const sample = JSON.parse(await readFile(new URL('../examples/linked-sequence-view.json', import.meta.url), 'utf8'));
const base = sample.linkOptions.topUrl;
const xml = svg => new DOMParser().parseFromString(svg, 'image/svg+xml');
const tags = (node, name) => Array.from(node.getElementsByTagName(name));
const group = (node, key, value) => tags(node, 'g').find(group => group.getAttribute(key) === value);
const owner = node => tags(node, 'a').filter(anchor => anchor.getAttribute('data-hyperlink-origin') === 'owner');
const label = anchor => tags(anchor, 'text').map(row => row.textContent.trim());
const hrefs = node => tags(node, 'a').map(anchor => anchor.getAttribute('href')).filter(Boolean);
const title = anchor => tags(anchor, 'title')[0]?.textContent;

for (const renderer of rendererNames) {
  test(`${renderer} links the measured actor head and footbox independently of its caption`, async () => {
    const doc = xml(await renderSvg(sample, { renderer }));
    for (const scope of ['data-participant', 'data-footbox']) {
      const desk = group(doc, scope, 'Desk');
      const anchors = owner(desk);
      assert.ok(anchors.length && anchors.every(anchor => anchor.getAttribute('href') === base + 'desk'));
      assert.ok(anchors.some(anchor => tags(anchor, 'rect').some(rect => rect.getAttribute('data-link-hit-area') === 'true')));
      assert.ok(anchors.every(anchor => title(anchor) === 'Returns desk procedure'));
      assert.deepEqual(label(tags(desk, 'a').find(anchor => anchor.getAttribute('href') === base + 'index')), ['FAQ']);
    }
  });

  test(`${renderer} links the Message route and caption with an independent inline URL`, async () => {
    const doc = xml(await renderSvg(sample, { renderer }));
    const row = group(doc, 'data-message', 'record');
    const anchors = owner(row);
    assert.ok(anchors.some(anchor => tags(anchor, 'path').length));
    assert.ok(anchors.some(anchor => label(anchor).includes('record')));
    assert.ok(anchors.every(anchor => anchor.getAttribute('href') === base + 'record' && title(anchor) === 'Record the article'));
    const inline = tags(row, 'a').find(anchor => anchor.getAttribute('href') === base + 'form');
    assert.deepEqual(label(inline), ['Return form']);
    assert.ok(tags(row, 'a').every(anchor => !tags(anchor, 'a').length));
  });

  test(`${renderer} preserves the self-message stroke and the explicit fragment snapshot`, async () => {
    const doc = xml(await renderSvg(sample, { renderer }));
    const row = group(doc, 'data-message', 'verify');
    assert.equal(row.getAttribute('data-target-marker'), 'triangle-filled');
    const anchors = owner(row);
    assert.ok(anchors.some(anchor => tags(anchor, 'path').length));
    assert.ok(anchors.every(anchor => anchor.getAttribute('href') === '#fields'));
  });

  test(`${renderer} keeps tooltip-only participants and replies passive`, async () => {
    const doc = xml(await renderSvg(sample, { renderer }));
    for (const [key, id, expected] of [
      ['data-participant', 'Journal', 'Open the journal from the operator console'],
      ['data-message', 'receipt', 'Review the return receipt'],
    ]) {
      const anchors = owner(group(doc, key, id));
      assert.ok(anchors.length);
      assert.ok(anchors.every(anchor => !anchor.hasAttribute('href') && title(anchor) === expected));
    }
  });

  test(`${renderer} carries only the selected page's routes and keeps global participant links`, async () => {
    const input = structuredClone(sample);
    input.events.splice(1, 0, { type: 'page-break', title: 'Confirmation' });
    const [first, second] = await renderPages(input, { renderer });
    const before = hrefs(xml(first.svg));
    const after = hrefs(xml(second.svg));
    assert.ok(before.includes(base + 'desk') && after.includes(base + 'desk'));
    assert.ok(before.includes(base + 'record') && !after.includes(base + 'record'));
    assert.ok(!before.includes('#fields') && after.includes('#fields'));
    assert.equal(second.page.logical.title, 'Confirmation');
  });

  test(`${renderer} preserves the linked Message and participant in PDF and image maps`, async () => {
    const [pdf, image] = await Promise.all([renderPdf(sample, { renderer }), renderImageMap(sample, { renderer })]);
    for (const destination of ['#fields', ...['desk', 'index', 'record', 'form'].map(key => base + key)]) {
      assert.ok(pdf.toString('latin1').includes(destination), destination);
      assert.ok(image.areas.some(area => area.href === destination), destination);
    }
    const desk = image.areas.find(area => area.href === base + 'desk');
    assert.equal(desk.title, 'Returns desk procedure');
    assert.ok(image.areas.some(area => !area.href && area.title === 'Review the return receipt'));
  });
}

test('provides the same participant and message hyperlink data through JSON and builders', () => {
  const link = { href: 'https://example.org/guide' };
  const builder = diagram('sequence').participant('Start', 'Start', { link }).participant('End')
    .message('Start', 'End', 'verify', { link });
  const input = {
    type: 'sequence', participants: [{ id: 'Start', label: 'Start', link }, { id: 'End', label: 'End' }],
    events: [{ type: 'message', from: 'Start', to: 'End', label: 'verify', link }],
  };
  assert.deepEqual(builder.build(), parseModel(input));
});

test('reports validation paths for malformed participant and message hyperlink values', () => {
  const input = structuredClone(sample);
  input.participants[0].link = {};
  input.events[0].link = { href: 'data:text/plain,unsupported' };
  const result = validateModel(input);
  assert.equal(result.ok, false);
  assert.deepEqual(result.diagnostics.map(row => row.path), ['participants.0.link', 'events.0.link.href']);
});

test('keeps message geometry, lifeline positions and terminal display stable', async () => {
  const plain = structuredClone(sample);
  for (const entry of [...plain.participants, ...plain.events]) delete entry.link;
  const [linked, ordinary] = await Promise.all([render(sample), render(plain)]);
  const layout = drawing => ({
    lifelines: drawing.layout.lifelines.map(({ x, start, end, headerY }) => [x, start, end, headerY]),
    rows: drawing.layout.rows.map(({ index, y, receiveY, lines }) => [index, y, receiveY, lines]),
  });
  assert.deepEqual(layout(linked), layout(ordinary));
  assert.equal((await renderText(sample)).text, (await renderText(plain)).text);
});

test('keeps canonical link snapshots in drawing metadata and opts into the named SVG context', async () => {
  const svg = await renderSvg(sample, { metadata: true });
  const doc = xml(svg);
  const { model } = extractDiagramMetadata(svg);
  assert.deepEqual(model.participants.map(participant => participant.link), sample.participants.map(participant => participant.link));
  assert.deepEqual(model.events.map(event => event.link), sample.events.map(event => event.link));
  assert.ok(tags(doc, 'a').filter(anchor => anchor.hasAttribute('href')).every(anchor => anchor.getAttribute('target') === 'returns-guide'));
});

test('keeps presentation links in the XMI result model', () => {
  const { model } = exportXmi(sample);
  assert.deepEqual(model.participants.map(participant => participant.link), sample.participants.map(participant => participant.link));
  assert.deepEqual(model.events.map(event => event.link), sample.events.map(event => event.link));
});

test('links a found Message without adding a synthetic participant', async () => {
  const input = diagram('sequence').participant('Desk')
    .message({ kind: 'found', side: 'left' }, 'Desk', 'arrives', { id: 'arrives', link: { href: '#schedule' } });
  const doc = xml(await renderSvg(input));
  const row = group(doc, 'data-message', 'arrives');
  const external = group(row, 'data-unknown-occurrence', 'found');
  assert.ok(owner(external).length && owner(external).every(anchor => anchor.getAttribute('href') === '#schedule'));
  assert.equal(input.build().participants.length, 1);
});
