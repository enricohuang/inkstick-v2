import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { compileText, extractDiagramMetadata, parseRichText, render, rendererNames, validate } from '@inkstick/core';

const example = await readFile(new URL('../examples/sequence-autonumber-rich.ink', import.meta.url), 'utf8');
const caption = 'Check the receipt';
const source = format => 'autonumber 7 ' + JSON.stringify(format) + '\nDesk -> Review : ' + caption;
const rows = result => result.layout.rows.filter(row => row.event.type === 'message');
const svgText = (svg, value) => Array.from(new DOMParser().parseFromString(svg, 'image/svg+xml').getElementsByTagName('text'))
  .find(node => node.textContent.trim() === value && node.getAttribute('aria-hidden') !== 'true');

for (const [format, expected, style] of [
  ['<b>[000]', '[007]', { bold: true }],
  ['<B>[000]</B>', '[007]', { bold: true }],
  ['<i>000', '007', { italic: true }],
  ['<u>000', '007', { underline: true }],
  ['<s>000', '007', { strike: true }],
  ['<w>000', '007', { wave: true }],
  ['<sup>000', '007', { script: 'sup' }],
  ['<font:monospaced>000', '007', { font: 'mono' }],
  ['<font:diagram>000', '007', { font: 'diagram' }],
  ['<color:red>000', '007', { color: '#ff0000' }],
  ['<back:yellow>000', '007', { background: '#ffff00' }],
  ["'<size:24>'000", '007', { size: 24 }],
  ["'<color:#cc6600>'000'</color>'", '007', { color: '#cc6600' }],
  ['<font color=red>000</font>', '007', { color: '#ff0000' }],
  ['**[000]**', '[007]', { bold: true }],
]) {
  test(`the rich number ${format} closes before the message`, async () => {
    const input = source(format);
    assert.equal(compileText(input).input.textFormat, 'creole');
    const [row] = rows(await render(input, { metadata: false }));
    const [prefix, message] = parseRichText(row.lines[0]).runs;
    assert.deepEqual(prefix, { text: expected, style });
    assert.deepEqual(message, { text: ' ' + caption, style: {} });
  });
}

test('number format links paint only the counter and keep the original format in metadata', async () => {
  const format = "'[[https://example.org/receipts/'000' Receipt]]'";
  const input = source(format);
  const result = await render(input, { metadata: true });
  const dom = new DOMParser().parseFromString(result.svg, 'image/svg+xml');
  const links = Array.from(dom.getElementsByTagName('a'));
  assert.equal(links.length, 1);
  assert.equal(links[0].getAttribute('href'), 'https://example.org/receipts/007');
  assert.deepEqual(Array.from(links[0].getElementsByTagName('text'), node => node.textContent), ['Receipt']);
  assert.equal(extractDiagramMetadata(result.svg).model.events[0].format, format);
});

test('unnamed and unformatted messages can share a rich diagram without inheriting the prefix paint', async () => {
  const input = source('<i>000') + '\nautonumber 9\nDesk -> Review : Continue';
  const result = await render(input, { metadata: false });
  assert.deepEqual(rows(result).map(row => row.numberLabel), ['<i>007', '9']);
  assert.deepEqual(parseRichText(rows(result)[1].lines[0]).runs, [{ text: '9. Continue', style: {} }]);
});

test('a long sized prefix reserves more rows and still keeps the caption independent', async () => {
  const result = await render(source("'<size:24>'00000000000000000000000000000000000000000000'</size>'"), { metadata: false });
  const [row] = rows(result);
  assert.ok(row.lines.length > 1);
  assert.ok(row.y > 150);
  const marker = parseRichText(row.lines.at(-1)).runs.at(-1);
  assert.equal(marker.style.size, undefined);
  assert.ok(marker.text.includes('receipt'));
});

test('a missing captured family is reported at the physical decoded tag', () => {
  const input = String.raw`  autonumber 4 "\u003cfont:missing>000"` + '\nDesk -> Review';
  const result = validate(input, { sourceName: 'receipt.ink' });
  assert.ok(result.ok);
  assert.deepEqual(result.diagram.fontAliases, { missing: 'diagram' });
  const finding = result.diagnostics.find(row => row.code === 'font-fallback');
  assert.deepEqual(finding.location, { line: 1, column: 17, file: 'receipt.ink' });
});

test('a malformed font after a decoded newline points to its first physical character', () => {
  const line = String.raw`autonumber 4 "000\n<font bad> Prefix"`;
  const result = validate(line + '\nDesk -> Review');
  assert.equal(result.ok, false);
  assert.deepEqual(result.diagnostics.map(row => [row.code, row.path, row.location.line, row.location.column]), [
    ['text-syntax', 'events.0.format', 1, line.indexOf('<') + 1],
  ]);
});

for (const renderer of rendererNames) {
  test(`${renderer} paints each rich prefix separately from its adjoining caption`, async () => {
    const result = await render(example, { renderer, metadata: false });
    assert.deepEqual(rows(result).map(row => row.numberLabel), ['<b>[007]', '<color:teal><u>008</u>', '<font:monospaced>(009)']);
    const bold = svgText(result.svg, '[007]');
    const regular = svgText(result.svg, 'Open the intake record');
    assert.equal(bold.getAttribute('stroke'), bold.getAttribute('fill'));
    assert.ok(Number(bold.getAttribute('stroke-width')) < 6);
    assert.equal(regular.getAttribute('stroke-width'), '6');
    assert.notEqual(regular.getAttribute('stroke'), regular.getAttribute('fill'));
    assert.equal(svgText(result.svg, '008').getAttribute('fill'), '#008080');
    assert.match(svgText(result.svg, '(009)').getAttribute('font-family'), /Inkstick Mono/);
  });
}
