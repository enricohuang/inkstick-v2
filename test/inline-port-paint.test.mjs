import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { compileText, renderSvg, rendererNames } from '@inkstick/core';

const source = body => `component Gate {\n${body}\n}\ncomponent Dock\nDock --> intake`;
const compile = body => compileText(source(body), { sourceName: 'sorting.ink' });
const firstPort = result => result.input.nodes[0].ports[0];
const gradient = (from, to, direction = 'horizontal') => ({ kind: 'linear-gradient', from, to, direction });
const all = (element, kind) => Array.from(element.getElementsByTagName(kind));
const node = (element, id) => all(element, 'g').find(group => group.getAttribute('data-port') === id);
const color = (group, attribute, expected) => all(group, 'path').some(shape => shape.getAttribute(attribute) === expected);

for (const renderer of rendererNames) {
  test(`${renderer} gives inline paint priority for each supplied field`, async () => {
    const specimen = await readFile(new URL('../examples/inline-painted-ports.ink', import.meta.url), 'utf8');
    const svg = await renderSvg(specimen, { renderer });
    const doc = new DOMParser().parseFromString(svg, 'image/svg+xml');
    const photo = node(doc, 'photo'), label = node(doc, 'label');
    assert.ok(color(photo, 'stroke', '#345e42'));
    const fill = all(doc, 'linearGradient').find(value => all(value, 'stop')[0]?.getAttribute('stop-color') === '#f6dcca');
    assert.ok(fill);
    assert.ok(color(photo, 'fill', `url(#${fill.getAttribute('id')})`));
    assert.ok(color(label, 'fill', '#ffe4e1'));
    assert.ok(color(label, 'stroke', '#000080'));
  });

  test(`${renderer} draws the fixed outline and caption despite inline dash and text modifiers`, async () => {
    const svg = await renderSvg(source('  portin intake #pink;line.dashed:blue;text:red'), { renderer });
    const group = node(new DOMParser().parseFromString(svg, 'image/svg+xml'), 'intake');
    const outline = all(group, 'path').find(shape => shape.getAttribute('stroke') === '#0000ff');
    assert.ok(outline);
    assert.equal(outline.getAttribute('stroke-dasharray'), null);
    assert.notEqual(all(group, 'text')[0].getAttribute('fill'), '#ff0000');
  });
}

test('accepts spaced and attached paint on bare, aliased and quoted port names', () => {
  const result = compile('  portin intake#pink\n  portout "Outgoing" as dispatch#faD5be\n  port "Packing desk"#lightblue');
  assert.ok(result.ok);
  assert.deepEqual(result.input.nodes[0].ports.map(port => [port.id, port.label, port.style.background]), [
    ['intake', undefined, 'pink'], ['dispatch', 'Outgoing', '#faD5be'], ['_text_port_1', 'Packing desk', 'lightblue'],
  ]);
});

test('keeps named bare fills and decodes named qualified gradient stops to literal hex', () => {
  const result = compile('  portin intake #pink|lightblue;line:green-red');
  assert.ok(result.ok);
  assert.deepEqual(firstPort(result).style, {
    background: gradient('pink', 'lightblue'), color: '#008000', strokeGradient: gradient('#008000', '#ff0000', 'vertical'),
  });
});

test('later qualified values replace backgrounds and gradient outlines within a declaration', () => {
  const result = compile('  portin intake #pink;back:transparent;line:red-blue;line:green');
  assert.ok(result.ok);
  assert.deepEqual(firstPort(result).style, { background: '#00000000', color: '#008000' });
});

test('reopening a port replaces inline paints and removes old locations', () => {
  const result = compile('  portin intake #pink;line:navy\n  portin intake #lightblue');
  assert.ok(result.ok);
  assert.deepEqual(firstPort(result).style, { background: 'lightblue' });
  assert.equal(result.sourceMap['nodes.0.ports.0.style.background'].line, 3);
  assert.equal(result.sourceMap['nodes.0.ports.0.style.color'], undefined);
  assert.equal(result.input.edges[0].to, 'Gate.intake');
});

test('a reopening without paint restores CSS paint defaults and removes inline fields', async () => {
  const body = '  portin intake #pink;line:navy\n  portin intake';
  const result = compile(body);
  assert.ok(result.ok);
  assert.equal(firstPort(result).style, undefined);
  assert.equal(result.sourceMap['nodes.0.ports.0.style.background'], undefined);
  const svg = await renderSvg('<style>\nport { BackgroundColor #fafafa; LineColor #345e42 }\n</style>\n' + source(body));
  const group = node(new DOMParser().parseFromString(svg, 'image/svg+xml'), 'intake');
  assert.ok(color(group, 'fill', '#fafafa'));
  assert.ok(color(group, 'stroke', '#345e42'));
});

test('records exact paint property origins on the canonical port', () => {
  const result = compile('  port p #pink;line:green');
  assert.ok(result.ok);
  assert.deepEqual(result.sourceMap['nodes.0.ports.0.style.background'], { line: 2, column: 11, file: 'sorting.ink' });
  assert.deepEqual(result.sourceMap['nodes.0.ports.0.style.color'], { line: 2, column: 21, file: 'sorting.ink' });
});

test('unknown qualified colors reset only their property with a located warning', () => {
  const result = compile('  port p #pink;line:blue;line:unknown');
  assert.ok(result.ok);
  assert.deepEqual(firstPort(result).style, { background: 'pink' });
  assert.equal(result.diagnostics[0].code, 'text-port-paint-noop');
  assert.equal(result.diagnostics[0].location.column, 31);
  assert.match(result.diagnostics[0].message, /resets this paint property/);
});

test('warns at the text color and line modifier without setting presentation fields', () => {
  const result = compile('  port p #pink;line.bold;text:blue');
  assert.ok(result.ok);
  assert.deepEqual(firstPort(result).style, { background: 'pink' });
  assert.deepEqual(result.diagnostics.map(({ message, code, location }) => [message, code, location.column]), [
    ['Inline port line modifiers have no native effect.', 'text-port-paint-noop', 16],
    ['Inline port text paint has no native effect.', 'text-port-paint-noop', 31],
  ]);
});

test('refuses an unimplemented simple fill at the start of the color token', () => {
  const result = compile('  port p #xyz');
  assert.equal(result.ok, false);
  assert.equal(result.diagnostics[0].code, 'text-unsupported');
  assert.equal(result.diagnostics[0].location.column, 10);
});

test('refuses duplicate hash syntax inside an inline gradient', () => {
  const result = compile('  port p #ffdddd|#ddeeff');
  assert.equal(result.ok, false);
  assert.equal(result.diagnostics[0].code, 'text-syntax');
  assert.equal(result.diagnostics[0].location.column, 18);
});

test('refuses an empty paint clause and metadata placed after paint', () => {
  const empty = compile('  port p #pink;;line:red');
  assert.equal(empty.ok, false);
  assert.equal(empty.diagnostics[0].message, 'Inline paint has an empty clause.');
  const metadata = compile('  port p #pink $routing');
  assert.equal(metadata.ok, false);
  assert.equal(metadata.diagnostics[0].message, 'Unexpected text "$routing".');
  assert.equal(metadata.diagnostics[0].location.column, 16);
});

test('distinguishes a second hash on a qualified color from a lone hash', () => {
  const qualified = compile('  port p #line:#623a83');
  assert.equal(qualified.ok, false);
  assert.equal(qualified.diagnostics[0].message, 'Malformed inline node color.');
  assert.equal(qualified.diagnostics[0].location.column, 16);
  const unlabeled = compile('  port p #');
  assert.equal(unlabeled.ok, false);
  assert.equal(unlabeled.diagnostics[0].message, 'Expected a node paint expression after #.');
  assert.equal(unlabeled.diagnostics[0].location.column, 10);
});
