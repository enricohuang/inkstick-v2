import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { applyStyleRules, compileText, parseDiagram, render, rendererNames } from '@inkstick/core';

const source = await readFile(new URL('../examples/object-default-font-size.ink', import.meta.url), 'utf8');
const ordinary = 'object Transfer <<Verified>> {\nparcel = arrived\n}\nobject Receipt\nTransfer -- Receipt : includes';
const model = value => applyStyleRules(parseDiagram(value));
const sizes = node => [node.headerTextStyle?.size, node.memberTextStyle?.size, node.stereotypeTextStyle?.size];

test('Object default sizes independently lower ordinary text and the raw stereotype', () => {
  for (const [raw, ordinarySize, stereotype] of [['23', 23, 23], ['-23', 23, 12], ['"23"', 23, 12], ['large', 14, 12]]) {
    const diagram = model(`skinparam DefaultFontSize ${raw}\n${ordinary}`);
    assert.equal(diagram.type, 'object');
    assert.deepEqual(sizes(diagram.nodes[0]), [ordinarySize, ordinarySize, stereotype]);
    assert.equal(diagram.edges[0].style.text.size, ordinarySize);
  }
});

test('global and Object role declarations share the source order of ordinary captions', () => {
  const fallback = 'skinparam DefaultFontSize 21';
  const instance = 'skinparam ObjectFontSize 27';
  assert.deepEqual(sizes(model([fallback, instance, ordinary].join('\n')).nodes[0]), [27, 27, 21]);
  assert.deepEqual(sizes(model([instance, fallback, ordinary].join('\n')).nodes[0]), [21, 21, 21]);
  const scoped = model(['skinparam DefaultFontSize<<verified>> 28', fallback, ordinary].join('\n'));
  assert.deepEqual(sizes(scoped.nodes[0]), [28, 28, 21]);
  assert.deepEqual(sizes(scoped.nodes[1]), [21, 21, 21]);
});

test('global size styles Map tables and leaves document annotations independent', () => {
  const diagram = model('skinparam DefaultFontSize -22\ntitle Pickup Log\nmap Dispatch {\nstatus => ready\n}\nobject Receipt');
  assert.equal(diagram.nodes[0].objectNotation, 'map');
  assert.deepEqual(sizes(diagram.nodes[0]), [22, 22, 12]);
  assert.equal(diagram.titleStyle?.text?.size, undefined);
});

test('Object captions consume the final valid size even after the instance is declared', () => {
  const large = 'skinparam DefaultFontSize 2147483648';
  const end = compileText([large, ordinary, 'skinparam DefaultFontSize 22'].join('\n'));
  assert.ok(end.ok);
  assert.match(end.diagnostics[0].message, /unused or replaced/);
  assert.deepEqual(sizes(model(end.input).nodes[0]), [22, 22, 22]);
  const active = compileText([large, ordinary].join('\n'));
  assert.equal(active.ok, false);
  assert.match(active.diagnostics.at(-1).message, /FontSize digits exceed/);
  assert.deepEqual(active.diagnostics.at(-1).location, { line: 1, column: 1 });
});

test('both drawing styles measure Object labels, slots, notes and links with their respective size', async () => {
  for (const renderer of rendererNames) {
    const view = await render(source, { renderer });
    const xml = new DOMParser().parseFromString(view.svg, 'image/svg+xml');
    const text = Array.from(xml.getElementsByTagName('text'));
    const size = caption => text.find(run => run.textContent === caption)?.getAttribute('font-size');
    assert.equal(size('Transfer log'), '26');
    assert.equal(size('parcel = arrived'), '26');
    assert.equal(size('«Verified»'), '12');
    for (const caption of ['Receipt', 'includes', 'verify stamp']) assert.equal(size(caption), '22');
    assert.ok(size('Dispatch pickup') && size('Dispatch pickup') !== '22');
  }
});
