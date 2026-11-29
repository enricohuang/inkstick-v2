import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, parseSequenceText, render, rendererNames, validate } from '@inkstick/core';

const example = await readFile(new URL('../examples/sequence-slant-source.ink', import.meta.url), 'utf8');
const prefix = 'participant Desk\nparticipant Tray\n';
const options = { sourceName: 'handoff.ink' };

for (const [arrow, from, to, kind, slant] of [
  ['->(36)', 'Desk', 'Tray', 'sync', 36],
  ['(22)<--', 'Tray', 'Desk', 'reply', 22],
  ['-->>(031)', 'Desk', 'Tray', 'async', 31],
  ['o->(17)', 'Desk', 'Tray', 'sync', 17],
  ['-[#008800]>(0)', 'Desk', 'Tray', 'sync', 0],
  ['<->(20)', 'Desk', 'Tray', 'sync', 20],
]) {
  test(`compact ${arrow} lowers one receiving occurrence offset`, () => {
    const body = `  Desk ${arrow} Tray: File signed copy`;
    const parsed = compileText(prefix + body, options);
    assert.equal(parsed.ok, true);
    const [message] = parsed.input.events;
    assert.deepEqual([message.from, message.to, message.kind, message.slant], [from, to, kind, slant]);
    assert.deepEqual(parsed.sourceMap['events.0.slant'], { line: 3, column: body.indexOf('(') + 2, file: 'handoff.ink' });
  });
}

for (const [statement, point, message] of [
  ['Desk (10)-> Tray', '(', /slant beside the receiving head/],
  ['Desk (10)->(20) Tray', '(20)', /accepts one slant option/],
  ['Desk ->(-10) Tray', '-10', /unsigned integer digits/],
  ['Desk ->(2147483648) Tray', '2147483648', /between 0 and 2147483647/],
  ['Desk -/(20) Tray', '(', /full undecorated head/],
  ['Desk ->(20)?', '20', /requires two participant endpoints/],
  ['Desk ->(20 Tray', '(', /Unclosed slant option/],
]) {
  test(`the slant text ${statement} reports the relevant token`, () => {
    const checked = validate(prefix + statement + ': Dispatch', options);
    assert.equal(checked.ok, false);
    assert.equal(checked.diagnostics[0].location.column, statement.indexOf(point) + 1);
    assert.match(checked.diagnostics[0].message, message);
  });
}

test('the slanted message keeps anchor and execution shortcut locations', () => {
  const body = '{sent} Desk ->(40) Tray ++: Deploy the tray\nTray --> Desk --: Complete';
  const compiled = compileText(prefix + body, options);
  assert.ok(compiled.ok);
  const [message, effect] = compiled.input.events;
  assert.deepEqual([message.anchor, message.slant, effect.type, effect.participant], ['sent', 40, 'activate', 'Tray']);
  assert.deepEqual(compiled.sourceMap['events.1.slant'], compiled.sourceMap['events.0.slant']);
  assert.equal(compiled.sourceMap['events.0.slant'].column, body.indexOf('40') + 1);
});

test('a compact return inherits the shift and source location of its activating call', () => {
  const parsed = compileText(prefix + 'Desk ->(30) Tray ++: Request\nreturn Delivered', options);
  assert.equal(parsed.ok, true);
  const reply = parsed.input.events[2];
  assert.deepEqual([reply.from, reply.to, reply.kind, reply.slant], ['Tray', 'Desk', 'reply', 30]);
  assert.deepEqual(parsed.sourceMap['events.2.slant'], parsed.sourceMap['events.0.slant']);
});

for (const renderer of rendererNames) {
  test(`${renderer} draws the receiving shifts and keeps the ordinary self loop`, async () => {
    const settings = { renderer, metadata: false };
    const checked = validate(example);
    assert.ok(checked.ok);
    assert.deepEqual(checked.diagnostics.map(item => item.code), ['sequence-self-slant']);
    const model = parseSequenceText(example);
    const drawing = await render(example, settings);
    assert.equal(drawing.svg, (await render(model, settings)).svg);
    const [send, reply, loop] = drawing.layout.rows;
    assert.equal(send.receiveY - send.y, 36);
    assert.equal(reply.receiveY - reply.y, 22);
    assert.equal(loop.receiveY, undefined);
    assert.equal(loop.event.slant, 12);
  });
}
