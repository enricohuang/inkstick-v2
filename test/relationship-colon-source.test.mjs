import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { compileText, createMemoryIncludeResolver, parseDiagram, render } from '@inkstick/core';

const base = 'class Customer\nclass Booking\n';
const source = line => base + line;
const edge = line => parseDiagram(source(line)).edges[0];

test('The alternate colon spelling assigns separately quoted captions to the semantic ends', () => {
  const connection = edge('Customer --> Booking : "requester" reserves "reservation"');
  assert.deepEqual([connection.label, connection.sourceRole, connection.targetRole], ['reserves', 'requester', 'reservation']);
  const reverse = edge('Customer <-- Booking : "requester" reserves "reservation"');
  assert.deepEqual([reverse.from, reverse.to, reverse.label, reverse.sourceRole, reverse.targetRole],
    ['Booking', 'Customer', 'reserves', 'reservation', 'requester']);
});

test('The alternate ends use the same typed cardinality and display-only rules', () => {
  const association = edge('Customer --> Booking : "1..*" reserves "0..1"');
  assert.deepEqual([association.sourceMultiplicity, association.targetMultiplicity], ['1..*', '0..1']);
  const dependency = edge('Customer ..> Booking : "1..*" reserves "0..1"');
  assert.deepEqual([dependency.sourceRole, dependency.targetRole], ['1..*', '0..1']);
  const empty = edge('Customer --> Booking : "requester" "reservation"');
  assert.equal(empty.label, '');
  assert.equal(edge('Customer --> Booking :').label, '');
});

test('Explicit before-arrow captions take precedence over alternate roles', () => {
  for (const [arrow, expected] of [
    ['Customer "side" --> Booking : "reader" label "link"', { sourceRole: 'side' }],
    ['Customer "1"/owner --> Booking : "reader" label "link"', { sourceEndLabels: { primary: '1', secondary: 'owner' } }],
  ]) {
    const result = edge(arrow);
    assert.equal(result.label, 'reader" label "link');
    for (const [field, value] of Object.entries(expected)) assert.deepEqual(result[field], value);
    assert.equal(result.targetRole, undefined);
  }
});

test('One or two whole quote pairs are unwrapped; additional pairs preserve display markup', () => {
  for (const [spelling, expected] of [
    ['"Record"', 'Record'], ['""Record""', 'Record'], ['"""Record"""', '"Record"'], ['""""Record""""', '""Record""'],
    ['prefix ""code()""', 'prefix ""code()""'], ['"unfinished', '"unfinished'], ['“literal”', '“literal”'],
  ]) assert.equal(edge('Customer --> Booking : ' + spelling).label, expected);
  assert.equal(edge('Customer --> Booking : current <<audit>>').label, 'current «audit»');
});

test('Compact captions preserve adjacent quote spellings and space-only end labels', () => {
  const prefix = edge('Customer --> Booking : "requester"reserves');
  assert.equal(prefix.label, 'reserves');
  assert.equal(prefix.sourceRole, 'requester');
  const suffix = edge('Customer --> Booking : reserves"reservation"');
  assert.equal(suffix.label, 'reserves');
  assert.equal(suffix.targetRole, 'reservation');
  const spaces = edge('Customer --> Booking : " "reserves" "');
  assert.deepEqual([spaces.sourceRole, spaces.targetRole], [' ', ' ']);
});

test('Physical include locations stay separate for the name and decoded endpoint rows', () => {
  const inline = String.raw`  Customer --> Booking : "current\nline" approves "held"`;
  const result = compileText(base + '!include relation.ink', {
    sourceName: 'main.ink', include: createMemoryIncludeResolver({ 'relation.ink': inline }),
  });
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  assert.equal(result.input.edges[0].sourceRole, 'current\nline');
  const origin = text => ({ file: 'relation.ink', line: 1, column: inline.indexOf(text) + 1,
    expansionTrace: [{ file: 'main.ink', line: 3, column: 1 }] });
  assert.deepEqual(result.sourceMap['edges.0.label'], origin('approves'));
  assert.deepEqual(result.sourceMap['edges.0.sourceRole.$display.1'], origin('line'));
  assert.deepEqual(result.sourceMap['edges.0.targetRole'], origin('held'));
});

test('Sequence and State retain their own quote and colon grammars', () => {
  const sequence = parseDiagram('Customer -> Booking: "requester" reserves "reservation"');
  assert.equal(sequence.events[0].label, '"requester" reserves "reservation"');
  const state = parseDiagram('state Idle\nstate Ready\nIdle --> Ready : "start"');
  assert.equal(state.edges[0].trigger, '"start"');
  const empty = compileText('state Idle\nstate Ready\nIdle --> Ready :');
  assert.equal(empty.ok, false);
  assert.match(empty.diagnostics.at(-1).message, /must not be empty/);
});

test('The runnable example paints the source name and both end captions with either font', async () => {
  const text = await readFile(new URL('../examples/relationship-colon-labels.ink', import.meta.url), 'utf8');
  for (const renderer of ['inkstick', 'excalidraw']) {
    const picture = await render(text, { renderer });
    const document = new DOMParser().parseFromString(picture.svg, 'image/svg+xml');
    const captions = Array.from(document.getElementsByTagName('text'), node => node.textContent);
    for (const label of ['reserves', 'requester', 'reservation', 'reference']) assert.ok(captions.includes(label), label);
  }
});
