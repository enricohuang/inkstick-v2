import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { compileText, render, rendererNames, renderPageFromResult } from '@inkstick/core';

const file = 'spots.ink';
const compile = source => compileText(source, { sourceName: file });
const example = await readFile(new URL('../examples/sequence-participant-spots-source.ink', import.meta.url), 'utf8');
const origin = (line, column) => ({ file, line, column });

function participant(result, id = 'Register') {
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  assert.equal(result.input.type, 'sequence');
  const item = result.input.participants.find(candidate => candidate.id === id);
  assert.ok(item, id);
  return item;
}

test('a spot can appear by itself with a six-digit hexadecimal color', () => {
  const result = compile('participant Register <<(R,#ADD1B2)>>');
  const item = participant(result);
  assert.deepEqual(item.spot, { label: 'R', color: '#ADD1B2' });
  assert.equal(item.stereotypes, undefined);
  assert.deepEqual(result.sourceMap['participants.0.spot'], origin(1, 22));
});

test('a spot accepts an attached label without intervening padding', () => {
  const result = compile('participant Register <<(R,Green)receiver>>');
  assert.deepEqual(participant(result).spot, { label: 'R', color: '#008000' });
  assert.deepEqual(participant(result).stereotypes, ['receiver']);
  assert.deepEqual(result.sourceMap['participants.0.stereotypes.0'], origin(1, 22));
});

test('the compact label accepts one supplementary Unicode code point', () => {
  const result = compile('participant Register <<(🚚,salmon) outbound>>');
  assert.deepEqual(participant(result).spot, { label: '🚚', color: '#fa8072' });
  assert.deepEqual(participant(result).stereotypes, ['outbound']);
});

test('punctuation can be the single marker including the field delimiter', () => {
  const result = compile('participant Register <<(,,blue)>>');
  assert.deepEqual(participant(result).spot, { label: ',', color: '#0000ff' });
});

test('extra spacing around a recognized name retains the authored display caption', () => {
  const result = compile('participant Register <<   (R , blue )   ready  >>');
  assert.deepEqual(participant(result).spot, { label: 'R', color: '#0000ff' });
  assert.deepEqual(participant(result).stereotypes, [{ name: 'ready', label: '  ready ' }]);
  assert.deepEqual(result.sourceMap['participants.0.stereotypes.0.name'], origin(1, 24));
  assert.deepEqual(result.sourceMap['participants.0.stereotypes.0.label'], origin(1, 24));
});

test('a whitespace-only tail omits the display caption', () => {
  const result = compile('participant Register <<(R,red)\t  >>');
  assert.equal(participant(result).stereotypes, undefined);
});

test('a later spot replaces its marker and location while preserving all captions', () => {
  const source = 'participant Register <<(R,green) first>> <<(S,blue) second>> <<third>>';
  const result = compile(source);
  assert.deepEqual(participant(result).spot, { label: 'S', color: '#0000ff' });
  assert.deepEqual(participant(result).stereotypes, ['first', 'second', 'third']);
  assert.deepEqual(result.sourceMap['participants.0.spot'], origin(1, source.indexOf('<<(S') + 1));
});

test('a second marker-looking token in the same group is part of the caption', () => {
  const result = compile('participant Register <<(R,green)(S,blue) first>>');
  assert.deepEqual(participant(result).spot, { label: 'R', color: '#008000' });
  assert.deepEqual(participant(result).stereotypes, ['(S,blue) first']);
});

test('an empty neighbor remains a typed stereotype alongside the spot', () => {
  const result = compile('participant Register <<>> <<(R,green)>>');
  assert.deepEqual(participant(result).stereotypes, [{ name: '' }]);
});

test('a color-like expression outside the prefix syntax stays literal', () => {
  for (const name of ['( RR,green) receiver', '(R,#ABC) receiver', '(R,#unknown) receiver', 'desk (R,green)']) {
    const result = compile(`participant Register <<${name}>>`);
    assert.equal(participant(result).spot, undefined);
    assert.deepEqual(participant(result).stereotypes, [name]);
  }
});

test('an unknown named color reports precisely the offending token', () => {
  const source = '  participant Register <<(R,  notacolor ) receiver>>';
  const result = compile(source);
  assert.equal(result.ok, false);
  assert.equal(result.diagnostics[0].code, 'text-syntax');
  assert.equal(result.diagnostics[0].message, 'Unknown participant spot color.');
  assert.deepEqual(result.diagnostics[0].location, origin(1, source.indexOf('notacolor') + 1));
  assert.deepEqual(result.diagnostics[0].endLocation, origin(1, source.indexOf('notacolor') + 10));
});

test('triple-angle selectors never create participant spots', () => {
  const result = compile('participant Register <<<(R,green) reserved>>> <<receiver>>');
  assert.equal(participant(result).spot, undefined);
  assert.deepEqual(participant(result).stereotypes, ['receiver']);
});

test('a spot is read before order and an owner link', () => {
  const result = compile('participant Register <<(R,green) receiver>> order -2 [[record]]');
  const item = participant(result);
  assert.deepEqual(item.spot, { label: 'R', color: '#008000' });
  assert.equal(item.order, -2);
  assert.deepEqual(item.link, { href: 'record' });
});

test('a redeclaration preserves the first marker and its physical origin after a roster move', () => {
  const result = compile('participant Register <<(R,green)>>\nparticipant Desk\n  participant Register <<(X,red)>>');
  assert.deepEqual(participant(result).spot, { label: 'R', color: '#008000' });
  assert.deepEqual(result.input.participants.map(item => item.id), ['Desk', 'Register']);
  assert.deepEqual(result.sourceMap['participants.1.spot'], origin(1, 22));
  assert.equal(result.diagnostics[0].message, 'The first declaration of Register retains its spot.');
});

test('matching colors from different spellings do not warn on a repeated slot', () => {
  const result = compile('participant Register <<(R,green)>>\nparticipant Register <<(R,#008000)>>');
  assert.deepEqual(participant(result).spot, { label: 'R', color: '#008000' });
  assert.equal(result.diagnostics.length, 0);
});

test('an inferred participant keeps its initial metadata when a spot is declared later', () => {
  const result = compile('Register -> Desk: Receipt\nparticipant Register <<(R,green)>>');
  assert.equal(participant(result).spot, undefined);
  assert.equal(result.diagnostics[0].code, 'sequence-redeclaration-ignored');
});

for (const renderer of rendererNames) {
  test(`${renderer} draws a compact participant spot twice on the selected second page`, async () => {
    const { svg } = renderPageFromResult(await render(example, { renderer }), 2);
    const document = new DOMParser().parseFromString(svg, 'image/svg+xml');
    const text = Array.from(document.getElementsByTagName('text')).map(label => label.textContent);
    assert.equal(text.filter(value => value === 'D').length, 2);
    assert.equal(text.filter(value => value === 'R').length, 2);
    assert.equal(text.filter(value => value === '«warehouse receiver»').length, 2);
    assert.ok(text.includes('Release the shipment receipt'));
    assert.ok(!text.includes('Enter the checked count'));
  });
}
