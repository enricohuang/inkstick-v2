import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { applyStyleRules, compileText, parseDiagram, render, rendererNames } from '@inkstick/core';

const example = await readFile(new URL('../examples/state-default-font-size.ink', import.meta.url), 'utf8');
const body = 'state Waiting <<Checked>>\nWaiting : confirm the latch\nstate Ready\nWaiting --> Ready : proceed';
const model = source => applyStyleRules(parseDiagram(source));
const sizes = node => [node.headerTextStyle?.size, node.memberTextStyle?.size, node.stereotypeTextStyle?.size];

test('State default font size reaches a qualified caption and its description in either order', () => {
  const scoped = 'skinparam DefaultFontSize<<checked>> 23';
  const general = 'skinparam DefaultFontSize 19';
  for (const settings of [[scoped, general], [general, scoped]]) {
    const diagram = model([...settings, body].join('\n'));
    assert.equal(diagram.type, 'state');
    assert.deepEqual(sizes(diagram.nodes[0]), [23, 23, 23]);
    assert.deepEqual(sizes(diagram.nodes[1]), [19, 19, 19]);
    assert.equal(diagram.edges[0].style.text.size, 19);
  }
});

test('an explicit ArrowFontSize takes priority on inline State caption nodes', () => {
  const arrow = 'skinparam ArrowFontSize 31';
  const global = 'skinparam DefaultFontSize 23';
  const placement = 'skinparam StateDiagramEdgeLabelStyle node';
  for (const settings of [[arrow, global], [global, arrow]]) {
    const edge = model([placement, ...settings, body].join('\n')).edges[0];
    assert.equal(edge.labelPlacement, 'node');
    assert.equal(edge.style.text.size, 31);
  }
  assert.equal(model([arrow, global, body].join('\n')).edges[0].style.text.size, 23);
  assert.equal(model([global, arrow, body].join('\n')).edges[0].style.text.size, 31);
});

test('a scoped overflow diagnoses only matching State captions', () => {
  const inactive = compileText('skinparam DefaultFontSize<<Other>> 2147483648\n' + body);
  assert.ok(inactive.ok);
  assert.match(inactive.diagnostics.at(-1).message, /unused or replaced.*text surface/);
  const active = compileText('skinparam DefaultFontSize<<Checked>> 2147483648\n' + body);
  assert.equal(active.ok, false);
  assert.deepEqual(active.diagnostics.at(-1).location, { line: 1, column: 1 });
  assert.match(active.diagnostics.at(-1).message, /signed 32-bit/);
});

test('both styles measure State captions, notes and transition nodes separately from the title', async () => {
  for (const renderer of rendererNames) {
    const drawing = await render(example, { renderer });
    const xml = new DOMParser().parseFromString(drawing.svg, 'image/svg+xml');
    const text = Array.from(xml.getElementsByTagName('text'));
    const size = caption => text.find(run => run.textContent === caption)?.getAttribute('font-size');
    for (const caption of ['Waiting', 'Ready', 'confirm the latch', 'hold safely']) assert.equal(size(caption), '27');
    assert.equal(size('proceed'), '20');
    assert.ok(size('Transfer route') && size('Transfer route') !== '27');
  }
});
