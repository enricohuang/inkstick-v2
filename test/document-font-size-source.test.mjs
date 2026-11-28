import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { compileText, createMemoryIncludeResolver, parseDiagram, render, validate } from '@inkstick/core';

const css = value => `<style>\n${value}\n</style>\n`;
const title = value => css(`title { FontSize ${value}; }`) + 'title Review';
const glyphs = view => Array.from(new DOMParser().parseFromString(view.svg, 'image/svg+xml').getElementsByTagName('text'));
const size = (view, label) => glyphs(view).find(node => node.textContent === label)?.getAttribute('font-size');

test('An unsigned compact FontSize lowers to its canonical role without diagnostics', () => {
  for (const requested of [0, 28, 2147483647]) {
    const result = compileText(title(requested));
    assert.ok(result.ok);
    assert.deepEqual(result.diagnostics, []);
    assert.deepEqual(result.input.styleRules, [
      { selector: { target: 'title', cascade: 'source-order' }, style: { text: { size: requested } } },
    ]);
  }
});

test('Native source coercion retains the digits and reports actionable warnings', () => {
  for (const [value, expected] of [['2.5', 25], ['-22', 22], ['"15"', 15], ['2px3', 23], ['large', 14]]) {
    const result = compileText(title(value));
    assert.ok(result.ok);
    assert.equal(result.input.styleRules[0].style.text.size, expected);
    assert.equal(result.diagnostics[0].code, 'text-style-noop');
    assert.equal(result.diagnostics[0].location.line, 2);
  }
});

test('A zero FontSize keeps a measured row while suppressing its ordinary ink', async () => {
  for (const renderer of ['inkstick', 'excalidraw']) {
    const view = await render(title(0), { renderer });
    assert.equal(size(view, 'Review'), undefined);
    assert.deepEqual([view.document.blocks[0].width, view.document.blocks[0].height], [0, 26]);
  }
});

test('Only a winning overflowing declaration on a present annotation fails', () => {
  const result = validate(title('2147483648'));
  assert.equal(result.ok, false);
  assert.equal(result.diagnostics.at(-1).code, 'text-syntax');
  assert.match(result.diagnostics.at(-1).message, /signed 32-bit integer range/);
  assert.equal(result.diagnostics.at(-1).location.line, 2);
  const replaced = compileText(css('title { FontSize 2147483648; FontSize 28; }') + 'title Review');
  assert.ok(replaced.ok);
  assert.deepEqual(replaced.input.styleRules.map(rule => rule.style.text.size), [14, 28]);
  assert.equal(replaced.diagnostics[0].code, 'text-style-noop');
});

test('Unused or wrong-family overflowing declarations keep a bounded fallback model', () => {
  const unused = compileText(css('title { FontSize 2147483648; }') + 'class Stock');
  const wrong = compileText(css('classDiagram { legend { FontSize 999999999999; } }') + 'Source -> Target: Review\nlegend Current');
  for (const run of [unused, wrong]) {
    assert.ok(run.ok);
    assert.ok(run.input.styleRules.every(rule => rule.style.text.size === 14));
    assert.equal(run.diagnostics.length, 1);
    assert.match(run.diagnostics[0].message, /unused or replaced/);
  }
});

test('Matched family scopes can override global valid and invalid font size declarations', async () => {
  const input = css('legend { FontSize 2147483648; }\nclassDiagram { legend { FontSize 23; } }') + 'class Stock\nlegend Review';
  const model = parseDiagram(input);
  const view = await render(input);
  assert.equal(size(view, 'Review'), '23');
  assert.equal(view.svg, (await render(model)).svg);
});

test('FontSize rules and deferred errors retain the physical included declaration', () => {
  const sourceName = 'packet.ink';
  const include = createMemoryIncludeResolver({ 'sizes.ink': css('  title { FontSize 2147483648; }') });
  const result = compileText('!include sizes.ink\ntitle Review', { sourceName, include });
  assert.equal(result.ok, false);
  assert.deepEqual(result.diagnostics.at(-1).location, {
    file: 'sizes.ink', line: 2, column: 11, expansionTrace: [{ file: sourceName, line: 1, column: 1 }],
  });
});

test('The runnable stylesheet renders the authored title, header and legend size in both styles', async () => {
  const input = await readFile(new URL('../examples/document-sizes-source.ink', import.meta.url), 'utf8');
  for (const renderer of ['inkstick', 'excalidraw']) {
    const view = await render(input, { renderer });
    assert.equal(size(view, 'Refrigerated stock'), '33');
    assert.equal(size(view, 'HOLD AREA'), '13');
    assert.equal(size(view, 'Each shipment retains one temperature record.'), '18');
  }
});
