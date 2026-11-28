import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { compileText, createMemoryIncludeResolver, parseDiagram, render, validate } from '@inkstick/core';

const css = value => `<style>\n${value}\n</style>\n`;
const field = value => css(`title { FontStyle ${value}; }`) + 'title Review';
const text = value => parseDiagram(field(value)).styleRules[0].style.text;
const textOf = (view, label) => Array.from(new DOMParser().parseFromString(view.svg, 'image/svg+xml').getElementsByTagName('text'))
  .find(node => node.textContent === label);
const stroke = node => Number(Number(node.getAttribute('stroke-width')).toFixed(9));

test('Named role FontStyle values lower to explicit emphasis flags', () => {
  assert.deepEqual(text('bold'), { bold: true, italic: false });
  assert.deepEqual(text('"iTaLiC"'), { bold: false, italic: true });
  for (const value of ['plain', 'normal']) assert.deepEqual(text(value), { bold: false, italic: false });
});

test('Signed integer source weights have exact canonical values and clamped limits', () => {
  for (const [raw, expected] of [['575', 575], ['"650"', 650], ['-150', 100], ['+980', 900]]) {
    const result = compileText(field(raw));
    assert.ok(result.ok);
    assert.deepEqual(result.input.styleRules[0].style.text, { weight: expected, italic: false });
    assert.equal(result.diagnostics.length, Number(Number(raw.replaceAll('"', '')) !== expected));
  }
});

test('Unknown, multiword, fractional and overflowing role values use located plain fallbacks', () => {
  for (const value of ['medium', 'bold italic', '650.25', '2147483648', "'bold'"]) {
    const result = compileText(field(value));
    assert.ok(result.ok);
    assert.deepEqual(result.input.styleRules[0].style.text, { bold: false, italic: false });
    assert.equal(result.diagnostics[0].code, 'text-style-noop');
    assert.equal(result.diagnostics[0].location.line, 2);
    assert.match(result.diagnostics[0].message, /plain fallback/);
  }
});

test('A missing role value remains malformed source', () => {
  const result = validate(css('title { FontStyle; }') + 'title Review');
  assert.equal(result.ok, false);
  assert.equal(result.diagnostics[0].code, 'text-syntax');
  assert.equal(result.diagnostics[0].location.line, 2);
});

test('Later weights and emphasis replace one another while color survives', async () => {
  const input = css('title { FontColor navy; FontStyle bold; FontStyle 550; }') + 'title Review';
  const weighted = await render(input);
  const softened = await render(css('title { FontColor navy; FontStyle 900; FontStyle plain; }') + 'title Review');
  assert.equal(stroke(textOf(weighted, 'Review')), 0.63);
  assert.equal(stroke(textOf(softened, 'Review')), 0);
  assert.equal(textOf(softened, 'Review').getAttribute('fill'), '#000080');
  assert.equal(weighted.svg, (await render(parseDiagram(input))).svg);
});

test('Only the owning family uses a scoped legend weight', async () => {
  const shared = css('legend { FontStyle 400; }\nclassDiagram { legend { FontStyle 900; } }');
  const classView = await render(shared + 'class Record\nlegend Review');
  const sequence = await render(shared + 'Sender -> Receiver: Transfer\nlegend Review');
  assert.equal(stroke(textOf(classView, 'Review')), 1.2);
  assert.equal(stroke(textOf(sequence, 'Review')), 0);
});

test('Physical source traces cover numeric and reset fields', () => {
  const options = { sourceName: 'sheet.ink', include: createMemoryIncludeResolver({
    'styles.ink': css('  title { FontStyle 675; }'),
  }) };
  const result = compileText('!include styles.ink\ntitle Review', options);
  assert.ok(result.ok);
  const origin = { file: 'styles.ink', line: 2, column: 21, expansionTrace: [{ file: 'sheet.ink', line: 1, column: 1 }] };
  assert.deepEqual(result.sourceMap['styleRules.0.style.text.weight'], origin);
  assert.deepEqual(result.sourceMap['styleRules.0.style.text.italic'], origin);
});

test('The runnable stylesheet uses numeric weights and a separate italic header', async () => {
  const input = await readFile(new URL('../examples/document-weights-source.ink', import.meta.url), 'utf8');
  for (const renderer of ['inkstick', 'excalidraw']) {
    const view = await render(input, { renderer });
    assert.equal(stroke(textOf(view, 'Dispatch checks')), 1.68);
    assert.equal(stroke(textOf(view, 'Record the container seal before loading.')), 0.24);
    assert.match(textOf(view, 'Cold room release').getAttribute('transform'), /skewX\(-12\)/);
  }
});
