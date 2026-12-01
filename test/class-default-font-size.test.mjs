import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { applyStyleRules, compileText, parseDiagram, render, rendererNames } from '@inkstick/core';

const example = await readFile(new URL('../examples/class-default-font-size.ink', import.meta.url), 'utf8');
const body = 'class Parcel <<Checked>> {\n+seal : Seal\n}\nclass Dock\nParcel --> Dock : send';
const evaluated = result => applyStyleRules(parseDiagram(result.input));

test('ordinary Class captions and the raw stereotype fallback resolve independently', () => {
  for (const [value, ordinary, stereotype] of [['23', 23, 23], ['-23', 23, 12], ['2.3', 23, 12], ['none', 14, 12], ['0', 0, 0]]) {
    const result = compileText(`skinparam DefaultFontSize ${value}\n${body}`);
    assert.ok(result.ok, JSON.stringify(result.diagnostics));
    const view = evaluated(result);
    const parcel = view.nodes[0];
    assert.deepEqual([parcel.headerTextStyle.size, parcel.memberTextStyle.size, parcel.stereotypeTextStyle.size],
      [ordinary, ordinary, stereotype]);
    assert.equal(view.edges[0].style.text.size, ordinary);
  }
});

test('a qualified size applies to matching ordinary captions in either declaration order', () => {
  const global = 'skinparam DefaultFontSize 19';
  const scoped = 'skinparam DefaultFontSize<<checked>> 23';
  for (const lines of [[global, scoped], [scoped, global]]) {
    const result = compileText([...lines, body].join('\n'));
    assert.ok(result.ok);
    const [parcel, dock] = evaluated(result).nodes;
    assert.deepEqual([parcel.headerTextStyle.size, parcel.memberTextStyle.size, parcel.stereotypeTextStyle.size], [23, 23, 19]);
    assert.equal(dock.headerTextStyle.size, 19);
  }
});

test('a nested global raw value keeps the physical location of both caption rules', () => {
  const result = compileText('skinparam default {\n  FontSize 23\n}\n' + body);
  assert.ok(result.ok);
  const location = { line: 2, column: 12 };
  const index = result.input.styleRules.findIndex(rule => rule.selector.target === 'node-stereotype' && rule.selector.kind === 'class');
  assert.ok(index >= 0);
  assert.deepEqual(result.sourceMap['styleRules.0.style.text.size'], location);
  assert.deepEqual(result.sourceMap[`styleRules.${index}.style.text.size`], location);
});

test('an overflowing raw value checks the declaration state when a Class is created', () => {
  const overflow = 'skinparam DefaultFontSize 2147483648';
  const restore = 'skinparam DefaultFontSize 23';
  const after = compileText([overflow, body, restore].join('\n'));
  assert.equal(after.ok, false);
  assert.equal(after.diagnostics.at(-1).code, 'text-syntax');
  assert.match(after.diagnostics.at(-1).message, /when this classifier is created/);
  assert.deepEqual(after.diagnostics.at(-1).location, { line: 1, column: 1 });
  const before = compileText([overflow, restore, body].join('\n'));
  assert.ok(before.ok);
  assert.match(before.diagnostics[0].message, /unused or replaced/);
  assert.equal(evaluated(before).nodes[0].stereotypeTextStyle.size, 23);
});

test('both drawing styles use the same sizes for the measured Class captions', async () => {
  for (const renderer of rendererNames) {
    const drawing = await render(example, { renderer });
    const xml = new DOMParser().parseFromString(drawing.svg, 'image/svg+xml');
    const text = Array.from(xml.getElementsByTagName('text'));
    const size = caption => text.find(run => run.textContent === caption)?.getAttribute('font-size');
    for (const caption of ['Parcel', 'Dock', 'send']) assert.equal(size(caption), '23');
    assert.equal(size('seal: Seal'), '23');
    assert.equal(size('«Checked»'), '12');
    assert.ok(size('Dispatch log') && size('Dispatch log') !== '23');
  }
});
