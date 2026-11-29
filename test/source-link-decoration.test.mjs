import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { compileText, parseText, render, rendererNames } from '@inkstick/core';

const sample = readFileSync(new URL('../examples/source-link-decoration.ink', import.meta.url), 'utf8');
const declaration = (width, dash, role = 'arrow') =>
  `<style>\n${role} { HyperlinkUnderlineThickness ${width}; HyperlinkUnderlineStyle ${dash} }\n</style>\n`;
const sequence = 'participant Desk\nparticipant Office\nDesk -> Office : [[https://example.org/receipt Inspect]]';

test('link decoration rules retain the physical positions of their source values', () => {
  const result = compileText(sample);
  assert.equal(result.ok, true, JSON.stringify(result.diagnostics));
  const index = result.input.styleRules.findIndex(rule => rule.selector.target === 'message' && rule.style.text?.hyperlinkDash);
  assert.ok(index >= 0);
  assert.deepEqual(result.input.styleRules[index].style.text.hyperlinkDash, [5, 2]);
  const location = result.sourceMap[`styleRules.${index}.style.text.hyperlinkDash`];
  const lines = sample.split('\n');
  assert.equal(lines[location.line - 1].slice(location.column - 1).trim(), '5-2');
});

test('compact decoration reports native compatibility fallbacks and unsupported values', () => {
  const fallback = compileText(declaration('invalid', 'dashed') + sequence);
  assert.equal(fallback.ok, true);
  assert.ok(fallback.diagnostics.some(d => d.location?.line === 2 && /native zero fallback/.test(d.message)));
  assert.ok(fallback.diagnostics.some(d => d.location?.line === 2 && /native solid fallback/.test(d.message)));
  const tooWide = compileText(declaration('21', '1-2') + sequence);
  assert.equal(tooWide.ok, false);
  assert.ok(tooWide.diagnostics.some(d => d.location?.line === 2 && d.code === 'text-unsupported'));
  const classifier = compileText(declaration(0, '2-3', 'class') + 'class "Depot [[https://example.org/receipt Inspect]]" as Depot');
  assert.equal(classifier.ok, true);
  assert.ok(classifier.diagnostics.some(d => d.location?.line === 2 && /no native underline effect/.test(d.message)));
  assert.equal(classifier.input.styleRules?.some(rule => rule.style.text?.hyperlinkUnderline === 0), undefined);
});

for (const renderer of rendererNames) {
  test(`${renderer} uses independent title and message link decorations`, async () => {
    const model = parseText(sample);
    const result = await render(model, { renderer });
    const root = new DOMParser().parseFromString(result.svg, 'image/svg+xml').documentElement;
    const decoration = href => {
      const anchor = Array.from(root.getElementsByTagName('a')).find(el => el.getAttribute('href') === href);
      const mark = anchor.getElementsByTagName('path').item(0);
      return [mark.getAttribute('stroke-width'), mark.getAttribute('stroke-dasharray')];
    };
    assert.deepEqual(decoration('https://example.org/depot'), ['1.5', '3 2']);
    assert.deepEqual(decoration('https://example.org/receipt'), ['3', '5 2']);
    const ordinary = await render(parseText(sample.replace(/^\s*HyperlinkUnderline.*\n/gm, '')), { renderer });
    assert.deepEqual([result.width, result.height], [ordinary.width, ordinary.height]);
  });
}
