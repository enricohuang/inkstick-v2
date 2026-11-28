import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { compileText, renderSvg, rendererNames } from '@inkstick/core';

const graph = 'component Lane {\n  port ping\n  portin intake\n  portout dispatch\n}\ncomponent Dock\nDock --> intake';
const source = (css, body = graph) => `<style>\n${css}\n</style>\n${body}`;
const compile = (css, body) => compileText(source(css, body), { sourceName: 'sorting.ink' });
const paintRules = result => (result.input?.styleRules ?? []).filter(rule => rule.selector.target === 'port' && !('text' in rule.style));
const xml = svg => new DOMParser().parseFromString(svg, 'image/svg+xml');
const all = (element, tag) => Array.from(element.getElementsByTagName(tag));
const port = (doc, id) => all(doc, 'g').find(node => node.getAttribute('data-port') === id);
const paint = (doc, id, property, value) => all(port(doc, id), 'path')
  .some(path => value && path.getAttribute(property)?.toLowerCase() === value.toLowerCase());
const gradient = (from, to, direction = 'vertical') => ({ kind: 'linear-gradient', from, to, direction });

for (const renderer of rendererNames) {
  const draw = async css => xml(await renderSvg(source(css), { renderer }));
  test(`${renderer} applies explicit CSS paint to every declaration role`, async () => {
    const doc = await draw('port { BackgroundColor #E7B6D3; LineColor #5A207A; FontSize 19 }');
    for (const id of ['ping', 'intake', 'dispatch']) {
      assert.ok(paint(doc, id, 'fill', '#e7b6d3'));
      assert.ok(paint(doc, id, 'stroke', '#5a207a'));
      assert.equal(all(port(doc, id), 'text')[0].getAttribute('font-size'), '19');
    }
  });

  test(`${renderer} separates the gradient fill, gradient stroke and caption color`, async () => {
    const css = 'componentDiagram { port { BackgroundColor #fad5be|#abcdef; LineColor #16775e/#b45169; FontColor navy } }';
    const doc = await draw(css);
    const gradients = Object.fromEntries(all(doc, 'linearGradient').map(node => [
      all(node, 'stop').map(stop => stop.getAttribute('stop-color')).join(','), `url(#${node.getAttribute('id')})`,
    ]));
    assert.ok(paint(doc, 'intake', 'fill', gradients['#fad5be,#abcdef']));
    assert.ok(paint(doc, 'intake', 'stroke', gradients['#16775e,#b45169']));
    assert.equal(all(port(doc, 'intake'), 'text')[0].getAttribute('fill'), '#000080');
  });

  test(`${renderer} drops old gradients when later declarations select literal colors`, async () => {
    const doc = await draw('port { BackgroundColor #f0bd9d|#ece2bd; LineColor #1b6167-#a4217b }\nport { BackgroundColor transparent; LineColor #296557 }');
    assert.ok(paint(doc, 'intake', 'stroke', '#296557'));
    assert.ok(!all(port(doc, 'intake'), 'path').some(path => [path.getAttribute('fill'), path.getAttribute('stroke')].some(value => value?.startsWith('url('))));
  });
}

test('lowers family scopes and preserves authored hexadecimal color forms', () => {
  const result = compile('componentDiagram { port { BackgroundColor #E7B6D3; LineColor #F80 } }');
  assert.ok(result.ok);
  assert.deepEqual(paintRules(result).map(({ selector, style }) => [selector.diagram, selector.cascade, style]), [
    ['component', 'source-order', { background: '#E7B6D3' }],
    ['deployment', 'source-order', { background: '#E7B6D3' }],
    ['component', 'source-order', { color: '#FF8800' }],
    ['deployment', 'source-order', { color: '#FF8800' }],
  ]);
});

test('retains real gradient stops and emits an explicit stroke reset', () => {
  const result = compile('port { BackgroundColor #FAc5be-#abCdef; LineColor #16775e/#b45169; LineColor #235621 }');
  assert.ok(result.ok);
  assert.deepEqual(paintRules(result).map(rule => rule.style), [
    { background: gradient('#FAc5be', '#abCdef') },
    { color: '#16775e', strokeGradient: gradient('#16775e', '#b45169', 'diagonal-down') },
    { color: '#235621', strokeGradient: null },
  ]);
});

test('records declaration and gradient stop source origins', () => {
  const result = compile('port {\n  BackgroundColor #faded1-#abc123\n}');
  assert.ok(result.ok);
  assert.deepEqual(result.sourceMap['styleRules.0.style.background'], { file: 'sorting.ink', line: 3, column: 1 });
  assert.deepEqual(result.sourceMap['styleRules.0.style.background.to'], { file: 'sorting.ink', line: 3, column: 27 });
});

test('keeps include diagnostics at the authored CSS property', () => {
  const result = compileText('!include paints.ink\n' + graph, {
    sourceName: 'sorting.ink',
    include: () => ({ id: 'paints.ink', source: '<style>\nport { LineColor unknown }\n</style>' }),
  });
  assert.equal(result.ok, false);
  assert.deepEqual(result.diagnostics[0].location, {
    file: 'paints.ink', line: 2, column: 7, expansionTrace: [{ file: 'sorting.ink', line: 1, column: 1 }],
  });
  assert.equal(result.diagnostics[0].code, 'text-syntax');
});

test('warns at the native no-effect thickness and line-style declarations', () => {
  const result = compile('port {\n LineThickness 5\n LineStyle 2-4\n}');
  assert.ok(result.ok);
  assert.deepEqual(paintRules(result), []);
  assert.deepEqual(result.diagnostics.map(({ code, message, location }) => [code, message, location.line, location.column]), [
    ['text-style-noop', 'Port LineThickness has no native effect.', 3, 1],
    ['text-style-noop', 'Port LineStyle has no native effect.', 4, 1],
  ]);
});

test('keeps corners and shadows as located ignored port properties', () => {
  const result = compile('port { Shadowing 4; RoundCorner 3 }');
  assert.ok(result.ok);
  assert.deepEqual(paintRules(result), []);
  assert.deepEqual(result.diagnostics.map(({ code, message }) => [code, message]), [
    ['text-style-noop', 'Style port Shadowing has no native shadow effect.'],
    ['text-style-noop', 'Style port RoundCorner has no native corner effect.'],
  ]);
});

test('reports separate ignored portin and portout selectors', () => {
  const result = compile('portin { BackgroundColor pink }\nportout { LineColor navy }');
  assert.ok(result.ok);
  assert.deepEqual(paintRules(result), []);
  assert.deepEqual(result.diagnostics.map(({ message, location }) => [message, location.line, location.column]), [
    ['Style selector portin has no implemented effect.', 2, 9],
    ['Style selector portout has no implemented effect.', 3, 10],
  ]);
});

test('rejects invalid background colors and preserves the native white outline fallback', () => {
  const rejected = compile('port { BackgroundColor #ffffff-unknown }');
  assert.equal(rejected.ok, false);
  assert.equal(rejected.diagnostics[0].message, 'Unknown gradient color unknown.');
  assert.deepEqual(rejected.diagnostics[0].location, { file: 'sorting.ink', line: 2, column: 15 });
  const fallback = compile('port { LineColor #fafafa-unknown }');
  assert.ok(fallback.ok);
  assert.deepEqual(paintRules(fallback).map(rule => rule.style), [{ color: '#ffffff' }]);
  assert.equal(fallback.diagnostics[0].code, 'text-style-noop');
});

test('reports conditional outline rendering as unsupported at its declaration', () => {
  const result = compile('port { LineColor #?red:green }');
  assert.equal(result.ok, false);
  assert.equal(result.diagnostics[0].code, 'text-unsupported');
  assert.deepEqual(result.diagnostics[0].location, { file: 'sorting.ink', line: 2, column: 7 });
});

test('discards unused rules and runs the source example', async () => {
  const result = compile('port { LineColor green; BackgroundColor pink }', 'component Dock');
  assert.ok(result.ok);
  assert.deepEqual(paintRules(result), []);
  assert.deepEqual(result.diagnostics, []);
  const script = await readFile(new URL('../examples/compact-painted-ports.ink', import.meta.url), 'utf8');
  const doc = xml(await renderSvg(script));
  assert.ok(paint(doc, 'intake', 'stroke', '#704926'));
  assert.equal(all(port(doc, 'dispatch'), 'text')[0].textContent, 'Checked parcel');
});
