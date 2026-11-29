import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, parseText, render, rendererNames } from '@inkstick/core';

const source = await readFile(new URL('../examples/source-media-colors.ink', import.meta.url), 'utf8');
const styles = (...rows) => ['<style>', ...rows, '</style>'].join('\n');

test('source media lowers dark color rules with physical declaration origins', () => {
  const result = compileText(source);
  assert.equal(result.ok, true, JSON.stringify(result.diagnostics));
  const rules = result.input.styleRules;
  const index = rules.findIndex(rule => rule.colorScheme === 'dark' && rule.selector.target === 'page');
  assert.ok(index >= 0);
  assert.equal(rules[index].style.background, '#213a44');
  assert.deepEqual(result.sourceMap['styleRules.' + index + '.style.background'], { line: 8, column: 15 });
  assert.deepEqual(result.sourceMap['styleRules.' + index + '.colorScheme'], { line: 8, column: 15 });
});

test('media retains its owning role path and stays active within the style element', () => {
  const body = [
    styles('root {', '  @MEDIA ( prefers-color-scheme : DARK )', '  {',
      '    title { FontSize 60 }', '  }', '  title { FontColor #bde3fc }', '}'),
    styles('title { FontSize 21 }'),
    'title Cargo check', 'class Desk',
  ].join('\n');
  const result = compileText(body);
  assert.equal(result.ok, true, JSON.stringify(result.diagnostics));
  const selected = result.input.styleRules.filter(rule => rule.selector.target === 'title');
  assert.deepEqual(selected.map(rule => [rule.colorScheme, rule.style.text]), [
    ['dark', { color: '#bde3fc' }], [undefined, { size: 21 }],
  ]);
  assert.deepEqual(result.diagnostics.map(({ code, location }) => [code, location]), [
    ['text-style-noop', { line: 5, column: 12 }],
  ]);
});

test('unsupported and malformed media headers report the physical entry', () => {
  for (const [text, code, message, row] of [
    [styles(' @media (max-width: 200px) {', '}'), 'text-unsupported', /recognized but not supported/, 2],
    [styles(' @media (prefers-color-scheme:dark)'), 'text-syntax', /needs an opening block/, 2],
    [styles(' @media (prefers-color-scheme:dark) {'), 'text-syntax', /Unclosed style selector block/, 1],
  ]) {
    const result = compileText(text + '\nclass Desk');
    assert.equal(result.ok, false);
    assert.equal(result.diagnostics[0].code, code);
    assert.match(result.diagnostics[0].message, message);
    assert.deepEqual(result.diagnostics[0].location, { line: row, column: row === 1 ? 1 : 2 });
  }
});

for (const renderer of rendererNames) {
  test(`${renderer} selects source media colors while keeping the measured route`, async () => {
    const model = parseText(source);
    const settings = { renderer, metadata: false };
    const day = await render(model, settings);
    const night = await render({ ...model, colorScheme: 'dark' }, settings);
    assert.match(day.svg, /<rect[^>]+width="100%"[^>]+fill="#ebf3d0"/);
    assert.match(day.svg, /stroke="#b43750"/);
    assert.match(night.svg, /<rect[^>]+width="100%"[^>]+fill="#213a44"/);
    assert.match(night.svg, /stroke="#456abf"/);
    assert.match(night.svg, /fill="#bde3fc"/);
    assert.deepEqual(day.layout.edges[0].points, night.layout.edges[0].points);
  });
}
