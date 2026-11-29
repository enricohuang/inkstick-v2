import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { compileText, extractDiagramMetadata, renderPage, rendererNames } from '@inkstick/core';

const file = 'ref-links.ink';
const compile = source => compileText(source, { sourceName: file });
const model = result => { assert.ok(result.ok, JSON.stringify(result.diagnostics)); return result.input; };
const example = await readFile(new URL('../examples/sequence-reference-urls.ink', import.meta.url), 'utf8');
const first = 'https://example.org/dispatch/receipt';
const inline = 'https://example.org/dispatch/inventory';
const second = 'https://example.org/dispatch/archive';
const anchors = svg => Array.from(new DOMParser().parseFromString(svg, 'image/svg+xml').getElementsByTagName('a'));

test('lowers a frame URL after the final participant and preserves a colon inside the caption', () => {
  const source = 'ref over Desk, Register [["help/reference record"{Read the reference}]] : Verify: signed copy';
  const result = compile(source);
  assert.deepEqual(model(result).events[0], {
    type: 'reference', over: ['Desk', 'Register'], label: 'Verify: signed copy',
    link: { href: 'help/reference record', tooltip: 'Read the reference' },
  });
  assert.deepEqual(result.sourceMap['events.0.link'], { file, line: 1, column: source.indexOf('[[') + 1 });
  assert.deepEqual(result.sourceMap['events.0.label'], { file, line: 1, column: source.indexOf('Verify') + 1 });
});

test('accepts an attached target and keeps a quoted participant identity', () => {
  const result = compile('ref over "Intake counter"[[guide]] : Verify\nparticipant _participant_1');
  const input = model(result);
  assert.deepEqual(input.events[0].over, ['_participant_2']);
  assert.equal(input.participants[0].label, 'Intake counter');
  assert.deepEqual(input.events[0].link, { href: 'guide' });
  assert.deepEqual(result.sourceMap['events.0.link'], { file, line: 1, column: 26 });
});

test('protects multiline linked reference captions from diagram and page detection', () => {
  const result = compile('ref over Desk [[guide]]\n  class Document\n  newpage File this copy\n\n  footer Keep\nend ref');
  const input = model(result);
  assert.equal(input.type, 'sequence');
  assert.deepEqual(input.events, [{
    type: 'reference', over: ['Desk'], label: 'class Document\nnewpage File this copy\n\nfooter Keep',
    link: { href: 'guide' },
  }]);
  assert.deepEqual(result.sourceMap['events.0.label.$display.3'], { file, line: 5, column: 3 });
});

test('retains the first target and reports every extra valid whole-frame clause', () => {
  const source = 'ref over Desk [[initial]] [[help]] [[receipt]] : File';
  const result = compile(source);
  assert.deepEqual(model(result).events[0].link, { href: 'initial' });
  assert.deepEqual(result.diagnostics.map(({ code, severity, location }) => [code, severity, location]), [
    ['sequence-reference-extra-link', 'warning', { file, line: 1, column: source.indexOf('[[help') + 1 }],
    ['sequence-reference-extra-link', 'warning', { file, line: 1, column: source.indexOf('[[receipt') + 1 }],
  ]);
});

test('records whole-frame link origins under the enclosing operand', () => {
  const result = compile('opt Verify delivery\n  ref over Desk [[receipt]] : Record the receipt\nend');
  const [fragment] = model(result).events;
  assert.deepEqual(fragment.operands[0].events[0].link, { href: 'receipt' });
  assert.deepEqual(result.sourceMap['events.0.operands.0.events.0.link'], { file, line: 2, column: 17 });
});

test('captures a source-wide prefix before the first reference URL', () => {
  const source = [
    'skinparam topurl first/', 'ref over Desk [[receipt]] : Verify',
    'skinparam topurl next/', 'participant Register [[index]]',
  ].join('\n');
  const result = compile(source);
  const input = model(result);
  assert.deepEqual(input.events[0].link, { href: 'receipt', baseUrl: 'first/' });
  assert.deepEqual(input.participants[1].link, { href: 'index', baseUrl: 'first/' });
  assert.equal(input.linkOptions.topUrl, 'next/');
  assert.deepEqual(result.sourceMap['events.0.link.baseUrl'], { file, line: 1, column: 1 });
});

test('keeps a caption URL within the existing inline display grammar', () => {
  const result = compile('ref over Desk : [[guide Verify]] the signed copy');
  const input = model(result);
  assert.equal(input.textFormat, 'creole');
  assert.deepEqual(input.events[0], { type: 'reference', over: ['Desk'], label: '[[guide Verify]] the signed copy' });
  assert.equal(result.sourceMap['events.0.link'], undefined);
});

test('lowers a tooltip-only reference and an escaped two-line caption', () => {
  const input = model(compile('ref over Desk [[{Inspect the labels}]] : Accept\\nConfirm'));
  assert.deepEqual(input.events[0], {
    type: 'reference', over: ['Desk'], label: 'Accept\nConfirm', link: { tooltip: 'Inspect the labels' },
  });
});

for (const [tail, position, message, code] of [
  ['[[]] : Read', '[[]]', 'An element link needs a URL or tooltip.', 'text-syntax'],
  ['[[guide] : Read', '[[guide', 'Unclosed hyperlink.', 'text-syntax'],
  ['[[[guide]]] : Read', '[[[', 'Too many opening hyperlink brackets.', 'text-syntax'],
  ['[[data:text/plain,manual]] : Read', '[[data', 'This hyperlink target is not supported.', 'text-unsupported'],
  ['[[first]] [[second : Read', '[[second', 'Unclosed hyperlink.', 'text-syntax'],
  ['[[first]] #pink : Read', '#pink', 'Reference headers do not accept inline colors.', 'text-syntax'],
  ['[[first]] details : Read', 'details', 'Unexpected text "details : Read".', 'text-syntax'],
  ['[[ "unclosed ]] : Read', '"unclosed', 'Unclosed quoted link target.', 'text-syntax'],
]) {
  test(`diagnoses malformed reference decoration at ${position}`, () => {
    const source = '  ref over Desk ' + tail;
    const result = compile(source);
    assert.equal(result.ok, false);
    const [error] = result.diagnostics;
    assert.equal(error.message, message);
    assert.equal(error.code, code);
    assert.deepEqual(error.location, { file, line: 1, column: source.indexOf(position) + 1 });
    assert.ok(error.hint);
  });
}

for (const renderer of rendererNames) {
  test(`${renderer} draws only the local references on each selected source page`, async () => {
    const [initial, later] = await Promise.all([
      renderPage(example, 1, { renderer }), renderPage(example, 2, { renderer, metadata: true }),
    ]);
    const destinations = svg => [...new Set(anchors(svg).map(anchor => anchor.getAttribute('href')).filter(Boolean))].sort();
    assert.deepEqual(destinations(initial.svg), [first, inline].sort());
    assert.deepEqual(destinations(later.svg), [second]);
    const frame = anchors(initial.svg).find(anchor => anchor.getAttribute('href') === first);
    assert.equal(frame.getAttribute('data-hyperlink-origin'), 'owner');
    assert.equal(frame.getElementsByTagName('title')[0].textContent, 'Receiving procedure');
    assert.deepEqual(extractDiagramMetadata(later.svg).model.events.at(-1).link,
      { href: 'archive', baseUrl: 'https://example.org/dispatch/' });
  });
}
