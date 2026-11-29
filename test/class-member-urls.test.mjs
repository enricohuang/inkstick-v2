import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { compileText, extractDiagramMetadata, renderSvg, rendererNames } from '@inkstick/core';

const file = 'members.ink';
const compile = source => compileText(source, { sourceName: file });
const body = (...rows) => ['class Ledger {', ...rows, '}'].join('\n');
const model = result => { assert.ok(result.ok, JSON.stringify(result.diagnostics)); return result.input; };
const sample = await readFile(new URL('../examples/class-member-urls.ink', import.meta.url), 'utf8');
const base = 'https://example.org/warehouse/';

test('lowers terminal three-bracket URLs before reading typed field and method declarations', () => {
  const result = compile(body('  - count: Integer [[[inventory]]]', '  + load(box: Box): Receipt [[[receive{How to receive parcels}]]]'));
  const input = model(result);
  assert.equal(input.textFormat, undefined);
  assert.deepEqual(input.nodes[0].attributes, [
    { name: 'count', visibility: 'private', type: 'Integer', link: { href: 'inventory' } },
  ]);
  assert.deepEqual(input.nodes[0].operations, [
    { name: 'load', visibility: 'public', parameters: ['box: Box'], type: 'Receipt', link: { href: 'receive', tooltip: 'How to receive parcels' } },
  ]);
  assert.deepEqual(result.sourceMap['nodes.0.attributes.0.link'], { file, line: 2, column: 20 });
  assert.deepEqual(result.sourceMap['nodes.0.operations.0.link'], { file, line: 3, column: 29 });
});

test('locates a same-line member after the element URL and a padded brace prefix', () => {
  const source = 'class Ledger [[overview]] {  + read(): Receipt [[[guide]]] }';
  const result = compile(source);
  assert.deepEqual(model(result).nodes[0].operations[0].link, { href: 'guide' });
  assert.deepEqual(result.sourceMap['nodes.0.operations.0'], { file, line: 1, column: source.indexOf('+') + 1 });
  assert.deepEqual(result.sourceMap['nodes.0.operations.0.link'], { file, line: 1, column: source.indexOf('[[[') + 1 });
});

test('lowers links on externally written and attached Class member rows', () => {
  const source = 'class Ledger\nLedger :   + scan[[[https://example.org/scan{Use the reader}]]]';
  const result = compile(source);
  assert.deepEqual(model(result).nodes[0].attributes[0].link, { href: 'https://example.org/scan', tooltip: 'Use the reader' });
  assert.deepEqual(result.sourceMap['nodes.0.attributes.0.link'], { file, line: 2, column: 18 });
});

test('accepts a quoted destination and uses passive tooltip-only links', () => {
  const result = compile(body('  check [[["dispatch records"{Dispatched parcels} label]]]', '  pack [[[{Choose from the table}]]]'));
  assert.deepEqual(model(result).nodes[0].attributes.map(row => row.link), [
    { href: 'dispatch records', tooltip: 'Dispatched parcels' }, { tooltip: 'Choose from the table' },
  ]);
});

test('a member URL leaves the diagram prefix capture available for a later node URL', () => {
  const first = 'skinparam topurl https://example.net/initial/';
  const final = 'skinparam topurl ' + base;
  const result = compile([first, body('  + tally [[[numbers]]]'), final, 'class Receipt [[guide]]'].join('\n'));
  const [ledger, receipt] = model(result).nodes;
  assert.deepEqual(ledger.attributes[0].link, { href: 'numbers', baseUrl: '' });
  assert.deepEqual(receipt.link, { href: 'guide', baseUrl: base });
  assert.deepEqual(result.sourceMap['nodes.0.attributes.0.link.baseUrl'], { file, line: 3, column: 11 });
  assert.deepEqual(result.sourceMap['nodes.1.link.baseUrl'], { file, line: 5, column: 1 });
});

test('applies a blank member base only to relative destinations when topurl is present', () => {
  const source = body('  tally [[[#counts]]]', '  review [[[mailto:entry@example.org]]]', '  help [[[{Review logs}]]]');
  const without = model(compile(source));
  const withPrefix = model(compile('skinparam topurl ' + base + '\n' + source));
  assert.deepEqual(without.nodes[0].attributes[0].link, { href: '#counts' });
  assert.deepEqual(withPrefix.nodes[0].attributes.map(row => row.link), [
    { href: '#counts', baseUrl: '' }, { href: 'mailto:entry@example.org' }, { tooltip: 'Review logs' },
  ]);
});

test('uses typed links on Object slot captions while preserving unlinked literal slots', () => {
  const result = compile('object Stock {\n  counted = 12 [[[numbers]]]\n  raw = available\n  count(box: Box): Integer [[[count]]]\n}');
  const [stock] = model(result).nodes;
  assert.deepEqual(stock.attributes, [
    { name: 'counted = 12', display: 'counted = 12', link: { href: 'numbers' } },
    'raw = available',
    { name: 'count', display: 'count(box: Box): Integer', displayKind: 'method', type: 'Integer', link: { href: 'count' } },
  ]);
  assert.deepEqual(stock.operations, []);
});

test('retains display overrides and static styling on linked free-form rows', () => {
  const result = compile(body('  {field} + part() [[[part]]]', '  {method} status [[[help]]]', '  {static} - reading order [[[order]]]'));
  const [node] = model(result).nodes;
  assert.deepEqual(node.attributes, [
    { name: '+ part()', display: '+ part()', visibility: 'public', link: { href: 'part' } },
    { name: '- reading order', display: '- reading order', visibility: 'private', static: true, link: { href: 'order' } },
  ]);
  assert.deepEqual(node.operations, [{ name: 'status', display: 'status', parameters: [], link: { href: 'help' } }]);
});

test('leaves three-bracket sequences on enumeration literals in their body display', () => {
  const input = model(compile('enum Status {\n  Pending [[[pending]]]\n  Closed [[[details\n}'));
  assert.deepEqual(input.nodes[0].body, ['Pending [[[pending]]]', 'Closed [[[details']);
  assert.deepEqual(input.nodes[0].attributes, []);
  assert.equal(input.textFormat, 'creole');
});

test('binds the same member syntax on Class Interface and DataType declarations', () => {
  const result = compile('interface Contract {\n  + open() [[[contract]]]\n}\ndatatype Receipt {\n  id: Integer [[[receipts]]]\n}');
  const [contract, receipt] = model(result).nodes;
  assert.deepEqual(contract.operations[0].link, { href: 'contract' });
  assert.deepEqual(receipt.attributes[0].link, { href: 'receipts' });
});

for (const [row, token, message, code] of [
  ['  count [[[]]]', '[[[', 'An element link needs a URL or tooltip.', 'text-syntax'],
  ['  count [[[guide]]', '[[[', 'Unclosed hyperlink.', 'text-syntax'],
  ['  count [[[[guide]]]]', '[[[', 'Too many opening hyperlink brackets.', 'text-syntax'],
  ['  count [[[guide]]] tail', ' tail', 'A member link must follow the member text.', 'text-syntax'],
  ['  [[[guide]]]', '[[[', 'A member link needs field or method text.', 'text-syntax'],
  ['  count [[[data:text/plain,guide]]]', '[[[', 'This hyperlink target is not supported.', 'text-unsupported'],
]) {
  test(`reports ${row.trim()} at its physical source column`, () => {
    const result = compile(body(row));
    assert.equal(result.ok, false);
    const [diagnostic] = result.diagnostics;
    assert.equal(diagnostic.message, message);
    assert.equal(diagnostic.code, code);
    assert.ok(diagnostic.hint);
    assert.deepEqual(diagnostic.location, { file, line: 2, column: row.indexOf(token) + 1 });
  });
}

for (const renderer of rendererNames) {
  test(`${renderer} draws independently linked Class, member and inline captions from source`, async () => {
    const svg = await renderSvg(sample, { renderer, metadata: true });
    const doc = new DOMParser().parseFromString(svg, 'image/svg+xml');
    const anchors = Array.from(doc.getElementsByTagName('a'));
    assert.deepEqual([...new Set(anchors.map(anchor => anchor.getAttribute('href')).filter(Boolean))].sort(), [
      base + 'dispatch', base + 'warehouse-map', 'https://example.org/reference/receipts', 'inventory', 'routing',
    ].sort());
    const inline = anchors.find(anchor => anchor.getAttribute('href') === base + 'warehouse-map');
    assert.equal(inline.hasAttribute('data-hyperlink-origin'), false);
    assert.ok(anchors.some(anchor => !anchor.hasAttribute('href') &&
      anchor.getElementsByTagName('title')[0]?.textContent === 'Choose the seal specified on the receipt'));
    const [dispatch] = extractDiagramMetadata(svg).model.nodes;
    assert.deepEqual(dispatch.attributes[0].link, { href: 'inventory', baseUrl: '', tooltip: 'Current inventory' });
  });
}
