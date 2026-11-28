import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseRichText, richPlainText, RichTextError } from '@inkstick/core';

test('emits literal link labels, underline and decoded tooltip with inherited emphasis', () => {
  const { runs, marked } = parseRichText('<b>[[https://example.org/review{First\\nSecond} **Open** guide]]</b>');
  assert.equal(marked, true);
  assert.deepEqual(runs, [{ text: '**Open** guide', style: {
    bold: true, href: 'https://example.org/review', tooltip: 'First\nSecond', underline: true,
  } }]);
});

test('uses target as implicit caption and keeps a tooltip-only label passive', () => {
  assert.deepEqual(parseRichText('[[#loading]] [[{Review later} Hover]]').runs, [
    { text: '#loading', style: { href: '#loading', underline: true } },
    { text: ' ', style: {} },
    { text: 'Hover', style: { tooltip: 'Review later' } },
  ]);
});

test('recognizes quoted targets and empty tooltips and preserves their original braces', () => {
  const { runs } = parseRichText('[["guide{v2}/part one.html"{} Open]]');
  assert.deepEqual(runs, [{ text: 'Open', style: { href: 'guide{v2}/part one.html', underline: true, tooltip: '' } }]);
});

test('keeps unmatched, empty and malformed quoted bracket pairs literal', () => {
  for (const value of ['First[[Key', '[[]]']) {
    assert.deepEqual(parseRichText(value), { runs: [{ text: value, style: {} }], marked: false });
  }
  const literal = '[["uncLOSED]]';
  assert.deepEqual(parseRichText(literal), { runs: [{ text: literal, style: {} }], marked: true });
  assert.equal(richPlainText('[[[guide.html Open]]]'), '[Open]');
});

test('keeps non-tooltip URL braces and parses the final grouped tooltip with a label', () => {
  assert.equal(parseRichText('[[doc{v2}&name=1 Open]]').runs[0].style.href, 'doc{v2}&name=1');
  assert.equal(parseRichText('[[doc{v2}/a{tip} Open]]').runs[0].style.tooltip, 'tip');
});

test('records the unsafe target at its exact offset and recognizes passive schemes', () => {
  assert.throws(() => parseRichText('Lead [[javascript:document Open]]'), error =>
    error instanceof RichTextError && error.unsupported && error.offset === 5 && /HTTP/.test(error.hint));
  for (const target of ['https://example.org', 'http://example.org', 'mailto:crew@example.org',
    'ftp://example.org/pub', 'latex://marker', '#loading', '../guide.html']) {
    assert.equal(parseRichText(`[[${target} Open]]`).runs[0].style.href, target);
  }
});
