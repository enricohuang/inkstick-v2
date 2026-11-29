import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, parseText, render, rendererNames } from '@inkstick/core';

const source = await readFile(new URL('../examples/source-link-colors.ink', import.meta.url), 'utf8');

function linkedText(svg, href) {
  const links = [...svg.matchAll(/<a\b([^>]*?)>([\s\S]*?)<\/a>/g)];
  return links.find((match) => match[1].includes('href="' + href + '"') && /<text\b/.test(match[2]))?.[2];
}

test('compact link palettes retain their ordinary and dark text rules and origins', () => {
  const result = compileText(source);
  assert.equal(result.ok, true, JSON.stringify(result.diagnostics));
  const rules = result.input.styleRules;
  const index = rules.findIndex(rule => rule.colorScheme === 'dark' && rule.style.text?.hyperlinkColor);
  assert.ok(index >= 0);
  assert.equal(rules[index].style.text.hyperlinkColor, '#bf4a70');
  assert.equal(result.sourceMap['styleRules.' + index + '.style.text.hyperlinkColor'].line, 10);
  assert.ok(rules.some(rule => rule.style.text?.color === '#2d5246'));
  assert.equal(result.input.linkOptions, undefined);
});

test('unqualified skin and CSS hyperlink colors use their actual source order', async () => {
  const body = 'class Desk {\n guide = [[https://example.test/permit Read permit]]\n}';
  const css = '<style>\nelement { HyperlinkColor #2b5385 }\n</style>';
  const skin = 'skinparam hyperlinkColor #d1386c';
  const options = { metadata: false };
  for (const [prefix, color] of [[css + '\n' + skin, '#d1386c'], [skin + '\n' + css, '#2b5385']]) {
    const { svg } = await render(parseText(prefix + '\n' + body), options);
    assert.ok(linkedText(svg, 'https://example.test/permit')?.includes('fill="' + color + '"'));
  }
});

for (const renderer of rendererNames) {
  test(`${renderer} paints source links by scheme and preserves a later arrow role`, async () => {
    const model = parseText(source);
    const options = { renderer, metadata: false };
    const day = await render(model, options);
    const night = await render({ ...model, colorScheme: 'dark' }, options);
    assert.match(linkedText(day.svg, 'https://example.test/permit'), /fill="#2b5385"/);
    assert.match(linkedText(night.svg, 'https://example.test/permit'), /fill="#bf4a70"/);
    for (const { svg } of [day, night]) assert.match(linkedText(svg, 'https://example.test/audit'), /fill="#853621"/);
    assert.deepEqual(day.layout.edges[0].points, night.layout.edges[0].points);
  });
}
