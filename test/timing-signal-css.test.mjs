import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { applyStyleRules, compileText, parseModel, render, rendererNames } from '@inkstick/core';

const source = await readFile(new URL('../examples/timing-signal-css.ink', import.meta.url), 'utf8');

test('compact Timing styles match the signal kind and class, with separate track and note subjects', () => {
  const compilation = compileText(source);
  assert.equal(compilation.ok, true);
  const input = parseModel(compilation.input);
  const result = applyStyleRules(input);
  const [seal, lock] = result.tracks;
  assert.deepEqual(seal.signalStyle, { color: '#176654', background: '#d8f2e9', width: 3, text: { size: 19, font: 'mono' } });
  assert.equal(seal.style, undefined);
  assert.equal(lock.signalStyle, undefined);
  assert.equal(result.notes[0].style.background, '#f5ebcd');
  assert.equal(result.notes[0].at, 4);
  assert.equal(input.tracks[0].signalStyle, undefined);
});

for (const renderer of rendererNames) test(renderer + ' uses the selected Timing signal and note inks', async () => {
  const { svg } = await render(source, { renderer });
  assert.match(svg, /fill="#d8f2e9"/);
  assert.match(svg, /stroke="#176654"/);
  assert.match(svg, /font-size="19"[^>]*>Checked<\/text>/);
  assert.match(svg, /fill="#f5ebcd"/);
});

test('descendant signal modes with no joint subject keep a located no-op diagnostic', () => {
  const result = compileText('<style>\nrobust { binary { LineColor red } }\n</style>\nrobust R\n@0\n@6');
  assert.equal(result.ok, true);
  assert.equal(result.input.styleRules, undefined);
  assert.equal(result.diagnostics[0].code, 'text-style-noop');
  assert.match(result.diagnostics[0].message, /distinct descendant roles/);
});
