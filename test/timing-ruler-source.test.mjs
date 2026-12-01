import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { compileText, parseText, render, rendererNames, textCapabilities } from '@inkstick/core';

const source = await readFile(new URL('../examples/timing-ruler-source.ink', import.meta.url), 'utf8');
const model = parseText(source);
const withCss = body => `<style>\n${body}\n</style>\nrobust Gate\n@0\nGate is Open\n@10\nGate is Closed\n@20`;

test('compact ruler declarations use the canonical scope, style and source locations', () => {
  const result = compileText(source);
  assert.equal(result.ok, true);
  assert.deepEqual(model.styleRules.map(rule => rule.selector.target), Array(5).fill('timeline'));
  assert.ok(model.styleRules.every(rule => rule.selector.diagram === 'timing'));
  assert.deepEqual(model.styleRules.map(rule => rule.style.dash).filter(Boolean), [[8, 3]]);
  assert.equal(result.sourceMap['styleRules.2.style.dash'].line, 7);
  assert.deepEqual(result.sourceMap['styleRules.4.style.text.size'], { line: 9, column: 14 });
  assert.ok(textCapabilities.timingRuler.canonical.includes('timeAxisStyle'));
});

for (const renderer of rendererNames) test(`compact Timing style paints the ruler in ${renderer}`, async () => {
  const { svg, layout } = await render(model, { renderer });
  const xml = new DOMParser().parseFromString(svg, 'image/svg+xml');
  const ruler = Array.from(xml.getElementsByTagName('g')).find(group => group.hasAttribute('data-timing-ruler'));
  const strokes = Array.from(ruler.getElementsByTagName('path'));
  assert.ok(strokes.length > 0 && strokes.every(path => path.getAttribute('stroke') === '#174573' && path.getAttribute('stroke-dasharray') === '8 3'));
  assert.equal(layout.axis.strokeWidth, 4);
  assert.deepEqual(layout.ticks.map(tick => tick.at), [0, 4, 12]);
  assert.deepEqual(layout.tracks[0].intervals.map(span => span.from), [0, 4]);
});

test('source ruler style preserves located native fallbacks and refuses nonfinite strokes', async () => {
  const fallback = compileText(withCss('timeline { LineColor navy-olive; LineStyle dashed; BackgroundColor wheat; }'));
  assert.equal(fallback.ok, true);
  assert.equal(fallback.diagnostics.length, 2);
  assert.ok(fallback.diagnostics.every(diagnostic => diagnostic.location.line === 2 && diagnostic.hint));
  const painted = await render(parseText(withCss('timeline { LineColor navy-olive; LineStyle dashed; }')));
  assert.equal(painted.layout.axis.style.color, '#000080');
  assert.equal(painted.layout.axis.style.line, 'solid');
  const bad = compileText(withCss('timeline { LineThickness Infinity; }'));
  assert.equal(bad.ok, false);
  assert.equal(bad.diagnostics[0].code, 'text-unsupported');
  assert.equal(bad.diagnostics[0].location.line, 2);
  assert.match(bad.diagnostics[0].hint, /finite/);
});
