import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { compileText, extractDiagramMetadata, renderSvg, rendererNames } from '@inkstick/core';

const file = 'receipt.ink';
const compile = source => compileText(source, { sourceName: file });
const example = await readFile(new URL('../examples/sequence-participant-urls.ink', import.meta.url), 'utf8');
const model = result => { assert.ok(result.ok); return result.input; };
const group = (doc, id) => Array.from(doc.getElementsByTagName('g')).find(element => element.getAttribute('data-participant') === id);
const hrefs = node => [...new Set(Array.from(node.getElementsByTagName('a'), element => element.getAttribute('href')).filter(Boolean))].sort();

for (const renderer of rendererNames) {
  test(`${renderer} renders source participant, directive and independent caption URLs`, async () => {
    const svg = await renderSvg(example, { renderer, metadata: true });
    const doc = new DOMParser().parseFromString(svg, 'image/svg+xml');
    const root = 'https://example.org/manual/';
    assert.deepEqual(hrefs(group(doc, 'Desk')), [root + 'desk', root + 'help']);
    assert.deepEqual(hrefs(group(doc, 'Register')), [root + 'register']);
    assert.deepEqual(extractDiagramMetadata(svg).model.participants.map(({ link }) => link.href), [root + 'desk', root + 'register']);
  });
}

test('admits attached and spaced participant links and records their physical columns', () => {
  for (const [space, column] of [['', 17], [' ', 18]]) {
    const result = compile(`participant Desk${space}[[guide{Hint} Ignore]]`);
    assert.deepEqual(model(result).participants[0].link, { href: 'guide', tooltip: 'Hint' });
    assert.deepEqual(result.sourceMap['participants.0.link'], { file, line: 1, column });
  }
});

test('binds the link after both quoted alias orders', () => {
  for (const name of ['"Receiving desk" as Desk', 'Desk as "Receiving desk"']) {
    const result = model(compile('actor ' + name + ' [[#manual]]'));
    assert.deepEqual(result.participants, [{ id: 'Desk', kind: 'actor', label: 'Receiving desk', link: { href: '#manual' } }]);
  }
});

test('a quoted unaliased name identifies the same lifeline on a message and directive', () => {
  const result = model(compile('participant "Receiving desk" [[guide]]\n"Receiving desk" -> Ledger : draw\nurl for "Receiving desk" is [[new]]'));
  assert.equal(result.participants[0].label, 'Receiving desk');
  assert.equal(result.participants[0].id, '_participant_1');
  assert.equal(result.events[0].from, '_participant_1');
  assert.deepEqual(result.participants[0].link, { href: 'new' });
});

test('a quoted endpoint introduces the participant before its directive', () => {
  const result = model(compile('"Receiving desk" --> Ledger : draw\nurl of "Receiving desk" is [[guide]]'));
  assert.deepEqual(result.participants[0].link, { href: 'guide' });
  assert.equal(result.events[0].kind, 'reply');
  assert.equal(result.events[0].from, result.participants[0].id);
});

test('reserves explicit identifiers on linked declarations before generating a quoted name', () => {
  const result = model(compile('participant "Receiving desk" [[guide]]\nparticipant _participant_1 [[first]]\n"Receiving desk" -> _participant_1 : draw'));
  assert.deepEqual(result.participants.map(({ id }) => id), ['_participant_2', '_participant_1']);
  assert.deepEqual([result.events[0].from, result.events[0].to], ['_participant_2', '_participant_1']);
});

test('first declaration metadata and its link origin move with the existing participant', () => {
  const result = compile('participant Desk [[first]]\nparticipant Ledger\nactor "Named desk" as Desk [[second]]');
  assert.deepEqual(model(result).participants, [{ id: 'Ledger', kind: 'participant' }, { id: 'Desk', kind: 'participant', link: { href: 'first' } }]);
  assert.deepEqual(result.sourceMap['participants.1.link'], { file, line: 1, column: 18 });
  assert.equal(result.diagnostics[0].code, 'sequence-redeclaration-ignored');
  assert.equal(result.diagnostics[0].message, 'The first declaration of Desk retains its label, link, kind.');
});

test('retains the first reference metadata when a participant is already present', () => {
  const result = compile('Desk -> Ledger : draw\nactor Desk [[second]]');
  assert.deepEqual(model(result).participants.map(({ id, kind, link }) => [id, kind, link]),
    [['Ledger', 'participant', undefined], ['Desk', 'participant', undefined]]);
  assert.equal(result.diagnostics[0].message, 'The first declaration of Desk retains its link, kind.');
  assert.equal(result.diagnostics[0].location.line, 2);
});

test('an identical declaration keeps its original link location without a warning', () => {
  const result = compile('participant Desk [[guide]]\nparticipant Desk [[guide]]');
  assert.deepEqual(model(result).participants[0].link, { href: 'guide' });
  assert.deepEqual(result.sourceMap['participants.0.link'], { file, line: 1, column: 18 });
  assert.deepEqual(result.diagnostics, []);
});

test('an explicit directive replaces all link fields and their origin', () => {
  const result = compile('participant Desk [[first]]\nurl of "Desk" is [[{Ask for the guide}]]');
  assert.deepEqual(model(result).participants[0].link, { tooltip: 'Ask for the guide' });
  assert.deepEqual(result.sourceMap['participants.0.link'], { file, line: 2, column: 18 });
});

test('preserves both spellings for updates on a referenced unquoted participant', () => {
  const result = compile('Desk -> Ledger : draw\nurl of Desk is [[first]]\nurl for Desk is [[second]]');
  assert.deepEqual(model(result).participants[0].link, { href: 'second' });
  assert.deepEqual(result.sourceMap['participants.0.link'], { file, line: 3, column: 17 });
});

test('keeps url available as a participant identity', () => {
  const result = model(compile('participant url\nurl -> Desk : draw\nurl for url is [[first]]'));
  assert.equal(result.events[0].from, 'url');
  assert.deepEqual(result.participants[0].link, { href: 'first' });
});

test('requires an introduced identity rather than a later declaration or a display label', () => {
  for (const source of [
    'url of Desk is [[first]]\nparticipant Desk',
    'participant "Receiving desk" as Desk\nurl of "Receiving desk" is [[first]]',
  ]) {
    const result = compile(source);
    assert.equal(result.ok, false);
    assert.equal(result.diagnostics[0].message, 'A URL directive needs an earlier participant declaration or reference.');
    assert.equal(result.diagnostics[0].location.column, 8);
  }
});

test('distinguishes malformed participant directive targets and hyperlink values', () => {
  for (const [directive, message, column] of [
    ['url of Desk is [[]]', 'An element link needs a URL or tooltip.', 16],
    ['url of [Desk] is [[guide]]', 'Expected a participant ID or a double-quoted name.', 8],
    ['url of "" is [[guide]]', 'Participant names cannot be empty.', 8],
    ['url of Desk [[guide]]', 'Expected is before the hyperlink.', 13],
  ]) {
    const result = compile('participant Desk\n' + directive);
    assert.equal(result.ok, false);
    assert.equal(result.diagnostics[0].message, message);
    assert.deepEqual(result.diagnostics[0].location, { file, line: 2, column });
  }
});

test('reports an empty name at its opening quote', () => {
  const result = compile('participant "" [[guide]]');
  assert.equal(result.ok, false);
  assert.equal(result.diagnostics[0].message, 'Participant names cannot be empty.');
  assert.equal(result.diagnostics[0].location.column, 13);
});

test('locates empty, open and unsupported participant link payloads', () => {
  for (const [tail, message, code] of [
    ['[[]]', 'A participant link needs a URL or tooltip.', 'text-syntax'],
    ['[[open', 'Unclosed hyperlink.', 'text-syntax'],
    ['[[data:text/plain,guide]]', 'This hyperlink target is not supported.', 'text-unsupported'],
  ]) {
    const result = compile('participant Desk ' + tail);
    assert.equal(result.ok, false);
    assert.equal(result.diagnostics[0].message, message);
    assert.equal(result.diagnostics[0].code, code);
    assert.deepEqual(result.diagnostics[0].location, { file, line: 1, column: 18 });
  }
});

test('rejects duplicate links and trailing unknown options without moving the first origin', () => {
  for (const [tail, message] of [['[[other]]', 'A participant has two element links.'], ['other', 'Unexpected text "other".']]) {
    const result = compile('participant Desk [[guide]] ' + tail);
    assert.equal(result.ok, false);
    assert.equal(result.diagnostics[0].message, message);
    assert.equal(result.diagnostics[0].location.column, 28);
  }
});
