import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, parseSequenceText, render, rendererNames, validate } from '@inkstick/core';

const example = await readFile(new URL('../examples/sequence-response-captions.ink', import.meta.url), 'utf8');
const prefix = 'participant Desk\nparticipant Tray\n';
const setting = 'skinparam responseMessageBelowArrow true';
const options = { sourceName: 'receipt.ink' };
const kinds = events => events.filter(event => event.type === 'message').map(event => [event.from, event.to, event.kind, event.labelPosition]);

test('last unqualified response caption control applies to reversed source arrows throughout the document', () => {
  const compiled = compileText(example, options);
  assert.equal(compiled.ok, true);
  assert.deepEqual(kinds(compiled.input.events), [
    ['Desk', 'Tray', 'sync', undefined], ['Tray', 'Desk', 'reply', 'below'], ['Tray', 'Desk', 'reply', undefined],
  ]);
  assert.deepEqual(compiled.sourceMap['events.1.labelPosition'], { line: 7, column: 1, file: 'receipt.ink' });
  const last = parseSequenceText(prefix + setting + '\nDesk <- Tray: Confirm\nskinparam responseMessageBelowArrow false');
  assert.equal(last.events[0].labelPosition, undefined);
});

test('a compact return inherits its reversed activating call caption placement and setting origin', () => {
  const body = 'Desk <- Tray ++: Request the signed receipt\nreturn Received\n' + setting;
  const source = compileText(prefix + body, options);
  assert.ok(source.ok);
  assert.deepEqual(kinds(source.input.events), [['Tray', 'Desk', 'sync', 'below'], ['Desk', 'Tray', 'reply', 'below']]);
  assert.deepEqual([0, 1, 2].map(i => source.sourceMap[`events.${i}.labelPosition`]),
    Array.from({ length: 3 }, () => ({ line: 5, column: 1, file: 'receipt.ink' })));
});

test('half heads retain their reversal while loops, bidirectional arrows and external ends stay above', () => {
  const source = parseSequenceText(prefix + setting + '\nDesk //-- Tray: Declined\nDesk <- Desk: Self\nDesk <-> Tray: Mutual\n[<- Tray: External');
  assert.deepEqual(source.events.map(event => event.labelPosition), ['below', undefined, undefined, undefined]);
  assert.equal(source.events[0].notation.targetHead.half, 'top');
});

test('qualified, legacy block and CSS caption controls warn without replacing the active setting', () => {
  const body = [setting, 'skinparam responseMessageBelowArrow<<Desk>> false', 'skinparam sequence {',
    '  responseMessageBelowArrow false', '}', '<style>', 'sequenceDiagram {', '  responseMessageBelowArrow false',
    '}', '</style>', 'Desk <- Tray: Confirm'].join('\n');
  const checked = validate(prefix + body, options);
  assert.equal(checked.ok, true);
  assert.equal(checked.diagram.events[0].labelPosition, 'below');
  assert.deepEqual(checked.diagnostics.map(item => [item.code, item.location.line, item.location.column]),
    [['text-style-noop', 4, 1], ['text-style-noop', 6, 3], ['text-style-noop', 10, 1]]);
});

test('the caption skin parameter warns in Class and invalid values select the Sequence false fallback', () => {
  const structural = validate('class Desk\nclass Tray\n' + setting + '\nDesk --> Tray', options);
  assert.equal(structural.ok, true);
  assert.equal(structural.diagram.type, 'class');
  assert.match(structural.diagnostics[0].message, /outside sequence messages/);
  const unknown = validate(prefix + setting + '\nDesk <- Tray: Confirm\nskinparam responseMessageBelowArrow "true"', options);
  assert.equal(unknown.ok, true);
  assert.equal(unknown.diagram.events[0].labelPosition, undefined);
  assert.match(unknown.diagnostics[0].message, /native false fallback/);
});

for (const renderer of rendererNames) {
  test(`${renderer} renders the compact response setting through canonical caption placement`, async () => {
    const settings = { renderer, metadata: false };
    const model = parseSequenceText(example);
    const drawing = await render(example, settings);
    assert.equal(drawing.svg, (await render(model, settings)).svg);
    assert.deepEqual(drawing.layout.rows.map(row => row.event.labelPosition), [undefined, 'below', undefined]);
  });
}
