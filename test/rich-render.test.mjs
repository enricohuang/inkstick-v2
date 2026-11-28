import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { diagram, getRenderingBackend, parseRichText, render, rendererNames, renderPng, validateModel } from '@inkstick/core';
import { wrapMeasured } from '../dist/render/text.js';

const doc = svg => new DOMParser().parseFromString(svg, 'image/svg+xml');
const all = (document, tag) => Array.from(document.getElementsByTagName(tag));
const rich = document => all(document, 'text').filter(tag => tag.getAttribute('data-rich-run') === 'true');
const caption = (document, value) => rich(document).find(tag => tag.textContent === value);

test('plain text preserves markup literally and only explicit canonical mode styles it', async () => {
  const plain = diagram('class').class('Cargo', '**Parcel**');
  const literal = await render(plain);
  assert.equal(literal.layout.nodes[0].node.label, '**Parcel**');
  assert.equal(rich(doc(literal.svg)).length, 0);
  assert.ok(all(doc(literal.svg), 'text').some(tag => tag.textContent === '**Parcel**'));
  const json = { ...plain.build(), textFormat: 'creole' };
  const styled = await render(json, { metadata: true });
  assert.ok(caption(doc(styled.svg), 'Parcel')?.hasAttribute('stroke-width'));
  assert.equal(styled.layout.nodes[0].node.label, '**Parcel**');
  assert.equal(validateModel(json).diagram.textFormat, 'creole');
});

test('both bundled faces measure the same decoded spans they paint', async () => {
  const title = '**Consolidated dispatch information**';
  for (const renderer of rendererNames) {
    const text = getRenderingBackend(renderer, 'creole').text;
    const expected = text.measure(title);
    const regularWidth = getRenderingBackend(renderer).text.measure('Consolidated dispatch information');
    assert.ok(expected > regularWidth);
    const { layout, svg } = await render(diagram('class', { textFormat: 'creole' }).class('Dispatch', title), { renderer });
    assert.equal(layout.nodes[0].width, Math.max(192, ...layout.nodes[0].header.map(line => text.measure(line.text) + 40)));
    assert.equal(caption(doc(svg), 'Consolidated dispatch information')?.getAttribute('font-family'), text.family);
  }
});

test('draws foreground, background, decoration colors and scripts from the same measuring runs', async () => {
  const label = '<back:#abc123><color:navy><u:red>Reviewed</u></color></back> File<sup>2</sup> <w:green>Verify</w>';
  const rendered = await render(diagram('class', { textFormat: 'creole' }).class('Review', label));
  const dom = doc(rendered.svg);
  assert.equal(caption(dom, 'Reviewed')?.getAttribute('fill'), '#000080');
  assert.ok(all(dom, 'rect').some(node => node.getAttribute('fill') === '#abc123'));
  assert.ok(all(dom, 'path').some(node => node.getAttribute('stroke') === '#ff0000'));
  assert.ok(all(dom, 'path').some(node => node.getAttribute('stroke') === '#008000'));
  assert.equal(Number(caption(dom, '2')?.getAttribute('font-size')), 17 * .8);
});

test('links and tooltips escape XML and own only the measured run', async () => {
  const link = '[[https://example.org/?a=1&b=2{Open <guide>} **Read** guide]] [[{Use offline} Note]]';
  const { svg } = await render(diagram('class', { textFormat: 'creole' }).class('Guide', link));
  const dom = doc(svg);
  const [anchor] = all(dom, 'a');
  assert.equal(anchor.getAttribute('href'), 'https://example.org/?a=1&b=2');
  assert.equal(all(anchor, 'title')[0].textContent, 'Open <guide>');
  assert.equal(all(anchor, 'text')[0].textContent, '**Read** guide');
  const tooltip = all(dom, 'title').find(element => element.textContent === 'Use offline');
  assert.equal(tooltip.parentNode.tagName, 'g');
});

test('the mono font is selected for measured characters and embedded only when used', async () => {
  const font = await readFile(new URL('../assets/fonts/InkstickMono-Regular.ttf', import.meta.url));
  assert.equal(createHash('sha256').update(font).digest('hex'),
    '5e2b11e3beec4f7e2185abf225d1e0a239962c14aa5fb86eb2f80423a5e10409');
  const value = '""zone   7""';
  const richMetrics = getRenderingBackend('inkstick', 'creole').text;
  assert.equal(richMetrics.measure('""iii""'), richMetrics.measure('""MMM""'));
  const withMono = await render(diagram('class', { textFormat: 'creole' }).class('Zone', value));
  const withoutMono = await render(diagram('class').class('Zone', value));
  assert.ok(withMono.svg.includes(font.toString('base64')));
  assert.ok(!withoutMono.svg.includes(font.toString('base64')));
  assert.equal(caption(doc(withMono.svg), 'zone   7')?.getAttribute('font-family'), 'Inkstick Mono');
});

test('wraps marked runs at measured limits with persistent style and complete graphemes', () => {
  const text = getRenderingBackend('inkstick', 'creole').text;
  const input = '**Find platform gates**';
  const lines = wrapMeasured(input, 76, text);
  assert.ok(lines.length >= 3);
  for (const line of lines) {
    assert.ok(text.measure(line) <= 76);
    assert.ok(parseRichText(line).runs.every(run => run.style.bold === true));
  }
  assert.equal(lines.map(line => parseRichText(line).runs.map(run => run.text).join('')).join(' '), 'Find platform gates');
  assert.deepEqual(wrapMeasured('**e\u0301e\u0301**', 6, text).map(line => parseRichText(line).runs[0].text), ['e\u0301', 'e\u0301']);
});

test('uses the same marked caption path for Sequence and Timing', async () => {
  const interaction = diagram('sequence', { textFormat: 'creole' }).participant('Reader', '<i>Reader</i>').participant('Ledger')
    .message('Reader','Ledger','__Read__');
  const timing = diagram('timing', { textFormat: 'creole', duration: 4 })
    .track('unit','<b>Locker</b>',['Idle','Open'],'Idle').change('unit',2,'Open');
  for (const [input, value] of [[interaction, 'Read'], [timing, 'Locker']]) {
    const { svg } = await render(input);
    assert.ok(caption(doc(svg), value));
    const png = await renderPng(input);
    assert.equal(png.subarray(1, 4).toString('ascii'), 'PNG');
  }
});
