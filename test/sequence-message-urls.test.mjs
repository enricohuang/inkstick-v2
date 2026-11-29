import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { compileText, extractDiagramMetadata, renderSvg, rendererNames } from '@inkstick/core';

const example = await readFile(new URL('../examples/sequence-message-urls.ink', import.meta.url), 'utf8');
const file = 'message.ink';
const compile = source => compileText(source, { sourceName: file });
const read = line => compile('participant Desk\nparticipant Queue\n' + line);
const model = result => { assert.ok(result.ok); return result.input; };
const tags = (node, name) => Array.from(node.getElementsByTagName(name));

for (const renderer of rendererNames) {
  test(`${renderer} renders a source message URL alongside its independent caption link`, async () => {
    const svg = await renderSvg(example, { renderer, metadata: true });
    const doc = new DOMParser().parseFromString(svg, 'image/svg+xml');
    const row = tags(doc, 'g').find(group => group.getAttribute('data-message') === '0');
    const anchors = tags(row, 'a');
    const origin = anchors.filter(anchor => anchor.getAttribute('data-hyperlink-origin') === 'owner');
    const base = 'https://example.org/returns/';
    assert.ok(origin.some(anchor => tags(anchor, 'path').length));
    assert.ok(origin.every(anchor => anchor.getAttribute('href') === base + 'record'));
    const caption = anchors.find(anchor => anchor.getAttribute('href') === base + 'form');
    assert.equal(tags(caption, 'text')[0].textContent, 'Return form');
    const { model } = extractDiagramMetadata(svg);
    assert.deepEqual(model.events.map(event => event.link), [
      { href: base + 'record', tooltip: 'Open the entry' }, { href: '#fields' }, { tooltip: 'Receipt is ready' },
    ]);
  });
}

test('maps the whole-message link and human label to separate positions', () => {
  const result = read('Desk -> Queue [[dispatch]] : open');
  assert.deepEqual(model(result).events[0].link, { href: 'dispatch' });
  assert.deepEqual(result.sourceMap['events.0.link'], { file, line: 3, column: 15 });
  assert.deepEqual(result.sourceMap['events.0.label'], { file, line: 3, column: 30 });
});

test('accepts a link and caption with no separating whitespace', () => {
  const result = read('Desk -> Queue[[dispatch]]:open');
  assert.equal(model(result).events[0].label, 'open');
  assert.equal(result.sourceMap['events.0.link'].column, 14);
  assert.equal(result.sourceMap['events.0.label'].column, 27);
});

test('accepts a whole-message link without a visible label', () => {
  const result = read('Desk -> Queue [[dispatch]]');
  assert.equal(model(result).events[0].label, '');
  assert.deepEqual(result.input.events[0].link, { href: 'dispatch' });
  assert.equal(result.sourceMap['events.0.label'], undefined);
});

test('retains a tooltip-only link and its escaped line breaks', () => {
  const result = model(read('Desk -> Queue [[{Check the record\\nRead the note}]] : open'));
  assert.deepEqual(result.events[0].link, { tooltip: 'Check the record\nRead the note' });
});

test('uses a quoted target and routes trailing payload text outside the message label', () => {
  const result = model(read('Desk -> Queue [["https://example.org/{id}"{Guide} Ignore]] : open'));
  assert.deepEqual(result.events[0].link, { href: 'https://example.org/{id}', tooltip: 'Guide' });
  assert.equal(result.events[0].label, 'open');
});

test('keeps rich caption links independent from the message payload', () => {
  const whole = model(read('Desk -> Queue [[dispatch]] : [[manual Guide]]'));
  const inline = model(read('Desk -> Queue : [[manual Guide]]'));
  assert.equal(whole.textFormat, 'creole');
  assert.equal(whole.events[0].label, inline.events[0].label);
  assert.equal(whole.events[0].link.href, 'dispatch');
  assert.equal(inline.events[0].link, undefined);
});

test('preserves semantic direction when the authored arrow is reversed', () => {
  const { from, to, kind, link } = model(read('Desk <- Queue [[dispatch]] : open')).events[0];
  assert.deepEqual([from, to, kind, link], ['Queue', 'Desk', 'sync', { href: 'dispatch' }]);
});

test('preserves reply and dashed asynchronous notation with links', () => {
  for (const [arrow, kind] of [['-->', 'reply'], ['-->>', 'async']]) {
    const result = model(read(`Desk ${arrow} Queue [[dispatch]] : open`));
    assert.equal(result.events[0].kind, kind);
    assert.equal(result.events[0].notation?.line, kind === 'async' ? 'dashed' : undefined);
    assert.equal(result.events[0].link.href, 'dispatch');
  }
});

test('keeps the same endpoint for a self message with a fragment URL', () => {
  const { from, to, link } = model(read('Desk -> Desk [[#check]] : self')).events[0];
  assert.deepEqual([from, to, link], ['Desk', 'Desk', { href: '#check' }]);
});

test('retains linked short and ordinary boundary signals', () => {
  for (const [line, end, expected] of [
    ['[-> Desk [[dispatch]] : found', 'from', { kind: 'boundary', side: 'left' }],
    ['Desk ->] [[dispatch]] : sent', 'to', { kind: 'boundary', side: 'right' }],
    ['Desk ->? [[dispatch]] : short', 'to', { kind: 'boundary', side: 'right', short: true }],
    ['Desk -> [[dispatch]] : implicit', 'to', { kind: 'boundary', side: 'right' }],
  ]) {
    const result = model(compile('participant Desk\n' + line));
    assert.equal(result.participants.length, 1);
    assert.deepEqual(result.events[0][end], expected);
    assert.equal(result.events[0].link.href, 'dispatch');
  }
});

test('detects a Sequence boundary from a URL immediately after the arrow', () => {
  const result = model(compile('Desk -> [[dispatch]] : sends'));
  assert.equal(result.type, 'sequence');
  assert.deepEqual(result.events[0].to, { kind: 'boundary', side: 'right' });
  assert.equal(result.events[0].link.href, 'dispatch');
});

test('allocates a quoted message endpoint and reserves future IDs on linked messages', () => {
  const result = model(compile('participant "West desk" [[desk]]\n"West desk" -> _participant_1[[flow]] : open'));
  assert.deepEqual(result.participants.map(participant => [participant.id, participant.label]), [['_participant_2', 'West desk'], ['_participant_1', undefined]]);
  assert.deepEqual([result.events[0].from, result.events[0].to], ['_participant_2', '_participant_1']);
});

test('carries link origins through nested fragment operands', () => {
  const result = read('alt new\nDesk -> Queue [[first]] : open\nelse previous\nQueue -> Desk [[second]] : recall\nend');
  const frame = model(result).events[0];
  assert.deepEqual(frame.operands.map(operand => operand.events[0].link.href), ['first', 'second']);
  assert.deepEqual(result.sourceMap['events.0.operands.1.events.0.link'], { file, line: 6, column: 15 });
});

test('reports an empty, unclosed or unsupported payload at the URL', () => {
  for (const [suffix, code, message] of [
    ['[[]]', 'text-syntax', 'An element link needs a URL or tooltip.'],
    ['[[open', 'text-syntax', 'Unclosed hyperlink.'],
    ['[[[dispatch]]]', 'text-syntax', 'Too many opening hyperlink brackets.'],
    ['[[data:text/plain,guide]]', 'text-unsupported', 'This hyperlink target is not supported.'],
  ]) {
    const result = read('Desk -> Queue ' + suffix);
    assert.equal(result.ok, false);
    assert.equal(result.diagnostics[0].code, code);
    assert.equal(result.diagnostics[0].message, message);
    assert.deepEqual(result.diagnostics[0].location, { file, line: 3, column: 15 });
  }
});

test('refuses a repeated URL or unexpected text at the second token', () => {
  for (const [suffix, message] of [
    ['[[second]] : open', 'A message has two element links.'],
    ['unexpected : open', 'Expected : followed by a message label, or the end of the line.'],
  ]) {
    const result = read('Desk -> Queue [[dispatch]] ' + suffix);
    assert.equal(result.ok, false);
    assert.equal(result.diagnostics[0].message, message);
    assert.deepEqual(result.diagnostics[0].location, { file, line: 3, column: 28 });
  }
});

test('retains a participant URL update and a distinct linked message', () => {
  const result = model(compile('participant Desk [[first]]\nDesk -> Queue [[transfer]] : open\nurl of Desk is [[second]]'));
  assert.deepEqual(result.participants[0].link, { href: 'second' });
  assert.deepEqual(result.events[0].link, { href: 'transfer' });
});
