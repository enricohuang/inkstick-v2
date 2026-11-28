import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { compileText, createMemoryIncludeResolver, parseDiagram, render, StyleRuleSchema, validate } from '@inkstick/core';

const title = 'title Release';
const annotation = (view, role) => Array.from(new DOMParser().parseFromString(view.svg, 'image/svg+xml').getElementsByTagName('g'))
  .find(node => node.getAttribute('data-document-block') === role);
const paths = (view, role) => Array.from(annotation(view, role).getElementsByTagName('path'));
const css = value => `<style>\n${value}\n</style>`;
const rule = (target, style, stereotype) => ({ selector: { target, cascade: 'source-order', ...(stereotype && { stereotype }) }, style });

test('Flat title shape keys produce separate background, color and width rules', async () => {
  const input = 'skinparam TitleBackgroundColor Gold\nskinparam titleBorderColor DarkGreen\nskinparam titleBorderThickness -2.5\n' + title;
  const model = parseDiagram(input);
  assert.deepEqual(model.styleRules, [rule('title-frame', { background: 'gold' }),
    rule('title-frame', { color: '#006400' }), rule('title-frame', { width: 2.5 })]);
  const view = await render(input);
  assert.equal(view.svg, (await render(model)).svg);
  assert.ok(paths(view, 'title').some(node => node.getAttribute('stroke') === '#006400' && node.getAttribute('stroke-width') === '2.5'));
  assert.equal(annotation(view, 'title').getElementsByTagName('text')[0].getAttribute('fill'), '#263449');
});

test('Legacy legend border and background gradients retain independent axes', () => {
  const input = 'skinparam legendBackgroundColor #red|white\nskinparam legendBorderColor #navy/white\nlegend Approved';
  const model = parseDiagram(input);
  assert.deepEqual(model.styleRules[0].style.background, { kind: 'linear-gradient', from: 'red', to: 'white', direction: 'horizontal' });
  assert.deepEqual(model.styleRules[1].style, {
    color: '#000080', strokeGradient: { kind: 'linear-gradient', from: 'navy', to: 'white', direction: 'diagonal-down' },
  });
});

test('Other legacy paint aliases retain the observed located no-ops', () => {
  const r = compileText(['skinparam headerBackgroundColor Gold', 'skinparam footerBorderColor Blue', 'skinparam captionBorderThickness 4',
    'skinparam titleLineColor Red', 'skinparam titleLineStyle dotted', 'skinparam legendColor Blue', title].join('\n'));
  assert.ok(r.ok);
  assert.equal(r.input.styleRules, undefined);
  assert.deepEqual(r.diagnostics.map(row => [row.code, row.location.line]), [1, 2, 3, 4, 5, 6].map(line => ['text-style-noop', line]));
});

test('Attached stereotypes remain explicit rules without qualifying metadata', async () => {
  const model = parseDiagram('skinparam titleBorderColor<<Ready>> DarkGreen\n' + title);
  assert.deepEqual(model.styleRules, [rule('title-frame', { color: '#006400' }, 'Ready')]);
  const view = await render(model);
  assert.equal(view.document.blocks[0].framed, false);
  assert.equal(StyleRuleSchema.safeParse({ selector: { target: 'page', stereotype: 'Ready' }, style: { background: 'gold' } }).success, false);
});

test('Legacy and CSS frame fields follow declaration order across both syntaxes', async () => {
  const input = ['skinparam titleBorderColor DarkGreen', css('title { LineColor Blue; }'), 'skinparam titleBorderColor DarkRed', title].join('\n');
  const model = parseDiagram(input);
  assert.deepEqual(model.styleRules.map(row => row.style.color), ['#006400', '#0000ff', '#8b0000']);
  for (const renderer of ['inkstick', 'excalidraw']) assert.ok(paths(await render(input, { renderer }), 'title')
    .some(node => node.getAttribute('stroke') === '#8b0000'));
});

test('Included legacy values retain physical locations and expansion traces', () => {
  const config = { sourceName: 'sheet.ink', include: createMemoryIncludeResolver({
    'legacy.ink': '  skinparam titleBorderThickness -2.5',
  }) };
  const r = compileText('!include legacy.ink\n' + title, config);
  assert.ok(r.ok);
  assert.deepEqual(r.sourceMap['styleRules.0.style.width'], {
    file: 'legacy.ink', line: 1, column: 34, expansionTrace: [{ file: 'sheet.ink', line: 1, column: 1 }],
  });
});

test('Unsupported legacy strokes and missing values use their own diagnostic classes', () => {
  for (const [prefix, code] of [['skinparam titleBorderColor #?black:white', 'text-unsupported'], ['skinparam legendBorderColor', 'text-syntax']]) {
    const result = validate(prefix + '\n' + title);
    assert.equal(result.ok, false);
    assert.equal(result.diagnostics[0].code, code);
    assert.equal(result.diagnostics[0].location.line, 1);
  }
});

test('The runnable legacy example combines an inherited frame with an explicit CSS dash', async () => {
  const source = await readFile(new URL('../examples/document-legacy-frame.ink', import.meta.url), 'utf8');
  for (const renderer of ['inkstick', 'excalidraw']) {
    const view = await render(source, { renderer });
    assert.ok(paths(view, 'title').some(node => node.getAttribute('stroke') === '#34566d'));
    assert.ok(paths(view, 'legend').some(node => node.getAttribute('stroke-dasharray') === '5 2'));
    assert.ok(paths(view, 'legend').some(node => node.getAttribute('fill').startsWith('url(')));
  }
});
