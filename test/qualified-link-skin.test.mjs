import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { compileText, parseText, render, rendererNames } from '@inkstick/core';

const sample = readFileSync(new URL('../examples/qualified-link-skin.ink', import.meta.url), 'utf8');
function linkPaint(svg, href) {
  const root = new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement;
  const anchor = Array.from(root.getElementsByTagName('a')).find(el =>
    el.getAttribute('href') === href && el.getElementsByTagName('text').length);
  assert.ok(anchor, href);
  return {
    fill: anchor.getElementsByTagName('text').item(0).getAttribute('fill'),
    widths: Array.from(anchor.getElementsByTagName('path')).map(path => Number(path.getAttribute('stroke-width') || 1)),
  };
}

test('nested legacy decorations keep the qualifier and its value source span', () => {
  const source = 'skinparam {\n  hyperlinkUnderline<< Review >> 2.5\n}\nclass Intake <<Review>>';
  const result = compileText(source);
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  const index = result.input.styleRules.findIndex(rule => rule.style.text?.hyperlinkUnderline === 2.5);
  const { selector } = result.input.styleRules[index];
  assert.equal(selector.stereotype, 'Review');
  assert.equal(selector.stereotypeCase, 'insensitive');
  const at = result.sourceMap[`styleRules.${index}.style.text.hyperlinkUnderline`];
  assert.equal(source.split('\n')[at.line - 1].slice(at.column - 1), '2.5');
  assert.equal(result.input.linkOptions, undefined);
});

for (const renderer of rendererNames) {
  test(`${renderer} selects legacy link paint for a matching classifier after later ordinary settings`, async () => {
    const { svg } = await render(parseText(sample), { renderer });
    assert.deepEqual(linkPaint(svg, 'https://example.org/intake'), { fill: '#9d3c67', widths: [] });
    assert.deepEqual(linkPaint(svg, 'https://example.org/register'), { fill: '#9d3c67', widths: [] });
    assert.deepEqual(linkPaint(svg, 'https://example.org/dispatch'), { fill: '#256050', widths: [2] });
  });

  test(`${renderer} preserves an instance underline when qualified link decoration is cleared`, async () => {
    const source = 'skinparam hyperlinkColor<<review>> #9d3c67\nskinparam hyperlinkUnderline<<review>> false\n' +
      'object "[[https://example.org/intake Active intake]]" as Intake <<Review>>';
    const { svg } = await render(parseText(source), { renderer });
    assert.deepEqual(linkPaint(svg, 'https://example.org/intake'), { fill: '#9d3c67', widths: [1] });
  });
}
