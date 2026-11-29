import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, parseSequenceText, render, renderPageFromResult, rendererNames, validate } from '@inkstick/core';

const example = await readFile(new URL('../examples/sequence-dividers-source.ink', import.meta.url), 'utf8');
const send = 'Desk -> Tray: Verify receipt';
const reply = 'Tray --> Desk: File the receipt';
const source = (...lines) => lines.join('\n') + '\n';

for (const [written, label] of [
  ['====', ''],
  ['  ==     ==', ''],
  ['=== Archive stage ===', '= Archive stage ='],
  ['== "Receipt [intake]" ==', '"Receipt [intake]"'],
  ['== Desk -> Tray ==', 'Desk -> Tray'],
  ['== [[https://example.org/receipt Read receipt]] ==', '[[https://example.org/receipt Read receipt]]'],
]) {
  test(`compact divider preserves the caption in ${written.trim()}`, () => {
    const result = compileText(source(written, send));
    assert.ok(result.ok);
    assert.deepEqual(result.input.events[0], { type: 'divider', label });
  });
}

test('an expanded divider keeps the caption, row and invocation locations', () => {
  const line = String.raw`  ==  $heading\nRetain receipts ==`;
  const result = compileText(source('!procedure $stage($heading)', line, send,
    '!endprocedure', '$stage("Archive")'), { sourceName: 'stages.ink' });
  assert.ok(result.ok);
  assert.equal(result.input.events[0].label, 'Archive\nRetain receipts');
  const located = column => ({ line: 2, column, file: 'stages.ink',
    expansionTrace: [{ line: 5, column: 1, file: 'stages.ink' }] });
  const caption = result.sourceMap['events.0.label'];
  const rows = ['events.0.label.$display.0', 'events.0.label.$display.1'].map(path => result.sourceMap[path]);
  assert.deepEqual(result.sourceMap['events.0'], located(3));
  assert.deepEqual(caption, located(line.indexOf('$heading') + 1));
  assert.deepEqual(rows.map(row => [row.line, row.column, row.file, row.expansionTrace]),
    [located(line.indexOf('$heading') + 1), located(line.indexOf('Retain') + 1)]
      .map(row => [row.line, row.column, row.file, row.expansionTrace]));
});

test('an unfinished divider points to its opening delimiter and identifies the missing closer', () => {
  for (const written of ['  == Archive stage', '  ==']) {
    const result = validate(source('sequence', written, send), { sourceName: 'stages.ink' });
    const [issue] = result.diagnostics;
    assert.equal(result.ok, false);
    assert.equal(issue.code, 'text-syntax');
    assert.match(issue.hint, /Close the divider with ==/);
    assert.deepEqual(issue.location, { line: 2, column: 3, file: 'stages.ink' });
  }
});

test('a divider anchors destruction before any message or execution', () => {
  const result = parseSequenceText(source('participant Desk', 'participant Tray', '== End of custody ==', 'destroy Tray'));
  assert.deepEqual(result.events, [{ type: 'divider', label: 'End of custody' }, { type: 'destroy', participant: 'Tray' }]);
});

test('a divider is kept in its authored operand and uses literal counter spelling', () => {
  const result = parseSequenceText(source('autonumber 8', 'alt Receipt signed', send,
    '== Receipt %autonumber% ==', reply, 'else Request signature', send, 'end'));
  const [first, second] = result.events[1].operands;
  assert.deepEqual(first.events[1], { type: 'divider', label: 'Receipt %autonumber%' });
  assert.deepEqual(second.events.map(event => event.type), ['message']);
});

for (const renderer of rendererNames) {
  test(`${renderer} renders compact dividers using the same sequence and geometry as JSON`, async () => {
    const options = { renderer, metadata: false };
    const result = await render(example, options);
    assert.equal(result.svg, (await render(parseSequenceText(example), options)).svg);
    assert.deepEqual(result.layout.rows.filter(row => row.event.type === 'message').map(row => row.number), [7, 8, 9]);
    assert.deepEqual(result.layout.rows.filter(row => row.event.type === 'divider').map(row => row.lines), [
      ['Record the signature'], ['File by date', 'Retain the original'],
    ]);
    assert.equal(result.layout.executions.length, 1);
    assert.equal(result.layout.executions[0].end, result.layout.rows.at(-1).y);
  });

  test(`${renderer} assigns a compact divider to the selected logical page`, async () => {
    const result = await render(source(send, 'newpage Archive', '== File by date ==', reply), { renderer });
    const labels = page => renderPageFromResult(result, page).layout.rows
      .filter(row => row.event.type === 'divider').map(row => row.event.label);
    assert.deepEqual(labels(1), []);
    assert.deepEqual(labels(2), ['File by date']);
  });
}
