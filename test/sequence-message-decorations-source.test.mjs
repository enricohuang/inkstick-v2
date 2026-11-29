import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, parseSequenceText, render, rendererNames } from '@inkstick/core';

const example = await readFile(new URL('../examples/sequence-message-decorations-source.ink', import.meta.url), 'utf8');
const participants = 'participant Desk\nparticipant Tray\n';

for (const [arrow, source, target, kind, filledTarget] of [
  ['o->x', 'circle', 'cross', 'sync'],
  ['x<-o', 'circle', 'cross', 'sync'],
  ['o<--o', 'circle', 'circle', 'reply'],
  ['x--', 'cross', undefined, 'reply', true],
  ['--x', undefined, 'cross', 'reply'],
  ['x--x', 'cross', 'cross', 'reply'],
  ['x--o', 'cross', 'circle', 'reply', true],
]) {
  test(`compact ${arrow} binds decorations to the directed message ends`, () => {
    const [message] = parseSequenceText(`${participants}Desk ${arrow} Tray: File the signed copy`).events;
    const reverse = arrow.includes('<');
    assert.deepEqual([message.from, message.to, message.kind], reverse ? ['Tray', 'Desk', kind] : ['Desk', 'Tray', kind]);
    assert.deepEqual(message.notation, {
      ...(filledTarget && { targetHead: { shape: 'filled' } }),
      ...(source && { sourceDecoration: source }), ...(target && { targetDecoration: target }),
    });
  });
}

test('decorations on a reversed half head retain their authored positions', () => {
  const line = '  Desk o//--x Tray: File the signed copy';
  const compiled = compileText(participants + line, { sourceName: 'receipt.ink' });
  assert.ok(compiled.ok);
  const [message] = compiled.input.events;
  assert.deepEqual(message.notation, {
    targetHead: { shape: 'open', half: 'top' }, sourceDecoration: 'cross', targetDecoration: 'circle', line: 'dashed',
  });
  const position = token => ({ line: 3, column: line.indexOf(token) + 1, file: 'receipt.ink' });
  assert.deepEqual(compiled.sourceMap['events.0.notation.sourceDecoration'], position('x'));
  assert.deepEqual(compiled.sourceMap['events.0.notation.targetDecoration'], position('o'));
  assert.deepEqual(compiled.sourceMap['events.0.notation.targetHead.half'], position('/'));
  assert.deepEqual(compiled.sourceMap['events.0.notation.line'], position('-'));
});

test('compact endpoint names retain their o and x characters beside an arrow', () => {
  const { events } = parseSequenceText(`${participants}Desko->Tray: Collection\nDesk ->oTray: Delivery\nDesk ->x: Filed`);
  assert.deepEqual(events.map(({ from, to, notation }) => [from, to, notation]), [
    ['Desko', 'Tray', undefined], ['Desk', 'oTray', undefined], ['Desk', 'x', undefined],
  ]);
});

test('a decorated short boundary stays external in the canonical message', () => {
  const [message] = parseSequenceText(`${participants}Desk ->o?: Dispatch`).events;
  assert.deepEqual(message.to, { kind: 'boundary', side: 'right', short: true });
  assert.deepEqual(message.notation, { targetDecoration: 'circle' });
});

for (const renderer of rendererNames) {
  test(`${renderer} renders compact decorations through the same canonical row model`, async () => {
    const options = { renderer, metadata: false };
    const model = parseSequenceText(example);
    const drawing = await render(example, options);
    assert.equal(drawing.svg, (await render(model, options)).svg);
    assert.deepEqual([...drawing.svg.matchAll(/data-end-decoration="(source|target):(circle|cross)"/g)].map(match => match.slice(1)),
      [['source', 'circle'], ['target', 'cross'], ['target', 'circle']]);
    assert.deepEqual(drawing.layout.rows.map(row => [row.event.from, row.event.to]), [['Desk', 'Tray'], ['Tray', 'Desk'], ['Desk', 'Tray']]);
  });
}
