import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, parseSequenceText, render, rendererNames, validate } from '@inkstick/core';

const example = await readFile(new URL('../examples/sequence-durations-source.ink', import.meta.url), 'utf8');
const namedSend = '{request} Desk -> Tray: Request authorization';
const namedReply = '{signed} Tray --> Desk: Return the signed receipt';
const range = '{request} <-> {signed}: Authorization interval';
const source = (...lines) => lines.join('\n') + '\n';

for (const renderer of rendererNames) {
  test(`${renderer} renders compact anchors and the interval from the same canonical model`, async () => {
    const options = { renderer, metadata: false };
    const model = parseSequenceText(example);
    assert.deepEqual(model.events.map(event => event.type), ['message', 'message', 'duration']);
    assert.deepEqual(model.events.slice(0, 2).map(event => event.anchor), ['request', 'signed']);
    assert.deepEqual(model.events[2], { type: 'duration', from: 'request', to: 'signed', label: 'Authorization interval' });
    const view = await render(example, options);
    assert.equal(view.svg, (await render(model, options)).svg);
    const [duration] = view.layout.durations;
    assert.equal(duration.fromY, view.layout.rows[0].y);
    assert.equal(duration.toY, view.layout.rows[1].y);
  });
}

test('unicode names and forward intervals retain nested endpoint and caption locations', () => {
  const first = '  {始点} Desk -> Tray: Request';
  const middle = String.raw`  {123} <-> {始点}: Verify signature\nFile receipt`;
  const last = '  {123} Tray --> Desk: File receipt';
  const input = source('alt Approved', first, middle, 'else Deferred', last, 'end');
  const result = compileText(input, { sourceName: 'filing.ink' });
  assert.ok(result.ok);
  const branch = 'events.0.operands.0.events.';
  const point = (line, column) => ({ line, column, file: 'filing.ink' });
  assert.deepEqual(result.sourceMap[branch + '0.anchor'], point(2, 3));
  assert.deepEqual(result.sourceMap[branch + '0.from'], point(2, first.indexOf('Desk') + 1));
  assert.deepEqual(result.sourceMap[branch + '1.from'], point(3, 3));
  assert.deepEqual(result.sourceMap[branch + '1.to'], point(3, middle.indexOf('{始点}') + 1));
  const caption = result.sourceMap[branch + '1.label.$display.1'];
  assert.deepEqual({ line: caption.line, column: caption.column, file: caption.file },
    point(3, middle.indexOf('File receipt') + 1));
  assert.deepEqual(result.input.events[0].operands[0].events[1],
    { type: 'duration', from: '123', to: '始点', label: 'Verify signature\nFile receipt' });
});

test('macro expansion preserves duplicate and unknown anchor diagnostics on physical fields', () => {
  const input = source('!procedure $request($name)', '  {$name} Desk -> Tray: Verify', '!endprocedure',
    '$request(request)', '$request(request)', '{request}<->{signed}: Wait for signature');
  const result = validate(input, { sourceName: 'filing.ink' });
  assert.ok(result.ok);
  const [duplicate, unknown] = result.diagnostics;
  assert.equal(duplicate.code, 'sequence-duplicate-anchor');
  assert.equal(duplicate.path, 'events.1.anchor');
  assert.equal(duplicate.location.line, 2);
  assert.equal(duplicate.location.column, 3);
  assert.equal(duplicate.expansionTrace.at(-1).line, 5);
  assert.equal(unknown.path, 'events.2.to');
  assert.equal(unknown.location.line, 6);
  assert.equal(unknown.location.column, 13);
});

for (const [line, column, message] of [
  [' {request Desk -> Tray', 2, /Unclosed sequence anchor/],
  ['{two words} Desk -> Tray', 2, /letters, digits or underscores/],
  ['{request} --> {signed}', 11, /uses <->/],
  ['{request}<-> signed', 14, /second named anchor/],
  ['{request}<->{signed} extra', 22, /Expected : followed/],
  ['{request} note over Desk: Pending', 1, /must prefix a message/],
]) {
  test(`compact anchor reports the offending token in ${line}`, () => {
    const result = compileText(source(namedSend, line), { sourceName: 'filing.ink' });
    assert.equal(result.ok, false);
    assert.equal(result.diagnostics[0].code, 'text-syntax');
    assert.match(result.diagnostics[0].message, message);
    assert.ok(result.diagnostics[0].hint);
    assert.deepEqual(result.diagnostics[0].location, { line: 2, column, file: 'filing.ink' });
    assert.equal(result.sourceMap['events.0.anchor'].line, 1);
  });
}

test('a compact duration leaves the pending return and sequence counter on their current interaction', async () => {
  const view = await render(source('autonumber', namedSend, 'activate Tray', range, 'return Signed', namedReply));
  assert.deepEqual(view.layout.rows.map(row => row.number), [1, 2, 3]);
  assert.equal(view.layout.rows[1].event.from, 'Tray');
  assert.equal(view.layout.rows[1].event.to, 'Desk');
  assert.equal(view.layout.rows[1].event.kind, 'reply');
  assert.equal(view.layout.durations[0].toY, view.layout.rows[2].y);
});

test('a duration without a caption retains punctuation in the following statement', () => {
  const model = parseSequenceText(source(namedSend, namedReply,
    '{request}<->{signed}', '{signed}<->{request}: "File: {receipt} <-> returned"'));
  assert.equal(model.events[2].label, '');
  assert.equal(model.events[3].label, '"File: {receipt} <-> returned"');
});
