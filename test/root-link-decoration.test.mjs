import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { compileText, parseText, render, rendererNames } from '@inkstick/core';

const sample = readFileSync(new URL('../examples/root-link-decoration.ink', import.meta.url), 'utf8');
const declaration = selector => `<style>\n${selector} { HyperlinkUnderlineThickness 0 }\n</style>\n`;
const heading = 'title [[https://example.org/review Dispatch review]]\nclass "[[https://example.org/gate Gate checklist]]" as Gate';

function linkDecoration(svg, href) {
  const root = new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement;
  const anchor = Array.from(root.getElementsByTagName('a')).find(el => el.getAttribute('href') === href);
  assert.ok(anchor, href);
  return Array.from(anchor.getElementsByTagName('path')).map(path => [
    path.getAttribute('stroke-width'), path.getAttribute('stroke-dasharray'),
  ]);
}

test('later global underline widths keep the source span of the overriding skin parameter', () => {
  const result = compileText(sample);
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  const index = result.input.styleRules.findIndex(rule => rule.selector.target === 'title' && rule.style.text?.hyperlinkUnderline === 2);
  assert.ok(index >= 0);
  const at = result.sourceMap[`styleRules.${index}.style.text.hyperlinkUnderline`];
  assert.equal(sample.split('\n')[at.line - 1].slice(at.column - 1), '2');
  assert.ok(result.input.styleRules.some(rule => rule.selector.target === 'message' && rule.style.text?.hyperlinkDash?.[0] === 4));
});

for (const renderer of rendererNames) {
  test(`${renderer} applies explicit root and element styles to their inherited captions`, async () => {
    const options = { renderer };
    const root = await render(parseText(declaration('root') + heading), options);
    assert.deepEqual(linkDecoration(root.svg, 'https://example.org/review'), []);
    assert.deepEqual(linkDecoration(root.svg, 'https://example.org/gate'), [['1', null]]);
    const element = await render(parseText(declaration('element') + heading), options);
    assert.deepEqual(linkDecoration(element.svg, 'https://example.org/review'), [['1', null]]);
    const laterSkin = await render(parseText(sample), options);
    assert.deepEqual(linkDecoration(laterSkin.svg, 'https://example.org/review'), [['2', null]]);
    assert.deepEqual(linkDecoration(laterSkin.svg, 'https://example.org/receipt'), [['2', '4 2']]);
    const earlierSkin = await render(parseText(sample.replace('skinparam hyperlinkUnderline 2\n', '')
      .replace('@startuml\n', '@startuml\nskinparam hyperlinkUnderline 2\n')), options);
    assert.deepEqual(linkDecoration(earlierSkin.svg, 'https://example.org/review'), []);
    assert.deepEqual(linkDecoration(earlierSkin.svg, 'https://example.org/receipt'), []);
  });
}
