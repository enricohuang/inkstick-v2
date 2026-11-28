import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { compileText, createMemoryIncludeResolver, parseDiagram, render, validate } from '@inkstick/core';

const css = text => `<style>\n${text}\n</style>\n`;
const fields = 'title Review\nheader Internal\nfooter Revision\ncaption Stock\nlegend Approved';
const roles = ['title', 'header', 'footer', 'caption', 'legend'];
const glyphs = view => Array.from(new DOMParser().parseFromString(view.svg, 'image/svg+xml').getElementsByTagName('text'));
const glyph = (view, caption) => glyphs(view).find(node => node.textContent === caption);
const insets = (top, right = top, bottom = top, left = right) => ({ top, right, bottom, left });

test('Global root typography supplies five annotations before a later role override', async () => {
  const source = css('root { FontColor Navy; FontSize 18; FontStyle 550; }\ntitle { FontSize 23; }') + fields;
  const model = parseDiagram(source);
  assert.deepEqual(model.styleRules.slice(0, 5).map(rule => rule.selector.target), roles);
  const view = await render(source);
  for (const item of glyphs(view)) assert.equal(item.getAttribute('fill'), '#000080');
  assert.equal(glyph(view, 'Review').getAttribute('font-size'), '23');
  assert.equal(glyph(view, 'Stock').getAttribute('font-size'), '18');
  assert.equal(view.svg, (await render(model)).svg);
});

test('Scoped root text defaults apply to its legend and preserve the canonical family rule order', async () => {
  const source = css('classDiagram { root { FontColor Navy; HorizontalAlignment right; MaximumWidth 105; } }');
  const model = parseDiagram(source + 'class Stock\n' + fields);
  const scope = ['class', 'class', 'package', 'package', 'profile', 'profile', 'composite-structure', 'composite-structure'];
  for (const field of ['color', 'alignment', 'wrapWidth']) {
    const rules = model.styleRules.filter(rule => field in rule.style.text);
    assert.ok(rules.every(rule => rule.selector.target === 'legend'));
    assert.deepEqual(rules.map(rule => rule.selector.diagram), scope);
  }
  const view = await render(source + 'Sender -> Receiver: Dispatch\n' + fields);
  assert.equal(glyph(view, 'Approved').getAttribute('fill'), '#263449');
});

test('Root padding and margin remain separate from the outer page envelope', async () => {
  const model = parseDiagram(css('root { Padding 2 5; Margin 3 7; }') + fields);
  assert.deepEqual(model.styleRules.slice(0, 5).map(rule => rule.style.padding), Array(5).fill(insets(2, 5)));
  assert.deepEqual(model.styleRules.slice(5).map(rule => rule.selector.target), [...roles, 'page']);
  assert.deepEqual(model.styleRules.at(-1).style.margin, insets(3, 7));
  const view = await render(model);
  assert.ok(view.document.blocks.every(block => block.paddingInsets.top === 2 && block.marginInsets.right === 7));
});

test('Workflow root margins keep full annotation space and halve the page margin', () => {
  const model = parseDiagram(css('root { Margin 8; }') + 'start\n:Check stock;\nstop\n' + fields);
  assert.equal(model.type, 'activity');
  assert.deepEqual(model.styleRules.find(rule => rule.selector.target === 'page').style.margin, insets(4));
  assert.ok(model.styleRules.filter(rule => rule.selector.target !== 'page').every(rule => rule.style.margin === 8));
});

test('Root alignment applies to all metadata while MaximumWidth reaches the legend', async () => {
  const input = css('root { HorizontalAlignment right; MaximumWidth 108; }') +
    'title Review\nlegend Each sample has a storage drawer';
  const model = parseDiagram(input);
  assert.deepEqual(model.styleRules.slice(0, 5).map(rule => rule.style.text.alignment), Array(5).fill('right'));
  assert.equal(model.styleRules.at(-1).selector.target, 'legend');
  const view = await render(model);
  const legend = view.document.blocks.find(row => row.role === 'legend');
  assert.equal(legend.textAlignment, 'right');
  assert.deepEqual(legend.lines, ['Each sample', 'has a storage', 'drawer']);
});

test('Root font overflow checks all active annotation consumers and reports one physical declaration', () => {
  const sheet = css('root { FontSize 2147483648; }\ntitle { FontSize 23; }');
  const replaced = compileText(sheet + 'title Review');
  assert.ok(replaced.ok);
  assert.equal(replaced.diagnostics.length, 1);
  assert.equal(replaced.diagnostics[0].code, 'text-style-noop');
  const active = validate(sheet + 'title Review\nheader Internal');
  assert.equal(active.ok, false);
  assert.equal(active.diagnostics.at(-1).code, 'text-syntax');
  assert.equal(active.diagnostics.at(-1).location.line, 2);
});

test('Every generated root rule keeps the same physical source location', () => {
  const result = compileText('!include theme.ink\ntitle Review', {
    sourceName: 'sheet.ink', include: createMemoryIncludeResolver({ 'theme.ink': css('  root { FontSize 18; }') }),
  });
  assert.ok(result.ok);
  for (let index = 0; index < roles.length; index++) assert.deepEqual(result.sourceMap[`styleRules.${index}.style.text.size`], {
    file: 'theme.ink', line: 2, column: 19, expansionTrace: [{ file: 'sheet.ink', line: 1, column: 1 }],
  });
});

test('The runnable root example uses shared font and spacing plus local title and legend settings', async () => {
  const source = await readFile(new URL('../examples/document-root-type.ink', import.meta.url), 'utf8');
  for (const renderer of ['inkstick', 'excalidraw']) {
    const view = await render(source, { renderer });
    assert.equal(glyph(view, 'Release conditions').getAttribute('font-size'), '30');
    assert.equal(glyph(view, 'DISPATCH BAY').getAttribute('font-size'), '18');
    const legend = view.document.blocks.find(row => row.role === 'legend');
    assert.ok(legend.lines.length > 2);
    assert.deepEqual(legend.paddingInsets, insets(6, 12));
    assert.equal(legend.textAlignment, 'center');
  }
});
