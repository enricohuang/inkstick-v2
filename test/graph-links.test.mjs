import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import {
  diagram, exportXmi, extractDiagramMetadata, parseModel, render, renderImageMap, renderPdf,
  renderSvg, rendererNames, renderText, validateModel,
} from '@inkstick/core';

const example = JSON.parse(await readFile(new URL('../examples/linked-class-view.json', import.meta.url), 'utf8'));
const base = example.linkOptions.topUrl;
const xml = svg => new DOMParser().parseFromString(svg, 'image/svg+xml');
const elements = (node, tag) => Array.from(node.getElementsByTagName(tag));
const group = (node, key, value) => elements(node, 'g').find(el => el.getAttribute(key) === value);
const owners = node => elements(node, 'a').filter(el => el.getAttribute('data-hyperlink-origin') === 'owner');
const text = element => elements(element, 'text').map(row => row.textContent.trim());
const targets = doc => [...new Set(elements(doc, 'a').map(element => element.getAttribute('href')).filter(Boolean))].sort();

for (const renderer of rendererNames) {
  test(`${renderer} links the measured Class hit area and keeps the caption's destination`, async () => {
    const doc = xml(await renderSvg(example, { renderer }));
    const receipt = group(doc, 'data-node', 'Receipt');
    const hit = owners(receipt).find(anchor => elements(anchor, 'rect').some(rect => rect.getAttribute('data-link-hit-area') === 'true'));
    assert.ok(hit);
    assert.equal(hit.getAttribute('href'), base + 'receipt');
    assert.equal(elements(hit, 'title')[0].textContent, 'Receipt record');
    const inline = elements(receipt, 'a').find(anchor => anchor.getAttribute('href') === base + 'help');
    assert.deepEqual(text(inline), ['Help']);
    assert.ok(elements(receipt, 'a').every(anchor => elements(anchor, 'a').length === 0));
  });

  test(`${renderer} attaches the association link to its route and independent caption groups`, async () => {
    const doc = xml(await renderSvg(example, { renderer }));
    const route = group(doc, 'data-edge', 'collection');
    const line = owners(route);
    assert.ok(line.some(anchor => elements(anchor, 'path').length));
    assert.ok(line.every(anchor => anchor.getAttribute('href') === base + 'collection'));
    assert.ok(line.every(anchor => !elements(anchor, 'rect').length));
    const ownedCaptions = owners(doc).filter(anchor => anchor.getAttribute('href') === base + 'collection').flatMap(text);
    for (const caption of ['release', 'sender', '1..*']) assert.ok(ownedCaptions.includes(caption), caption);
    assert.ok(elements(doc, 'a').some(anchor => anchor.getAttribute('href') === base + 'contract' && text(anchor).includes('Contract')));
  });

  test(`${renderer} retains separate links for a frame, child box and boundary port`, async () => {
    const input = diagram('component', { textFormat: 'creole' })
      .component('Frame', 'Depot', { link: { href: '#depot' } })
      .within('Frame', sub => sub.component('Gate', 'Gate', {
        link: { href: '#gate' }, ports: [{ id: 'receive', link: { href: '#intake' } }],
      })).build();
    const doc = xml(await renderSvg(input, { renderer }));
    assert.deepEqual(targets(doc), ['#depot', '#gate', '#intake']);
    for (const [key, id, href] of [['data-node', 'Frame', '#depot'], ['data-node', 'Gate', '#gate'], ['data-port', 'receive', '#intake']]) {
      const anchors = owners(group(doc, key, id));
      assert.ok(anchors.length && anchors.every(anchor => anchor.getAttribute('href') === href), id);
    }
    const image = await renderImageMap(input, { renderer });
    for (const href of ['#depot', '#gate', '#intake']) assert.ok(image.areas.some(area => area.href === href), href);
  });

  test(`${renderer} projects navigation through its PDF and measured image map`, async () => {
    const [pdf, mapped] = await Promise.all([renderPdf(example, { renderer }), renderImageMap(example, { renderer })]);
    for (const name of ['registry', 'receipt', 'help', 'collection', 'contract']) {
      assert.ok(pdf.toString('latin1').includes(base + name), name);
      assert.ok(mapped.areas.some(area => area.href === base + name), name);
    }
    assert.ok(mapped.areas.some(area => !area.href && area.title === 'Review the handoff before collection'));
    assert.ok(mapped.areas.every(area => area.coords[2] > area.coords[0] && area.coords[3] > area.coords[1]));
  });

  test(`${renderer} keeps measured routing and terminal output stable`, async () => {
    const plain = structuredClone(example);
    for (const item of [...plain.nodes, ...plain.edges]) delete item.link;
    const [before, after] = await Promise.all([render(plain, { renderer }), render(example, { renderer })]);
    const geometry = drawing => drawing.layout.nodes.map(({ x, y, width, height }) => [x, y, width, height]);
    assert.deepEqual(geometry(after), geometry(before));
    assert.deepEqual(after.layout.edges.map(edge => edge.points), before.layout.edges.map(edge => edge.points));
    assert.equal((await renderText(example)).text, (await renderText(plain)).text);
  });

  test(`${renderer} handles open figures, use cases and passive actor tooltips`, async () => {
    const input = diagram('use-case')
      .actor('Caller', 'Caller', { link: { tooltip: 'Front counter' } })
      .usecase('Verify', 'Verify token', { link: { href: '#verification' } })
      .connect('Caller', 'Verify', 'association', { link: { href: '#participation' } }).build();
    const doc = xml(await renderSvg(input, { renderer }));
    assert.deepEqual(targets(doc), ['#participation', '#verification']);
    const caller = owners(group(doc, 'data-node', 'Caller'));
    assert.ok(caller.some(anchor => elements(anchor, 'title')[0].textContent === 'Front counter'));
    assert.ok(caller.every(anchor => !anchor.hasAttribute('href')));
  });

  test(`${renderer} keeps the runnable example's canonical links in metadata`, async () => {
    const svg = await renderSvg(example, { renderer, metadata: true });
    const { model } = extractDiagramMetadata(svg);
    assert.deepEqual(model.nodes.map(node => node.link), example.nodes.map(node => node.link));
    assert.deepEqual(model.edges.map(edge => edge.link), example.edges.map(edge => edge.link));
  });
}

test('passes graph owner links through builder and JSON entry points', () => {
  const reference = { href: 'https://example.org/receipt', tooltip: 'Receipt' };
  const builder = diagram('class').class('Source', 'Source', { link: reference }).class('Target')
    .connect('Source', 'Target', 'dependency', { link: reference });
  const json = parseModel({
    type: 'class',
    nodes: [{ id: 'Source', kind: 'class', label: 'Source', link: reference }, { id: 'Target', kind: 'class', label: 'Target' }],
    edges: [{ from: 'Source', to: 'Target', kind: 'dependency', link: reference }],
  });
  assert.deepEqual(builder.build(), json);
});

test('reports unsafe or empty owner links at their canonical node and edge paths', () => {
  const input = structuredClone(example);
  input.nodes[0].link = { href: 'data:text/plain,guide' };
  input.edges[0].link = {};
  const result = validateModel(input);
  assert.equal(result.ok, false);
  assert.deepEqual(result.diagnostics.map(row => row.path), ['nodes.0.link.href', 'edges.0.link']);
});

test('keeps presentation links in the structured XMI result', () => {
  const { model } = exportXmi(example);
  assert.deepEqual(model.nodes.map(node => node.link), example.nodes.map(node => node.link));
  assert.deepEqual(model.edges.map(edge => edge.link), example.edges.map(edge => edge.link));
});

test('keeps the visible caption on a link whose graph route is hidden', async () => {
  const input = structuredClone(example);
  input.edges[0].style = { hidden: true };
  const doc = xml(await renderSvg(input));
  assert.equal(group(doc, 'data-edge', 'collection'), undefined);
  assert.ok(owners(doc).some(anchor => anchor.getAttribute('href') === base + 'collection' && text(anchor).includes('release')));
});
