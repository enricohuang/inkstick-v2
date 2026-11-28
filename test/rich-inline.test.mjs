import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseRichText, richPlainText, RichTextError } from '@inkstick/core';

test('retains text and nested emphasis in adjacent runs', () => {
  const result = parseRichText('**Cargo //priority// loaded**');
  assert.deepEqual(result, { marked: true, runs: [
    { text: 'Cargo ', style: { bold: true } },
    { text: 'priority', style: { bold: true, italic: true } },
    { text: ' loaded', style: { bold: true } },
  ] });
});

test('legacy decoration aliases close matching scopes and keep independent colors', () => {
  const result = parseRichText('<u:red><strike:blue><w:green>Ready</w></del></u> ok');
  assert.deepEqual(result.runs, [
    { text: 'Ready', style: {
      underline: true, underlineColor: '#ff0000', strike: true, strikeColor: '#0000ff', wave: true, waveColor: '#008000',
    } },
    { text: ' ok', style: {} },
  ]);
});

test('scoped reset returns to enclosing emphasis and legacy tags span newlines', () => {
  const result = parseRichText('<b>One\n<plain><i>Two</i></plain>Three</b>');
  assert.deepEqual(result.runs.map(row => [row.text, row.style.bold, row.style.italic]), [
    ['One\n', true, undefined], ['Two', false, true], ['Three', true, undefined],
  ]);
  assert.equal(parseRichText('**one\ntwo**').marked, false);
});

test('handles font attributes, mono spaces, size and separate scripts', () => {
  const result = parseRichText('""rack  7"" <font color="blue" size="22">Transfer</font> H<sub>2</sub>O <sup>4</sup>');
  assert.deepEqual(result.runs[0], { text: 'rack  7', style: { font: 'mono' } });
  assert.deepEqual(result.runs[2], { text: 'Transfer', style: { color: '#0000ff', size: 22 } });
  assert.deepEqual(result.runs.find(run => run.text === '2')?.style, { script: 'sub' });
  assert.deepEqual(result.runs.at(-1)?.style, { script: 'sup' });
});

test('resolves CSS paints and leaves invalid or partial formatting literal', () => {
  assert.deepEqual(parseRichText('<color purple><back:#12345680>Ready</back></color>').runs, [
    { text: 'Ready', style: { color: '#800080', background: '#12345680' } },
  ]);
  for (const value of ['<color:mystery>text</color>', '<size:-1>tag</size>', '<User>', 'https://example.org/a', '**open']) {
    assert.deepEqual(parseRichText(value), { runs: [{ text: value, style: {} }], marked: false });
  }
});

test('escapes marker characters and decodes portable Unicode representations', () => {
  assert.equal(richPlainText('~**literal** &#8734; <U+221E> <U+1F680>'), '**literal** ∞ ∞ 🚀');
  assert.equal(richPlainText('<U+D800> &#0; &#x41; &amp;'), '<U+D800> &#0; &#x41; &amp;');
  assert.deepEqual(parseRichText('<**done**>').runs, [
    { text: '<', style: {} }, { text: 'done', style: { bold: true } }, { text: '>', style: {} },
  ]);
});

test('enforces bounded font sizes and span depth with an actionable diagnostic', () => {
  assert.deepEqual(parseRichText('<size:0>hidden').runs[0]?.style, { size: 0 });
  assert.throws(() => parseRichText('a <size:2147483648>huge'), error =>
    error instanceof RichTextError && error.offset === 2 && error.unsupported && /2147483647/.test(error.hint));
  assert.throws(() => parseRichText('<b>'.repeat(41)), /exceeds 40 levels/);
});

test('differentiates malformed font attributes and unsupported ones', () => {
  assert.throws(() => parseRichText('<font color>broken'), error =>
    error instanceof RichTextError && error.offset === 0 && !error.unsupported);
  assert.throws(() => parseRichText('<font stretch="wide">broken'), error =>
    error instanceof RichTextError && error.offset === 0 && error.unsupported);
});
