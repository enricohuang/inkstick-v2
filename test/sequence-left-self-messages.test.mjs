import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { compileText, extractDiagramMetadata, render, rendererNames } from '@inkstick/core';

const file = 'self-loops.ink';
const compile = source => compileText(source, { sourceName: file });
const origin = (line, column = 1) => ({ file, line, column });
const fixture = await readFile(new URL('../examples/sequence-left-self-messages.ink', import.meta.url), 'utf8');

function document(result) {
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  assert.equal(result.input.type, 'sequence');
  return result.input;
}

for (const [arrow, kind] of [['<-', 'sync'], ['<--', 'reply'], ['<<-', 'async'], ['<<--', 'async']]) {
  test(`a compact ${arrow} self message chooses the left side and retains its kind`, () => {
    const source = `Desk ${arrow} Desk: Review`;
    const result = compile(source);
    assert.deepEqual(document(result).events[0], {
      type: 'message', from: 'Desk', to: 'Desk', label: 'Review', kind, selfLoopSide: 'left',
      ...(arrow === '<<--' && { notation: { line: 'dashed' } }),
    });
    assert.deepEqual(result.sourceMap['events.0.selfLoopSide'], origin(1, source.indexOf(arrow) + 1));
  });
}

for (const arrow of ['->', '-->', '->>', '-->>']) {
  test(`a compact ${arrow} self message keeps the canonical default side`, () => {
    const result = compile(`Desk ${arrow} Desk: Review`);
    assert.equal(document(result).events[0].selfLoopSide, undefined);
    assert.equal(result.sourceMap['events.0.selfLoopSide'], undefined);
  });
}

test('a reverse non-self message keeps the sender and receiver as distinct Lifelines', () => {
  const result = compile('Desk <-- Archive: Review');
  const message = document(result).events[0];
  assert.deepEqual([message.from, message.to, message.kind, message.selfLoopSide], ['Archive', 'Desk', 'reply', undefined]);
  assert.deepEqual(result.sourceMap['events.0.from'], origin(1, 10));
  assert.deepEqual(result.sourceMap['events.0.to'], origin(1));
});

test('quoted and bare display identities can resolve both endpoints to one Lifeline', () => {
  const result = compile('"17" <- 17: Review');
  const input = document(result);
  assert.equal(input.participants.length, 1);
  assert.deepEqual([input.events[0].from, input.events[0].to, input.events[0].selfLoopSide],
    ['_participant_1', '_participant_1', 'left']);
  assert.deepEqual(result.sourceMap['events.0.selfLoopSide'], origin(1, 6));
});

test('an explicit qualified alias retains its display when it sends to itself', () => {
  const result = compile('database "Stock log" as stock.log\nstock.log <- "stock.log": Audit');
  const input = document(result);
  assert.deepEqual(input.participants[0], { id: '_participant_1', kind: 'database', label: 'Stock log' });
  assert.equal(input.events[0].selfLoopSide, 'left');
  assert.deepEqual(result.sourceMap['events.0.selfLoopSide'], origin(2, 11));
});

test('a whole-message URL and loop side keep distinct physical offsets', () => {
  const source = 'Desk <- Desk [[guide]]: Review';
  const result = compile(source);
  assert.deepEqual(document(result).events[0].link, { href: 'guide' });
  assert.deepEqual(result.sourceMap['events.0.selfLoopSide'], origin(1, 6));
  assert.deepEqual(result.sourceMap['events.0.link'], origin(1, source.indexOf('[[') + 1));
});

test('a lifetime prefix preserves the chosen self loop while retaining its kind', () => {
  const result = compile('create Desk <- Desk: Review');
  const input = document(result);
  assert.equal(input.events[0].kind, 'create');
  assert.equal(input.events[0].selfLoopSide, 'left');
  assert.equal(input.lifetimePolicy, 'display');
  assert.deepEqual(result.sourceMap['events.0.selfLoopSide'], origin(1, 13));
});

test('a lifetime shortcut and its arrow reserve their own origin fields', () => {
  const result = compile('Desk <- Desk **: Review');
  const input = document(result);
  assert.deepEqual([input.events[0].lifecycle, input.events[0].selfLoopSide], ['create', 'left']);
  assert.deepEqual(result.sourceMap['events.0.lifecycle'], origin(1, 14));
  assert.deepEqual(result.sourceMap['events.0.selfLoopSide'], origin(1, 6));
});

test('a nested self loop maps its arrow token into the operand', () => {
  const result = compile('alt ready\n  Desk <- Desk: Review\nend');
  const key = 'events.0.operands.0.events.0';
  assert.equal(document(result).events[0].operands[0].events[0].selfLoopSide, 'left');
  assert.deepEqual(result.sourceMap[key + '.selfLoopSide'], origin(2, 8));
});

test('preprocessing retains the left-loop arrow origin after a display-name substitution', () => {
  const result = compile('@startuml\n!$name="Desk"\n$name <- Desk: Review\n@enduml');
  assert.equal(document(result).events[0].selfLoopSide, 'left');
  assert.deepEqual(result.sourceMap['events.0.selfLoopSide'], origin(3, 7));
});

for (const renderer of rendererNames) {
  test(`${renderer} draws the left loops from compact source and preserves semantic metadata`, async () => {
    const result = await render(fixture, { renderer, metadata: true });
    const { model } = extractDiagramMetadata(result.svg);
    assert.deepEqual(model.events.map(event => [event.from, event.to, event.selfLoopSide]), [
      ['Clerk', 'Register', undefined], ['Register', 'Register', 'left'],
      ['Register', 'Register', 'left'], ['Register', 'Clerk', undefined],
    ]);
    const xml = new DOMParser().parseFromString(result.svg, 'image/svg+xml');
    const chosen = Array.from(xml.getElementsByTagName('g')).find(node => node.getAttribute('data-message') === '1');
    assert.ok(chosen);
    const values = chosen.getElementsByTagName('path')[0].getAttribute('d').match(/-?\d+(?:\.\d+)?/g).map(Number);
    const x = values.filter((_, index) => index % 2 === 0);
    assert.ok(x[0] - Math.min(...x) > 75);
  });
}
