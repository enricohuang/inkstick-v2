import assert from 'node:assert/strict';
import test from 'node:test';
import { parseRichText, richPlainText, RichTextError } from '@inkstick/core';
import { serializeRichRuns } from '../dist/rich-text.js';

test('adjacent graphic runs retain their names, size, style, and physical offsets', () => {
  const source = '<size:26>Bay <$gate><#navy$badge*0.5> open</size>';
  const { runs } = parseRichText(source);
  assert.deepEqual(runs.filter(run => run.sprite).map(({ text, sprite, style, offset }) => ({ text, sprite, style, offset })), [
    { text: '', sprite: { name: 'gate', scale: 1 }, style: { size: 26 }, offset: source.indexOf('<$gate>') },
    { text: '', sprite: { name: 'badge', scale: 0.5, color: '#000080' }, style: { size: 26 }, offset: source.indexOf('<#navy') },
  ]);
  assert.equal(richPlainText(source), 'Bay  open');
});

test('a linked sprite keeps the whole-caption offset and normal rich-text link styling', () => {
  const source = 'Find [[https://example.org/loading{Loading guide} <b>gate <$marker></b> status]]';
  const { runs } = parseRichText(source);
  const graphic = runs.find(run => run.sprite);
  assert.equal(graphic.offset, source.indexOf('<$marker>'));
  assert.deepEqual(graphic.style, {
    href: 'https://example.org/loading', tooltip: 'Loading guide', underline: true, bold: true,
  });
  const replay = parseRichText(serializeRichRuns([graphic])).runs[0];
  assert.deepEqual(replay.sprite, graphic.sprite);
  assert.deepEqual(replay.style, graphic.style);
  assert.equal(parseRichText('[[https://example.org/loading <b>Gate</b>]]').runs[0].text, '<b>Gate</b>');
});

test('unknown modifier text is literal and invalid recognized colors report the original offset', () => {
  const literal = 'Before <$marker*-2> after';
  assert.equal(richPlainText(literal), literal);
  const invalid = 'See [[https://example.org/loading gate <$marker,color=unknown-paint>]]';
  assert.throws(() => parseRichText(invalid), error => error instanceof RichTextError &&
    error.offset === invalid.indexOf('<$marker') && error.unsupported === false);
});
