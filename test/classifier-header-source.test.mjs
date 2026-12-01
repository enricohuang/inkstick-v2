import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, render, rendererNames } from '@inkstick/core';

const fixture = await readFile(new URL('../examples/classifier-header-source.ink', import.meta.url), 'utf8');

for (const renderer of rendererNames) test(renderer + ' paints the compact classifier header and body independently', async () => {
  const result = compileText(fixture);
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  assert.deepEqual(result.diagnostics, []);
  const path = result.input.styleRules.findIndex(rule => rule.selector.target === 'node-header-fill' && rule.selector.kind === 'class');
  assert.ok(path >= 0);
  assert.equal(result.sourceMap['styleRules.' + path + '.style.background'].line, 6);
  const { layout, svg } = await render(fixture, { renderer });
  assert.deepEqual(layout.nodes[0].node.headerFillStyle, { background: 'lightblue' });
  assert.equal(layout.nodes[0].node.style.background, 'lightyellow');
  assert.match(svg, /fill="#8b0000"[^>]*>Transfer receipt<\/text>/);
  assert.match(svg, /data-header-fill="Receipt"/);
  assert.match(svg, />Dispatch documentation<\/text>/);
});

test('source order lets later body paint replace an earlier header default', async () => {
  const input = '<style>\nheader { BackgroundColor LightBlue }\nclass { BackgroundColor Wheat }\n</style>\nclass Receipt';
  const compiled = compileText(input);
  assert.ok(compiled.ok);
  assert.deepEqual(compiled.diagnostics, []);
  const { layout, svg } = await render(input);
  assert.equal(layout.nodes[0].node.headerFillStyle.background, 'wheat');
  assert.doesNotMatch(svg, /data-header-fill="Receipt"/);
});

test('a scoped class header does not select document text in its family', () => {
  const input = '<style>\nclassDiagram { header { FontColor DarkGreen } }\n</style>\nheader Dispatch review\nclass Receipt';
  const result = compileText(input);
  assert.ok(result.ok);
  assert.deepEqual(result.diagnostics, []);
  assert.ok(result.input.styleRules.some(rule => rule.selector.target === 'node-header' && rule.selector.diagram === 'class'));
  assert.ok(result.input.styleRules.every(rule => rule.selector.target !== 'header'));
});
