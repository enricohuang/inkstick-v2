import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { compileText, render, rendererNames } from '@inkstick/core';

const example = await readFile(new URL('../examples/sequence-default-font-size.ink', import.meta.url), 'utf8');
const conversation = 'participant Desk\nparticipant Store\nDesk -> Store';

test('nested Sequence size rules preserve their physical value and outer-frame exclusion', () => {
  const source = 'skinparam default {\n  FontSize 23\n}\n' + conversation;
  const result = compileText(source);
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  assert.deepEqual(result.sourceMap['styleRules.0.style.text.size'], { line: 2, column: 12 });
  assert.ok(result.input.styleRules.every(rule => rule.selector.diagram === 'sequence' && rule.style.text.size === 23));
  for (const target of ['frame-header', 'frame-label']) {
    assert.deepEqual(result.input.styleRules.find(rule => rule.selector.target === target).selector.excludeKinds, ['mainframe']);
  }
});

test('a Sequence overflow may reach a note after participant headers are overridden', () => {
  const prefix = 'skinparam DefaultFontSize 2147483648\nskinparam ParticipantFontSize 20\n';
  const source = `${conversation}\nnote right of Store : retain copy`;
  const active = compileText(prefix + source);
  assert.equal(active.ok, false);
  assert.match(active.diagnostics.at(-1).message, /signed 32-bit/);
  assert.deepEqual(active.diagnostics.at(-1).location, { line: 1, column: 1 });
  const replaced = compileText(prefix + 'skinparam NoteFontSize 21\n' + source);
  assert.ok(replaced.ok, JSON.stringify(replaced.diagnostics));
  assert.match(replaced.diagnostics.at(-1).message, /unused or replaced/);
});

test('a qualified default has no effect without a matching Sequence caption', () => {
  const result = compileText('skinparam DefaultFontSize<<Missing>> 2147483648\n' + conversation);
  assert.ok(result.ok);
  assert.match(result.diagnostics.at(-1).message, /unused or replaced/);
});

test('both drawing styles share the Sequence body size and independent metadata', async () => {
  for (const renderer of rendererNames) {
    const drawing = await render(example, { renderer });
    const xml = new DOMParser().parseFromString(drawing.svg, 'image/svg+xml');
    const text = Array.from(xml.getElementsByTagName('text'));
    const size = caption => text.find(run => run.textContent === caption)?.getAttribute('font-size');
    for (const caption of ['Dispatch desk', 'Receipt store', 'send receipt', 'retain copy', 'Handoff', 'settle']) {
      assert.equal(size(caption), '23', `${renderer} ${caption}`);
    }
    assert.equal(size('«Checked»'), '27');
    for (const caption of ['Dispatch log', 'Receipt transfer']) assert.ok(size(caption) && size(caption) !== '23');
  }
});
