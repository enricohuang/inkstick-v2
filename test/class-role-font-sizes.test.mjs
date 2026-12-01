import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { applyStyleRules, compileText, parseDiagram, render, rendererNames } from '@inkstick/core';

const example = await readFile(new URL('../examples/class-role-font-sizes.ink', import.meta.url), 'utf8');
const model = source => applyStyleRules(parseDiagram(source));
const sizes = node => [node.headerTextStyle?.size, node.memberTextStyle?.size, node.stereotypeTextStyle?.size];
const body = 'class Transfer <<Verified>> {\n+reference : ParcelId\n}\nclass Receipt';

test('Class attributes share a heading size and stereotypes have an independent role', () => {
  const fields = ['skinparam ClassAttributeFontSize 20', 'skinparam ClassFontSize 17', 'skinparam ClassStereotypeFontSize 29'];
  const compiled = compileText([...fields, body].join('\n'));
  assert.ok(compiled.ok, JSON.stringify(compiled.diagnostics));
  assert.deepEqual(sizes(model(compiled.input).nodes[0]), [17, 20, 29]);
  assert.deepEqual(sizes(model([fields[1], fields[0], fields[2], body].join('\n')).nodes[0]), [20, 20, 29]);
});

test('an explicit stereotype size outranks raw defaults in either order', () => {
  const global = 'skinparam DefaultFontSize 19';
  const explicit = 'skinparam ClassStereotypeFontSize<<verified>> 29';
  for (const lines of [[global, explicit], [explicit, global]]) {
    const [transfer, receipt] = model([...lines, body].join('\n')).nodes;
    assert.deepEqual(sizes(transfer), [19, 19, 29]);
    assert.deepEqual(sizes(receipt), [19, 19, 19]);
  }
});

test('Class roles reach rectangular classifier kinds and preserve independent Object roles', () => {
  const source = 'skinparamlocked ClassAttributeFontSize 23\n' + body +
    '\ninterface Dock\nenum Status {\nVerified\n}\ndatatype Entry\nobject Shipment';
  const { nodes } = model(source);
  for (const node of nodes.slice(0, -1)) assert.deepEqual(sizes(node), [23, 23, undefined]);
  assert.equal(nodes.at(-1).kind, 'object');
  assert.deepEqual(sizes(nodes.at(-1)), [undefined, undefined, undefined]);
});

test('a nested Class role retains its original value column', () => {
  const compiled = compileText(example);
  assert.ok(compiled.ok);
  const index = compiled.input.styleRules.findIndex(rule => rule.selector.kind === 'class' &&
    rule.selector.target === 'node-member' && rule.style.text?.size === 23);
  assert.ok(index >= 0);
  assert.deepEqual(compiled.sourceMap[`styleRules.${index}.style.text.size`], { line: 5, column: 14 });
});

test('only an active role overflow fails and its physical warning is actionable', () => {
  const active = compileText('skinparam ClassFontSize 2147483648\n' + body);
  assert.equal(active.ok, false);
  assert.deepEqual(active.diagnostics[0].location, { line: 1, column: 1 });
  assert.match(active.diagnostics[0].message, /signed 32-bit/);
  for (const source of [
    'skinparam ClassFontSize 2147483648\nskinparam ClassFontSize 19\n' + body,
    'skinparam ClassStereotypeFontSize<<Other>> 2147483648\n' + body,
    'skinparam ClassStereotypeFontSize 2147483648\nclass Transfer',
  ]) {
    const result = compileText(source);
    assert.ok(result.ok);
    assert.match(result.diagnostics[0].message, /unused or replaced/);
  }
});

test('the measured caption sizes agree across both drawing styles', async () => {
  for (const renderer of rendererNames) {
    const view = await render(example, { renderer });
    const xml = new DOMParser().parseFromString(view.svg, 'image/svg+xml');
    const text = Array.from(xml.getElementsByTagName('text'));
    const size = caption => text.find(run => run.textContent === caption)?.getAttribute('font-size');
    assert.equal(size('Transfer'), '23');
    assert.equal(size('reference: ParcelId'), '23');
    assert.equal(size('«Verified»'), '29');
    assert.equal(size('issues'), '20');
  }
});
