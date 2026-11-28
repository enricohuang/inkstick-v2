import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { diagram, extractDiagramMetadata, HyperlinkSchema, render, renderImageMap, renderPdf, renderSvg, rendererNames, renderText, validateModel } from '@inkstick/core';

const xml = svg => new DOMParser().parseFromString(svg, 'image/svg+xml');
const all = (node, tag) => Array.from(node.getElementsByTagName(tag));
const model = (link, label = 'Inbound parcel', style, textFormat = 'creole') => diagram('component', { direction: 'right', textFormat })
  .component('Gate', 'Inbound gate', { ports: [{ id: 'intake', side: 'west', label, link, style }] })
  .component('Client', 'Carrier').connect('Client', 'Gate.intake', 'connector').build();
const port = doc => all(doc, 'g').find(group => group.getAttribute('data-port') === 'intake');
const ownerAnchors = doc => all(port(doc), 'a').filter(anchor => anchor.getAttribute('data-hyperlink-origin') === 'owner');
const url = 'https://example.org/dispatch';
const example = JSON.parse(await readFile(new URL('../examples/linked-ports.json', import.meta.url), 'utf8'));

for (const renderer of rendererNames) {
  test(`${renderer} links the measured square and caption with the default target`, async () => {
    const doc = xml(await renderSvg(model({ href: url }), { renderer }));
    const anchors = ownerAnchors(doc);
    assert.ok(anchors.some(anchor => all(anchor, 'text').length));
    assert.ok(anchors.some(anchor => all(anchor, 'rect').some(rect => rect.getAttribute('data-link-hit-area') === 'true')));
    assert.ok(anchors.every(anchor => anchor.getAttribute('href') === url && anchor.getAttribute('target') === '_top'));
    assert.ok(anchors.every(anchor => all(anchor, 'title')[0].textContent === url));
  });

  test(`${renderer} keeps an inline link independent of its owner`, async () => {
    const doc = xml(await renderSvg(model({ href: url }, 'Open [[https://example.org/checklist Checklist]] now'), { renderer }));
    const anchors = all(port(doc), 'a');
    assert.ok(anchors.every(anchor => all(anchor, 'a').length === 0));
    const child = anchors.find(anchor => anchor.getAttribute('href') === 'https://example.org/checklist');
    assert.equal(all(child, 'text')[0].textContent, 'Checklist');
    assert.equal(child.getAttribute('data-hyperlink-origin'), null);
    assert.ok(ownerAnchors(doc).some(anchor => all(anchor, 'text').some(text => text.textContent.includes('Open'))));
  });

  test(`${renderer} preserves a passive tooltip and authored XML punctuation through metadata`, async () => {
    const link = { tooltip: 'A < B & "intake"' };
    const input = model(link);
    const svg = await renderSvg(input, { renderer, metadata: true });
    const anchors = ownerAnchors(xml(svg));
    assert.ok(anchors.length);
    assert.ok(anchors.every(anchor => !anchor.hasAttribute('href') && all(anchor, 'title')[0].textContent === link.tooltip));
    assert.deepEqual(extractDiagramMetadata(svg).model.nodes[0].ports[0].link, link);
  });

  test(`${renderer} preserves a hit region when both paints and caption are clear`, async () => {
    const mapped = await renderImageMap(model({ href: url }, '', { fill: 'none', width: 0 }), { renderer });
    const [area] = mapped.areas;
    assert.equal(mapped.areas.length, 1);
    assert.equal(area.href, url);
    const [left, top, right, bottom] = area.coords;
    assert.deepEqual([right - left, bottom - top], [10, 10]);
    assert.ok(left >= 0 && right <= mapped.width && top >= 0 && bottom <= mapped.height);
  });

  test(`${renderer} projects explicit base snapshots and retains absolute URLs`, async () => {
    for (const [link, expected] of [
      [{ href: '/outbound', baseUrl: 'https://example.org/' }, 'https://example.org//outbound'],
      [{ href: '#receipts', baseUrl: '' }, '#receipts'],
      [{ href: 'mailto:check@example.org', baseUrl: 'https://example.org/' }, 'mailto:check@example.org'],
    ]) {
      const doc = xml(await renderSvg(model(link), { renderer }));
      assert.ok(ownerAnchors(doc).every(anchor => anchor.getAttribute('href') === expected));
    }
  });

  test(`${renderer} keeps navigation away from layout and terminal content`, async () => {
    const unlinked = model(undefined);
    const linked = model({ href: url });
    const [a, b] = await Promise.all([render(unlinked, { renderer }), render(linked, { renderer })]);
    assert.deepEqual(a.layout.edges, b.layout.edges);
    const position = ({ layout }) => layout.nodes.flatMap(node => node.ports.map(({ x, y, width, height, caption }) => [x, y, width, height, caption]));
    assert.deepEqual(position(a), position(b));
    assert.equal((await renderText(unlinked)).text, (await renderText(linked)).text);
    assert.deepEqual(linked.nodes[0].ports[0].link, { href: url });
  });

  test(`${renderer} reads the example destinations in its SVG, PDF and fitted image map`, async () => {
    const mapped = await renderImageMap(example, { renderer });
    assert.ok(mapped.areas.some(area => area.href === 'https://example.org/dispatch/outbound'));
    assert.ok(mapped.areas.some(area => area.href === 'https://example.org/checklist'));
    assert.ok(mapped.areas.some(area => !area.href && area.title === 'Receive a scanned parcel'));
    const pdf = await renderPdf(example, { renderer });
    assert.match(pdf.toString('latin1'), /https:\/\/example\.org\/dispatch\/outbound/);
    assert.match(pdf.toString('latin1'), /https:\/\/example\.org\/checklist/);
  });
}

test('uses a strict passive link schema and a useful canonical diagnostic path', () => {
  assert.ok(HyperlinkSchema.safeParse({ tooltip: '' }).success);
  assert.ok(HyperlinkSchema.safeParse({ href: 'latex://review' }).success);
  for (const link of [{}, { href: '' }, { href: 'javascript:alert(0)' }, { href: 'data:text/plain,test' }, { href: 'guide\n.html' }, { href: url, extra: 'bad' }]) {
    assert.equal(HyperlinkSchema.safeParse(link).success, false);
  }
  const result = validateModel({ type: 'component', nodes: [{ kind: 'component', id: 'Gate', ports: [{ id: 'intake', link: { href: 'data:text/plain,test' } }] }] });
  assert.equal(result.ok, false);
  assert.equal(result.diagnostics[0].path, 'nodes.0.ports.0.link.href');
});

test('validates the actual composed URL before it becomes a navigation target', () => {
  assert.ok(HyperlinkSchema.safeParse({ href: '/check', baseUrl: '/courier/' }).success);
  assert.equal(HyperlinkSchema.safeParse({ href: ':alert(0)', baseUrl: 'javascript' }).success, false);
});
