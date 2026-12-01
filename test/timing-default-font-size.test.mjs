import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { applyStyleRules, compileText, parseDiagram, render, rendererNames } from '@inkstick/core';

const example = await readFile(new URL('../examples/timing-default-font-size.ink', import.meta.url), 'utf8');
const signal = 'robust "Gate panel" as Gate <<Checked>>\n@0\nGate is Closed\n@4\nGate is Open\n@8';

test('Timing defaults produce located rules and styled canonical connections', () => {
  const result = compileText(example);
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  assert.deepEqual(result.sourceMap['styleRules.0.style.text.size'], { line: 2, column: 27 });
  const view = applyStyleRules(parseDiagram(result.input));
  assert.equal(view.messages[0].style.text.size, 23);
  assert.equal(view.constraints[0].style.text.size, 23);
  assert.deepEqual(view.messages[0].from, { track: 'Sensor', at: 4 });
  assert.deepEqual(view.constraints[0].to, { track: 'Sensor', at: 8 });
  assert.equal(view.titleStyle?.text?.size, undefined);
});

test('the Timing qualifier uses the authored spelling for signal captions', () => {
  const read = tag => applyStyleRules(parseDiagram(`skinparam DefaultFontSize<<${tag}>> 23\n${signal}`)).tracks[0];
  assert.equal(read('Checked').signalStyle.text.size, 23);
  assert.equal(read('Checked').style?.text?.size, undefined);
  assert.equal(read('checked').signalStyle?.text?.size, undefined);
});

test('active Timing overflows fail and replaced or unconsumed settings warn', () => {
  const large = 'skinparam DefaultFontSize 2147483648';
  const active = compileText(large + '\n' + signal);
  assert.equal(active.ok, false);
  assert.deepEqual(active.diagnostics.at(-1).location, { line: 1, column: 1 });
  for (const lines of [[large, 'skinparam DefaultFontSize 23'], ['skinparam DefaultFontSize<<Other>> 2147483648']]) {
    const inactive = compileText([...lines, signal].join('\n'));
    assert.ok(inactive.ok);
    assert.match(inactive.diagnostics.at(-1).message, /unused or replaced.*text surface/);
  }
});

test('both drawing styles measure Timing body captions independently of the title', async () => {
  for (const renderer of rendererNames) {
    const drawing = await render(example, { renderer });
    const xml = new DOMParser().parseFromString(drawing.svg, 'image/svg+xml');
    const text = Array.from(xml.getElementsByTagName('text'));
    const size = caption => text.find(run => run.textContent === caption)?.getAttribute('font-size');
    for (const caption of ['Latch sensor', 'Inspection desk', 'Closed', 'verify hinge', 'send reading', 'open period', '4']) {
      assert.equal(size(caption), '23', `${renderer} ${caption}`);
    }
    assert.ok(size('Inspection timing') && size('Inspection timing') !== '23');
  }
});
