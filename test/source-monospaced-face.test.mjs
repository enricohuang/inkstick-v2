import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { compileText, fontFace, fontFamily, obfuscateDiagram, render, rendererNames, validateModel } from '@inkstick/core';

const source = await readFile(new URL('../examples/source-monospaced-face.ink', import.meta.url), 'utf8');
const textOf = svg => Array.from(new DOMParser().parseFromString(svg, 'image/svg+xml').getElementsByTagName('text'));
const fontOf = (rows, value) => rows.find(row => row.textContent.trim() === value)?.getAttribute('font-family');

test('the last global compact setting styles each Creole span with a separate ordinary face', async () => {
  const result = compileText(source);
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  assert.ok(validateModel(result.input).ok);
  const rules = result.input.styleRules.filter(rule => rule.style.text?.monospacedFont);
  assert.equal(rules.length, 50);
  const caret = result.sourceMap[`styleRules.${result.input.styleRules.indexOf(rules.at(-1))}.style.text.monospacedFont`];
  assert.deepEqual(caret, { line: 17, column: 12 });
  for (const renderer of rendererNames) {
    const { svg } = await render(source, { renderer });
    const rows = textOf(svg);
    const face = renderer === 'excalidraw' ? 'Inkstick Excalifont' : 'Kalam';
    for (const value of ['Dispatch mode', 'Cargo17', 'Seal42']) assert.equal(fontOf(rows, value), face, value);
    for (const value of ['Check', 'Parcel', 'Operator entry', 'scan(17)']) assert.equal(fontOf(rows, value), 'Inkstick Mono', value);
  }
  const obfuscated = obfuscateDiagram(result.input);
  assert.ok(obfuscated.styleRules.some(rule => rule.style.text?.monospacedFont === 'diagram'));
});

test('a named compact face captures its snapshot or reports a single located fallback', async () => {
  const text = 'skinparam DefaultMonospacedFontName "Archive Face"\nclass Ledger';
  const fallback = compileText(text);
  assert.ok(fallback.ok);
  assert.deepEqual(fallback.input.fontAliases, { 'Archive Face': 'diagram' });
  assert.deepEqual(fallback.diagnostics.map(row => [row.code, row.location]), [
    ['font-fallback', { line: 1, column: 37 }],
  ]);
  const bytes = await readFile(new URL('./fixtures/fonts/sample-catalog.otf', import.meta.url));
  const registered = compileText(text, { fonts: { 'Archive Face': fontFamily([fontFace(bytes)]) } });
  assert.ok(registered.ok);
  assert.deepEqual(registered.diagnostics, []);
  assert.ok(registered.input.fonts['Archive Face']);
});

test('empty, qualified, nested Sequence and CSS values have distinct located outcomes', () => {
  const snippets = [
    ['skinparam DefaultMonospacedFontName ""', 'font-fallback', 1, 37, 25],
    ['skinparam DefaultMonospacedFontName<<Seal>> diagram', 'text-style-noop', 1, 45, 0],
    ['skinparam sequence {\n  DefaultMonospacedFontName diagram\n}', 'text-style-noop', 2, 3, 0],
    ['<style>\nclass {\n DefaultMonospacedFontName diagram\n}\n</style>', 'text-style-noop', 3, 1, 0],
    ['skinparam DefaultMonospacedFontName', 'text-syntax', 1, 1, 0],
  ];
  for (const [prefix, code, line, column, count] of snippets) {
    const result = compileText(prefix + '\nclass Ledger');
    assert.deepEqual(result.diagnostics.map(row => [row.code, row.location.line, row.location.column]), [[code, line, column]]);
    assert.equal(result.input?.styleRules?.filter(rule => rule.style.text?.monospacedFont).length ?? 0, count);
  }
});
