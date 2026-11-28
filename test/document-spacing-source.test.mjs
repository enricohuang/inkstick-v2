import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, createMemoryIncludeResolver, parseDiagram, render, validate } from '@inkstick/core';

const css = value => `<style>\n${value}\n</style>\n`;
const annotations = 'title Review\nheader Intake\nfooter Revision\ncaption Shipping\nlegend Draft';
const sides = (top, right, bottom, left) => ({ top, right, bottom, left });
const style = (target, value, diagram) => ({ selector: { target, cascade: 'source-order', ...(diagram && { diagram }) }, style: value });
const block = (view, role) => view.document.blocks.find(row => row.role === role);

test('One through four compact spacing distances lower to canonical boxes', () => {
  const source = css('title { Padding 8; }\nlegend { Margin "3 7"; }\nheader { Padding 3 7 11; }\ncaption { Margin 1 14 3 5; }');
  assert.deepEqual(parseDiagram(source + annotations).styleRules, [
    style('title', { padding: 8 }), style('legend', { margin: sides(3, 7, 3, 7) }),
    style('header', { padding: sides(3, 7, 11, 7) }), style('caption', { margin: sides(1, 14, 3, 5) }),
  ]);
});

test('An explicit later zero clears frame padding or a previously selected outer margin', async () => {
  const source = css('legend { Padding 11; Padding 0; Margin 8; Margin 0; }') + 'legend Review';
  const box = block(await render(source), 'legend');
  assert.deepEqual(box.paddingInsets, sides(0, 0, 0, 0));
  assert.deepEqual(box.marginInsets, sides(0, 0, 0, 0));
  assert.equal(box.framed, true);
  assert.deepEqual([box.width, box.height], [46, 26]);
});

test('Mixed invalid shorthands select zero without partially applying valid sides', () => {
  for (const value of ['+8', '3 6px', '4.5 3', '1 2 3 4 5', '1,2']) {
    const result = compileText(css(`legend { Padding ${value}; }`) + 'legend Draft');
    assert.ok(result.ok);
    assert.equal(result.input.styleRules[0].style.padding, 0);
    assert.equal(result.diagnostics[0].code, 'text-style-noop');
    assert.equal(result.diagnostics[0].location.line, 2);
  }
});

test('Overflow and malformed declarations remain distinct located failures', () => {
  const prefix = 'legend Draft';
  const overflow = validate(css('legend { Padding 2147483648; }') + prefix);
  const malformed = validate(css('legend { Padding; }') + prefix);
  assert.equal(overflow.ok, false);
  assert.equal(malformed.ok, false);
  assert.equal(overflow.diagnostics[0].code, 'text-unsupported');
  assert.equal(malformed.diagnostics[0].code, 'text-syntax');
  assert.equal(overflow.diagnostics[0].location.line, 2);
});

test('Family scopes select legend spacing and preserve no-op roles', async () => {
  const source = css('classDiagram { legend { Padding 006 7; } footer { Padding 15; } }');
  const compiled = compileText(source + 'class Stock\n' + annotations);
  assert.ok(compiled.ok);
  assert.deepEqual(compiled.input.styleRules, ['class', 'package', 'profile', 'composite-structure'].map(type =>
    style('legend', { padding: sides(6, 7, 6, 7) }, type)));
  assert.equal(compiled.diagnostics[0].code, 'text-style-noop');
  const sequence = await render(css('sequenceDiagram { root { legend { Margin 8; } } }') + 'Reader -> Dock: Transfer\nlegend Draft');
  assert.deepEqual(block(sequence, 'legend').marginInsets, sides(8, 8, 8, 8));
});

test('The compact spacing example agrees with its canonical measured box in both renderers', async () => {
  const input = await readFile(new URL('../examples/document-spacing-source.ink', import.meta.url), 'utf8');
  const model = parseDiagram(input);
  for (const renderer of ['inkstick', 'excalidraw']) {
    const view = await render(input, { renderer });
    assert.equal(view.svg, (await render(model, { renderer })).svg);
    const box = block(view, 'legend');
    assert.deepEqual(box.paddingInsets, sides(8, 18, 8, 12));
    assert.deepEqual(box.marginInsets, sides(3, 10, 5, 0));
    assert.equal(box.x + box.width, view.width - 32 - 10);
  }
});

test('Spacing expands the annotation independently of page insets and frame paint', async () => {
  const source = css('document { Margin 5; }\nroot { title { Padding 4 13 7 2; Margin 1 0 3; } }') + 'title Review';
  const view = await render(source);
  const title = block(view, 'title');
  assert.equal(title.framed, false);
  assert.deepEqual([title.x, title.y, title.width, title.height, view.width, view.height], [37, 38, 94, 52, 168, 146]);
});

test('Imported spacing rules retain the physical value and expansion trace', () => {
  const options = { sourceName: 'packet.ink', include: createMemoryIncludeResolver({
    'steps.ink': css('  title { Padding 2 5; }'),
  }) };
  const result = compileText('!include steps.ink\ntitle Review', options);
  assert.ok(result.ok);
  assert.deepEqual(result.sourceMap['styleRules.0.style.padding'], {
    file: 'steps.ink', line: 2, column: 19, expansionTrace: [{ file: 'packet.ink', line: 1, column: 1 }],
  });
});
