import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { compileText, parseText, renderSvg, rendererNames, validate } from '@inkstick/core';

const sourceName = 'channels.ink';
const component = 'component Yard {\n  portin intake\n}\ncomponent Carrier\nCarrier --> intake';
const deployment = component.replaceAll('component', 'node');
const sheet = (style, diagram = component) => '<style>\n' + style + '\n</style>\n' + diagram;
const rules = model => (model.styleRules ?? []).filter(rule => rule.selector.target === 'port');
const caption = svg => Array.from(new DOMParser().parseFromString(svg, 'image/svg+xml').getElementsByTagName('g'))
  .find(group => group.getAttribute('data-port') === 'intake').getElementsByTagName('text')[0];

for (const renderer of rendererNames) test(`renders a scoped caption size, color and slant in ${renderer}`, async () => {
  const sample = sheet('componentDiagram { port { FontSize 24; FontColor #154b91; FontStyle italic } }');
  const row = caption(await renderSvg(sample, { renderer }));
  assert.equal(row.getAttribute('font-size'), '24');
  assert.equal(row.getAttribute('fill'), '#154b91');
  assert.match(row.getAttribute('transform'), /skewX\(-12\)/);
});

test('lowers independent declarations to source-ordered canonical port rules', () => {
  const model = parseText(sheet('port { FontSize 24; FontColor navy; FontStyle italic }'));
  assert.deepEqual(rules(model).map(rule => rule.style.text), [{ size: 24 }, { color: '#000080' }, { bold: false, italic: true }]);
  assert.ok(rules(model).every(rule => rule.selector.cascade === 'source-order'));
  assert.deepEqual(model.nodes[0].ports[0], { id: 'intake', side: 'west' });
});

test('inherits root, element and family rules in authored order', async () => {
  const style = 'root { FontSize 21 }\nelement { FontSize 22 }\ncomponentDiagram { FontSize 23 }\nport { FontSize 24 }';
  const model = parseText(sheet(style));
  assert.deepEqual(rules(model).map(rule => rule.style.text.size), [21, 22, 23, 23, 24]);
  assert.equal(caption(await renderSvg(model)).getAttribute('font-size'), '24');
});

test('allows later portable defaults to override an earlier explicit port role', async () => {
  const sample = sheet('port { FontSize 24 }\nroot { FontSize 21 }');
  assert.equal(caption(await renderSvg(sample)).getAttribute('font-size'), '21');
});

test('applies a Component family scope to Deployment ports', async () => {
  const sample = sheet('componentDiagram { element { port { FontSize 25 } } }', deployment);
  assert.equal(caption(await renderSvg(sample)).getAttribute('font-size'), '25');
});

test('retains a foreign diagram scope without changing the active caption', async () => {
  const sample = sheet('classDiagram { port { FontSize 25 } }');
  const model = parseText(sample);
  assert.deepEqual(rules(model).map(rule => rule.selector.diagram), ['class', 'package', 'profile', 'composite-structure']);
  assert.equal(caption(await renderSvg(sample)).getAttribute('font-size'), '13');
});

test('handles font resources before dropping port rules with no matching declarations', () => {
  const sample = sheet('port {\n  FontSize 24\n  FontName Local Face\n}', 'component Yard');
  const result = validate(sample, { sourceName });
  assert.equal(result.ok, true);
  assert.deepEqual(result.diagnostics.map(({ code, location }) => [code, location]), [
    ['font-fallback', { file: sourceName, line: 4, column: 1 }],
  ]);
  assert.deepEqual(rules(result.diagram), []);
  assert.deepEqual(result.diagram.fontAliases, { 'Local Face': 'diagram' });
});

test('keeps the physical declaration and value locations through normalization', () => {
  const result = compileText(sheet('port {\n   FontSize 22\n}'), { sourceName });
  assert.equal(result.ok, true);
  assert.deepEqual(result.sourceMap['styleRules.0.style.text'], { file: sourceName, line: 3, column: 1 });
  assert.deepEqual(result.sourceMap['styleRules.0.style.text.size'], { file: sourceName, line: 3, column: 13 });
});

test('preserves portable font fallback at the physical CSS declaration', () => {
  const result = validate(sheet('port { FontName Portable Port Face }'), { sourceName });
  assert.equal(result.ok, true);
  assert.deepEqual(result.diagram.fontAliases, { 'Portable Port Face': 'diagram' });
  assert.deepEqual(result.diagnostics.map(diagnostic => [diagnostic.code, diagnostic.location]), [
    ['font-fallback', { file: sourceName, line: 2, column: 7 }],
  ]);
});

test('preserves a located include stack for a compact port style', () => {
  const result = validate('!include port-style.css\n' + component, { sourceName, include: () => ({
    id: 'port-style.css', source: '<style>\nport { FontName Missing Face }\n</style>',
  }) });
  assert.equal(result.ok, true);
  const warning = result.diagnostics[0];
  assert.equal(warning.code, 'font-fallback');
  assert.equal(warning.location.file, 'port-style.css');
  assert.equal(warning.location.line, 2);
  assert.equal(warning.location.column, 7);
});

test('reports a located native wrapping and alignment no-op for a port caption', () => {
  const result = validate(sheet('port { MaximumWidth 60; HorizontalAlignment left }'), { sourceName });
  assert.equal(result.ok, true);
  assert.deepEqual(rules(result.diagram), []);
  assert.deepEqual(result.diagnostics.map(diagnostic => diagnostic.code), ['text-style-noop', 'text-style-noop']);
  assert.match(result.diagnostics[0].message, /wrapping/);
  assert.match(result.diagnostics[1].message, /alignment/);
});

test('uses native size normalization with one fallback warning', () => {
  const result = validate(sheet('port { FontSize unreadable }'), { sourceName });
  assert.equal(result.ok, true);
  assert.equal(rules(result.diagram)[0].style.text.size, 14);
  assert.deepEqual(result.diagnostics.map(diagnostic => diagnostic.code), ['text-style-noop']);
});

test('uses a later explicit size after an overflowing port declaration', async () => {
  const result = validate(sheet('port { FontSize 2147483648; FontSize 18 }'), { sourceName });
  assert.equal(result.ok, true);
  assert.match(result.diagnostics[0].message, /overflowing FontSize/);
  assert.equal(caption(await renderSvg(result.diagram)).getAttribute('font-size'), '18');
});

test('retains a bundled CSS FontName in the canonical style rule', () => {
  const result = parseText(sheet('port { FontName Monospaced }'));
  assert.deepEqual(rules(result)[0].style.text, { font: 'mono' });
  assert.equal(result.fontAliases, undefined);
});

test('runs the annotated Component port sample from the example directory', async () => {
  const input = await readFile(new URL('../examples/component-owned-ports.ink', import.meta.url), 'utf8');
  const row = caption(await renderSvg(input));
  assert.equal(row.textContent, 'Scan intake');
  assert.equal(row.getAttribute('font-size'), '23');
  assert.equal(row.getAttribute('fill'), '#245781');
});
