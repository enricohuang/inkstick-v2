import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { compileText, createMemoryIncludeResolver, parseDiagram, render } from '@inkstick/core';

const base = 'class Catalogue\nclass Entry\n';
const compile = relationship => compileText(base + relationship);
const edge = relationship => parseDiagram(base + relationship).edges[0];
const endLabels = view => Array.from(new DOMParser().parseFromString(view.svg, 'image/svg+xml').getElementsByTagName('text'),
  node => node.textContent);

test('Paired strings preserve separate end labels without asserting cardinalities or roles', () => {
  const model = edge('Catalogue "1"/inventory --> "0..*"/"ordered entries" Entry');
  assert.deepEqual(model.sourceEndLabels, { primary: '1', secondary: 'inventory' });
  assert.deepEqual(model.targetEndLabels, { primary: '0..*', secondary: 'ordered entries' });
  assert.equal(model.sourceMultiplicity, undefined);
  assert.equal(model.targetRole, undefined);
});

test('Semantic reversal swaps the complete pair while preserving each pair order', () => {
  const model = edge('Catalogue "many"/"owning record" <-- "0..n"/entries Entry');
  assert.deepEqual([model.from, model.to], ['Entry', 'Catalogue']);
  assert.equal(model.layout.direction, 'up');
  assert.deepEqual(model.targetEndLabels, { primary: 'many', secondary: 'owning record' });
  assert.deepEqual(model.sourceEndLabels, { primary: '0..n', secondary: 'entries' });
});

test('The opposite scalar caption still validates as a typed Association end', () => {
  const model = edge('Catalogue "1"/inventory -- "0..*" Entry');
  assert.deepEqual(model.sourceEndLabels, { primary: '1', secondary: 'inventory' });
  assert.equal(model.targetMultiplicity, '0..*');
});

test('Decoded display rows retain exact origins inside physical source includes', () => {
  const inline = String.raw`Catalogue "row\nline"/"short\nrole" -- "0"/"" Entry`;
  const result = compileText(base + '!include labels.ink', {
    sourceName: 'catalogue.ink', include: createMemoryIncludeResolver({ 'labels.ink': inline }),
  });
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  const [model] = result.input.edges;
  assert.deepEqual(model.sourceEndLabels, { primary: 'row\nline', secondary: 'short\nrole' });
  assert.deepEqual(model.targetEndLabels, { primary: '0', secondary: '' });
  const origin = column => ({ file: 'labels.ink', line: 1, column,
    expansionTrace: [{ file: 'catalogue.ink', line: 3, column: 1 }] });
  assert.deepEqual(result.sourceMap['edges.0.sourceEndLabels.primary.$display.1'], origin(inline.indexOf('line"') + 1));
  assert.deepEqual(result.sourceMap['edges.0.sourceEndLabels.secondary.$display.1'], origin(inline.indexOf('role"') + 1));
});

test('Tight bare left roles leave the final shaft in the original arrow position', () => {
  const model = edge('Catalogue"1"/owners--"0..*"/items Entry');
  assert.equal(model.sourceEndLabels.secondary, 'owners-');
  assert.equal(model.layout.direction, 'right');
  assert.deepEqual(model.targetEndLabels, { primary: '0..*', secondary: 'items' });
});

test('Malformed pairs report the role delimiter or empty primary caption', () => {
  for (const [source, column, prefix] of [
    ['Catalogue "1"/ -- Entry', 15, /Expected a role caption/],
    ['Catalogue "1" /roles -- Entry', 15, /Expected a graph relationship arrow/],
    ['Catalogue "1"/ roles -- Entry', 15, /Expected a role caption/],
    ['Catalogue ""/roles -- Entry', 11, /primary end caption cannot be empty/],
    ['Catalogue -- "1"/ Entry', 18, /Expected a role caption/],
  ]) {
    const result = compile(source);
    assert.equal(result.ok, false, source);
    assert.equal(result.diagnostics.at(-1).code, 'text-syntax');
    assert.deepEqual(result.diagnostics.at(-1).location, { line: 3, column });
    assert.match(result.diagnostics.at(-1).message, prefix);
  }
});

test('Component source reports a located family refusal for paired captions', () => {
  const result = compileText('diagram component\ncomponent [A]\ncomponent [B]\nA "1"/inventory -- B');
  assert.equal(result.ok, false);
  assert.match(result.diagnostics.at(-1).message, /does not accept paired/);
  assert.deepEqual(result.diagnostics.at(-1).location, { line: 4, column: 3 });
});

test('The runnable pair preserves all four captions in both measured renderers', async () => {
  const source = await readFile(new URL('../examples/relationship-paired-ends.ink', import.meta.url), 'utf8');
  const model = parseDiagram(source);
  for (const renderer of ['inkstick', 'excalidraw']) {
    const image = await render(source, { renderer });
    const captions = endLabels(image);
    for (const caption of ['1', 'catalogue', '0..*', 'ordered entries']) assert.ok(captions.includes(caption), caption);
    assert.equal(image.svg, (await render(model, { renderer })).svg);
  }
});
