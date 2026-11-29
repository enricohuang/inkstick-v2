import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, parseSequenceText, render, rendererNames, validate } from '@inkstick/core';

const example = await readFile(new URL('../examples/sequence-message-style-classes-source.ink', import.meta.url), 'utf8');
const people = 'participant Desk\nparticipant Records\n';

test('message classes keep source order, UTF-16 offsets and one space of padding', () => {
  const row = '  Desk -> Records<< 🧾收据 >> <<  audit  >> : File receipt';
  const compiled = compileText(people + row, { sourceName: 'filing.ink' });
  assert.ok(compiled.ok);
  assert.deepEqual(compiled.input.events[0].styleClasses, ['🧾收据', ' audit ']);
  assert.deepEqual(compiled.sourceMap['events.0.styleClasses.0'],
    { file: 'filing.ink', line: 3, column: row.indexOf('🧾') + 1 });
  assert.deepEqual(compiled.sourceMap['events.0.styleClasses.1'],
    { file: 'filing.ink', line: 3, column: row.indexOf('audit') });
  assert.deepEqual(compiled.input.participants.map(participant => participant.stereotypes), [undefined, undefined]);
});

test('class origins survive nested operands and selected-page source', () => {
  const compiled = compileText(people +
    'alt Archive\n  Desk -> Records <<filing>>: File\nelse Manual\n  Records -> Desk <<audit>>: Return\nend\n' +
    'newpage Archive\n{checked} Desk -> Records <<receipt>>: Confirm');
  assert.ok(compiled.ok);
  assert.deepEqual(compiled.input.events[0].operands[0].events[0].styleClasses, ['filing']);
  assert.equal(compiled.sourceMap['events.0.operands.0.events.0.styleClasses.0'].line, 4);
  assert.deepEqual(compiled.input.events[2].styleClasses, ['receipt']);
  assert.equal(compiled.input.events[2].anchor, 'checked');
});

for (const [row, message] of [
  ['Desk -> Records <<>>: File', /standalone empty relationship/],
  ['Desk -> Records <<filing: File', /Unclosed relationship stereotype group/],
  ['Desk -> Records <<filing>> ++: File', /Unexpected option after message style groups/],
  ['Desk -> Records [[https://example.org]] <<filing>>: File', /Place a sequence hyperlink after/],
  ['[-> Records <<filing>>: File', /require two participant endpoints/],
]) {
  test(`rejects ${row} with a located hint`, () => {
    const checked = validate(people + row, { sourceName: 'filing.ink' });
    assert.equal(checked.ok, false);
    const issue = checked.diagnostics.find(item => item.code === 'text-syntax');
    assert.match(issue.message, message);
    assert.equal(issue.location.line, 3);
    assert.equal(issue.location.file, 'filing.ink');
    assert.ok(issue.hint);
  });
}

test('a class group in the caption stays literal', () => {
  const input = parseSequenceText(people + 'Desk -> Records: Explain <<filing>>');
  assert.equal(input.events[0].styleClasses, undefined);
  assert.equal(input.events[0].label, 'Explain <<filing>>');
});

for (const renderer of rendererNames) {
  test(`${renderer} renders the compact class example through canonical JSON`, async () => {
    const model = parseSequenceText(example);
    assert.deepEqual(model.events.filter(event => event.type === 'message').map(event => event.styleClasses),
      [['filing', 'receipt'], undefined, ['receipt']]);
    assert.equal(model.events[0].link.href, 'https://example.org/records');
    const options = { renderer, metadata: false };
    assert.equal((await render(example, options)).svg, (await render(model, options)).svg);
  });
}
