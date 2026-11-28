import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { compileText, createMemoryIncludeResolver, parseDiagram, render, validate } from '@inkstick/core';

const stylesheet = value => `<style>\n${value}\n</style>\n`;
const rule = (target, style, diagram) => ({ selector: { target, cascade: 'source-order', ...(diagram && { diagram }) }, style });
const tags = (root, name) => Array.from(root.getElementsByTagName(name));
const shape = (view, role) => tags(new DOMParser().parseFromString(view.svg, 'image/svg+xml'), 'g')
  .find(node => node.getAttribute('data-document-block') === role);
const paths = (view, role) => tags(shape(view, role), 'path');

test('Compact title frames lower literal paint separately in authored order', async () => {
  const input = stylesheet('title { BackgroundColor LightBlue; LineColor DarkBlue; LineThickness 3; }') + 'title Review';
  const model = parseDiagram(input);
  assert.deepEqual(model.styleRules, [
    rule('title-frame', { background: 'lightblue' }), rule('title-frame', { color: '#00008b' }), rule('title-frame', { width: 3 }),
  ]);
  const view = await render(input);
  assert.equal(view.svg, (await render(model)).svg);
  assert.equal(tags(shape(view, 'title'), 'text')[0].getAttribute('fill'), '#263449');
  assert.ok(paths(view, 'title').some(node => node.getAttribute('stroke-width') === '3' && node.getAttribute('stroke') === '#00008b'));
});

test('Gradients preserve their stop directions and a later ordinary stroke clears the gradient', async () => {
  const input = stylesheet('legend { BackgroundColor red|white; LineColor #red/blue; LineColor DarkGreen; }') + 'legend Review';
  const model = parseDiagram(input);
  assert.deepEqual(model.styleRules[0].style.background, { kind: 'linear-gradient', from: 'red', to: 'white', direction: 'horizontal' });
  assert.deepEqual(model.styleRules[1].style.strokeGradient, { kind: 'linear-gradient', from: 'red', to: 'blue', direction: 'diagonal-down' });
  assert.deepEqual(model.styleRules[2].style, { color: '#006400', strokeGradient: null });
  const legend = paths(await render(input), 'legend');
  assert.ok(legend.some(node => node.getAttribute('fill').startsWith('url(')));
  assert.ok(legend.some(node => node.getAttribute('stroke') === '#006400'));
  assert.ok(legend.every(node => !node.getAttribute('stroke')?.startsWith('url(')));
});

test('Numeric lengths retain the native dash pair and warn on a longer source pattern', async () => {
  const input = stylesheet('legend { LineColor blue; LineStyle 6-2-9; LineThickness -1.5; }') + 'legend Review';
  const result = compileText(input);
  assert.ok(result.ok);
  assert.deepEqual(result.input.styleRules.map(row => row.style), [{ color: '#0000ff' }, { dash: [6, 2] }, { width: 1.5 }]);
  assert.equal(result.diagnostics[0].location.column, 26);
  assert.match(result.diagnostics[0].message, /first two numeric lengths/);
  const drawn = paths(await render(input), 'legend').find(node => node.getAttribute('stroke') === '#0000ff');
  assert.equal(drawn.getAttribute('stroke-dasharray'), '6 2');
  assert.equal(drawn.getAttribute('stroke-width'), '1.5');
});

test('Malformed paints and native non-renderable strokes retain distinct located diagnostics', () => {
  for (const [key, value, code] of [
    ['BackgroundColor', 'absent-color', 'text-syntax'], ['LineColor', '#?black:white', 'text-unsupported'],
    ['LineStyle', 'Infinity', 'text-unsupported'], ['LineThickness', 'NaN', 'text-unsupported'],
  ]) {
    const result = validate(stylesheet(`legend { ${key} ${value} }`) + 'legend Review', { sourceName: 'sheet.ink' });
    assert.equal(result.ok, false);
    assert.equal(result.diagnostics[0].code, code);
    assert.equal(result.diagnostics[0].location.line, 2);
    assert.equal(result.diagnostics[0].location.file, 'sheet.ink');
    assert.ok(result.diagnostics[0].hint);
  }
});

test('Family-scoped legend paint never selects a page or a different family', async () => {
  const css = stylesheet('classDiagram { legend { BackgroundColor Gold; } title { BackgroundColor Red; } }');
  const compiled = compileText(css + 'title Review\nlegend Draft');
  assert.ok(compiled.ok);
  assert.deepEqual(compiled.input.styleRules, ['class', 'package', 'profile', 'composite-structure'].map(type =>
    rule('legend-frame', { background: 'gold' }, type)));
  assert.equal(compiled.diagnostics[0].code, 'text-style-noop');
  const view = await render(css + 'Source -> Target: Track\nlegend Draft');
  assert.ok(paths(view, 'legend').every(node => node.getAttribute('fill') !== '#ffd700'));
});

test('Nested root and case-insensitive colon aliases keep independent frame fields', () => {
  const input = stylesheet('root { Title { backgroundcolor: gold; bordercolor: darkgreen; borderthickness: 4; } }') + 'title Review';
  assert.deepEqual(parseDiagram(input).styleRules, [
    rule('title-frame', { background: 'gold' }), rule('title-frame', { color: '#006400' }), rule('title-frame', { width: 4 }),
  ]);
});

test('Imported declarations preserve their physical selector, color, and gradient stop origins', () => {
  const options = { sourceName: 'sheet.ink', include: createMemoryIncludeResolver({
    'paper.ink': stylesheet('  legend { LineColor #red/blue; }'),
  }) };
  const result = compileText('!include paper.ink\nlegend Review', options);
  assert.ok(result.ok);
  const origin = column => ({ file: 'paper.ink', line: 2, column, expansionTrace: [{ file: 'sheet.ink', line: 1, column: 1 }] });
  assert.deepEqual(result.sourceMap['styleRules.0'], origin(12));
  assert.deepEqual(result.sourceMap['styleRules.0.style.strokeGradient.from'], origin(23));
  assert.deepEqual(result.sourceMap['styleRules.0.style.strokeGradient.to'], origin(27));
});

test('The same compact example renders both independently scoped frame treatments', async () => {
  const input = await readFile(new URL('../examples/document-frames-source.ink', import.meta.url), 'utf8');
  for (const renderer of ['inkstick', 'excalidraw']) {
    const view = await render(input, { renderer });
    assert.ok(paths(view, 'title').some(node => node.getAttribute('stroke') === '#34566d'));
    assert.ok(paths(view, 'legend').some(node => node.getAttribute('stroke-dasharray') === '6 2'));
  }
});
