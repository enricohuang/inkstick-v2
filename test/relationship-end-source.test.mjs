import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { compileText, createMemoryIncludeResolver, exportHtml, parseDiagram, render, validate } from '@inkstick/core';

const classSource = arrow => 'class Account\nclass Parcel\n' + arrow;
const read = arrow => parseDiagram(classSource(arrow)).edges[0];

test('Spaced and tight quoted cardinalities lower to the same canonical Association ends', () => {
  const spaced = read('Account "1" --> "0..*" Parcel : handles');
  const tight = read('Account"1"-->"0..*"Parcel : handles');
  assert.deepEqual(tight, spaced);
  assert.deepEqual(spaced, { from: 'Account', to: 'Parcel', kind: 'directed-association', label: 'handles',
    layout: { direction: 'down', priority: 'normal' }, sourceMultiplicity: '1', targetMultiplicity: '0..*' });
  assert.equal(read('Account-->"0..1"Parcel').targetMultiplicity, '0..1');
  assert.equal(read('Account"1"-->Parcel').sourceMultiplicity, '1');
});

test('Reversed arrows keep role meaning and exact quote locations at the semantic ends', () => {
  const source = '  Account "owner" <-- "asset" Parcel : records';
  const result = compileText(classSource(source));
  assert.ok(result.ok);
  const [edge] = result.input.edges;
  assert.deepEqual([edge.from, edge.to, edge.sourceRole, edge.targetRole], ['Parcel', 'Account', 'asset', 'owner']);
  assert.equal(edge.layout.direction, 'up');
  assert.deepEqual(result.sourceMap['edges.0.sourceRole'], { line: 3, column: source.indexOf('"asset"') + 1 });
  assert.deepEqual(result.sourceMap['edges.0.targetRole'], { line: 3, column: source.indexOf('"owner"') + 1 });
});

test('Inheritance and Dependencies keep numeric end text as display roles', () => {
  const parent = read('Account "1" <|-- "9" Parcel');
  assert.deepEqual([parent.kind, parent.from, parent.sourceRole, parent.targetRole], ['generalization', 'Parcel', '9', '1']);
  const dependency = read('Account "7" ..> "3" Parcel');
  assert.equal(dependency.kind, 'dependency');
  assert.deepEqual([dependency.sourceRole, dependency.targetRole], ['7', '3']);
  const object = parseDiagram('object A\nobject B\nA "1" -- "*" B').edges[0];
  assert.equal(object.kind, 'link');
  assert.equal(object.targetMultiplicity, '*');
});

test('Literal roles preserve escape spelling, and numeric slash labels stay roles', () => {
  const relation = read(String.raw`Account "line\nending" -- "a\"b" Parcel`);
  assert.equal(relation.sourceRole, String.raw`line\nending`);
  assert.equal(relation.targetRole, 'a"b');
  const slash = read('Account "1/part" -- " 1 " Parcel');
  assert.deepEqual([slash.sourceRole, slash.targetRole], ['1/part', ' 1 ']);
});

test('Invalid cardinalities point to their physical include and exact quote columns', () => {
  const value = '  Account "5..2" -- "0..n" Parcel';
  const result = validate('class Account\nclass Parcel\n!include ends.ink', {
    sourceName: 'root.ink', include: createMemoryIncludeResolver({ 'ends.ink': value }),
  });
  assert.equal(result.ok, false);
  assert.deepEqual(result.diagnostics.map(row => [row.code, row.location.file, row.location.line, row.location.column]), [
    ['multiplicity-range', 'ends.ink', 1, value.indexOf('"5..2"') + 1],
    ['multiplicity', 'ends.ink', 1, value.indexOf('"0..n"') + 1],
  ]);
});

test('An empty end token is a located syntax error, and State validation retains its family boundary', () => {
  const empty = compileText(classSource('Account "1" -- "" Parcel'));
  assert.equal(empty.ok, false);
  assert.equal(empty.diagnostics.at(-1).code, 'text-syntax');
  assert.deepEqual(empty.diagnostics.at(-1).location, { line: 3, column: 16 });
  const primary = validate('state Idle\nstate Ready\nIdle "1" --> "3" Ready');
  assert.equal(primary.ok, false);
  assert.ok(primary.diagnostics.some(row => row.code === 'multiplicity-kind' && row.location.line === 3));
});

test('Captioned implicit Class source stays independent of ordinary Sequence messages', () => {
  const classDiagram = parseDiagram('Account "1" -- "0..*" Parcel');
  assert.equal(classDiagram.type, 'class');
  assert.deepEqual(classDiagram.nodes.map(node => node.id), ['Account', 'Parcel']);
  const sequence = parseDiagram('Clerk -> Desk: "1" request "2"');
  assert.equal(sequence.type, 'sequence');
  assert.equal(sequence.events[0].label, '"1" request "2"');
});

test('The runnable caption example carries both ends into the gallery and Class catalog', async () => {
  const source = await readFile(new URL('../examples/relationship-ends.ink', import.meta.url), 'utf8');
  const model = parseDiagram(source);
  assert.equal(model.edges[0].sourceMultiplicity, '1');
  for (const renderer of ['inkstick', 'excalidraw']) {
    const view = await render(source, { renderer });
    const markup = new DOMParser().parseFromString(view.svg, 'image/svg+xml');
    const labels = Array.from(markup.getElementsByTagName('text'), node => node.textContent);
    assert.ok(labels.includes('1'));
    assert.ok(labels.includes('0..*'));
    assert.equal(view.svg, (await render(model, { renderer })).svg);
  }
  const catalog = await exportHtml(source, { overview: false });
  assert.match(catalog.files.find(file => file.entityId === 'Account').text, /\[1 → 0\.\.\*\]/);
});
