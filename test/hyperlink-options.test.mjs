import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import {
  diagram, extractDiagramMetadata, HyperlinkOptionsSchema, HyperlinkUnderlineSchema, SvgLinkTargetSchema,
  render, renderImageMap, renderPdf, renderSvg, rendererNames, validateModel,
} from '@inkstick/core';

const xml = value => new DOMParser().parseFromString(value, 'image/svg+xml');
const all = (node, name) => Array.from(node.getElementsByTagName(name));
const hrefs = doc => all(doc, 'a').filter(anchor => anchor.hasAttribute('href'));
const targets = doc => [...new Set(hrefs(doc).map(anchor => anchor.getAttribute('href')))].sort();
const example = JSON.parse(await readFile(new URL('../examples/hyperlink-options.json', import.meta.url), 'utf8'));
const caption = (linkOptions, label = 'File [[instructions instructions]]', background) => diagram('class', {
  textFormat: 'creole', linkOptions, ...(background && { pageStyle: { background } }),
}).class('Box', label).build();

for (const renderer of rendererNames) {
  test(`${renderer} uses the diagram target for both port owners and inline spans`, async () => {
    const svg = await renderSvg(example, { renderer, metadata: true });
    const doc = xml(svg);
    assert.deepEqual(targets(doc), ['#schedule', 'https://example.org/manual/intake', 'https://example.org/manual/receiving']);
    assert.ok(hrefs(doc).every(anchor => anchor.getAttribute('target') === 'warehouse-manual'));
    const caption = hrefs(doc).find(anchor => anchor.getAttribute('href').endsWith('/receiving'));
    assert.equal(all(caption, 'title')[0].textContent, 'Receiving procedure');
    assert.equal(all(caption, 'text')[0].getAttribute('fill'), '#235b85');
    assert.equal(all(caption, 'path')[0].getAttribute('stroke-width'), '2');
    assert.deepEqual(extractDiagramMetadata(svg).model.linkOptions, example.linkOptions);
  });

  test(`${renderer} keeps the inline palette, default target and resolved fallback title`, async () => {
    const doc = xml(await renderSvg(caption({ topUrl: 'help/' }), { renderer }));
    const [anchor] = hrefs(doc);
    const color = renderer === 'inkstick' ? '#315d91' : '#1971c2';
    assert.equal(anchor.getAttribute('target'), '_top');
    assert.equal(all(anchor, 'title')[0].textContent, 'help/instructions');
    assert.equal(all(anchor, 'text')[0].getAttribute('fill'), color);
    assert.equal(all(anchor, 'path')[0].getAttribute('stroke'), color);
    assert.equal(all(anchor, 'path')[0].getAttribute('stroke-width'), '1');
  });

  test(`${renderer} projects an underline policy without changing text geometry`, async () => {
    const model = rule => caption({ underline: rule }, '<u>[[guide Manual]]</u> <u>Inventory</u>');
    const result = await render(model(true), { renderer });
    for (const rule of [false, 0, 1.5]) {
      const adjusted = await render(model(rule), { renderer });
      const doc = xml(adjusted.svg);
      const [anchor] = hrefs(doc);
      assert.deepEqual([adjusted.width, adjusted.height], [result.width, result.height]);
      assert.deepEqual(all(anchor, 'path').map(path => path.getAttribute('stroke-width')), rule ? ['1.5'] : []);
      assert.ok(all(doc, 'text').some(text => text.textContent === 'Inventory'));
    }
  });

  test(`${renderer} applies conditional link ink to each caption's local surface`, async () => {
    const color = { kind: 'conditional-color', light: '#233649', dark: '#dfbe91' };
    const model = {
      type: 'class', textFormat: 'creole', title: '[[title Title]]', linkOptions: { color }, pageStyle: { background: 'black' },
      nodes: [
        { id: 'Stock', kind: 'class', label: '<color:green>[[stock Receipt]]</color>' },
        { id: 'Depot', kind: 'class', label: '[[depot Dispatch]]', style: { background: 'black' } },
        { id: 'Desk', kind: 'class', label: '[[desk Intake]]', style: { background: 'transparent' } },
      ],
    };
    const doc = xml(await renderSvg(model, { renderer }));
    const byDestination = new Map(hrefs(doc).map(anchor => [anchor.getAttribute('href'), anchor]));
    for (const [destination, expected] of [['stock', color.light], ['depot', color.dark], ['desk', color.dark], ['title', color.dark]]) {
      const anchor = byDestination.get(destination);
      assert.equal(all(anchor, 'text')[0].getAttribute('fill'), expected);
      assert.equal(all(anchor, 'path')[0].getAttribute('stroke'), expected);
    }
  });

  test(`${renderer} propagates the composed destination to PDF and PNG map areas`, async () => {
    const [pdf, mapped] = await Promise.all([renderPdf(example, { renderer }), renderImageMap(example, { renderer })]);
    const base = 'https://example.org/manual/';
    assert.ok(pdf.toString('latin1').includes(base + 'intake'));
    assert.ok(mapped.areas.some(area => area.href === base + 'receiving' && area.title === 'Receiving procedure'));
    assert.ok(mapped.areas.some(area => area.href === '#schedule'));
    assert.doesNotMatch(mapped.map, /target=/);
  });
}

for (const [family, model] of [
  ['sequence', { participants: [{ id: 'x', label: 'Operator [[entry guide]]' }], events: [] }],
  ['timing', { duration: 4, tracks: [{ id: 'x', label: 'Door [[entry guide]]', states: ['closed'], initial: 'closed' }] }],
]) {
  test(`${family} accepts canonical hyperlink defaults on ordinary captions`, async () => {
    const input = {
      ...model, type: family, textFormat: 'creole',
      linkOptions: { topUrl: 'https://example.org/', target: 'manual', underline: false },
    };
    const doc = xml(await renderSvg(input));
    assert.deepEqual(targets(doc), ['https://example.org/entry']);
    assert.ok(hrefs(doc).every(anchor => anchor.getAttribute('target') === 'manual' && !all(anchor, 'path').length));
  });
}

test('uses the same hyperlink schema for builders and JSON', () => {
  const linkOptions = { target: '_blank', topUrl: '', color: 'navy', underline: 20 };
  const built = caption(linkOptions);
  assert.deepEqual(built.linkOptions, HyperlinkOptionsSchema.parse(linkOptions));
  assert.ok(validateModel({ type: 'class', linkOptions, nodes: [{ id: 'Box', kind: 'class' }] }).ok);
  assert.ok(!SvgLinkTargetSchema.safeParse('').success);
  assert.ok(!HyperlinkUnderlineSchema.safeParse(21).success);
});

test('records strict root option diagnostics at the canonical fields', () => {
  const fixture = { type: 'class', nodes: [{ id: 'Box', kind: 'class' }] };
  for (const [linkOptions, path] of [
    [{ underline: -1 }, 'linkOptions.underline'],
    [{ target: 'line\nnext' }, 'linkOptions.target'],
    [{ topUrl: 'data:text/plain,guide' }, 'linkOptions.topUrl'],
    [{ unknown: true }, 'linkOptions'],
  ]) {
    const checked = validateModel({ ...fixture, linkOptions });
    assert.equal(checked.ok, false);
    assert.equal(checked.diagnostics[0].path, path);
  }
});

test('escapes browsing contexts and keeps absolute and explicit blank-base destinations', async () => {
  const model = {
    ...example, linkOptions: { target: 'old "reference" & docs', topUrl: 'https://example.org/new/' },
    nodes: example.nodes.map(node => node.id === 'Warehouse' ? { ...node, ports: [
      { id: 'intake', label: 'Mail [[mailto:archive@example.org Contact]]', link: { href: 'archive', baseUrl: 'https://example.net/' } },
      node.ports[1],
    ] } : node),
  };
  const doc = xml(await renderSvg(model));
  assert.deepEqual(targets(doc), ['#schedule', 'https://example.net/archive', 'mailto:archive@example.org']);
  assert.ok(hrefs(doc).every(anchor => anchor.getAttribute('target') === 'old "reference" & docs'));
});

test('composed URLs must remain passive while explicit tooltips stay available', async () => {
  const fixture = {
    type: 'component', textFormat: 'creole', linkOptions: { topUrl: 'data' },
    nodes: [{ id: 'Depot', kind: 'component', ports: [
      { id: 'a', label: 'Open [[:receipt guide]]', link: { href: ':receipt', tooltip: 'Delivery notes' } },
    ] }],
  };
  const doc = xml(await renderSvg(fixture));
  assert.deepEqual(hrefs(doc), []);
  assert.ok(all(doc, 'title').some(title => title.textContent === 'Delivery notes'));
  assert.ok(all(doc, 'text').some(text => text.textContent.includes('guide')));
});
