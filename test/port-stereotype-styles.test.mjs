import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { compileText, renderSvg, rendererNames } from '@inkstick/core';

const stylesheet = (css, declarations = 'port p <<Routing>>') => `<style>\n${css}\n</style>\ncomponent Gate {\n${declarations}\n}\ncomponent Client\nClient --> p`;
const compile = (css, declarations) => compileText(stylesheet(css, declarations), { sourceName: 'styles.ink' });
const portRules = result => result.input?.styleRules?.filter(rule => rule.selector.target === 'port') ?? [];
const xml = svg => new DOMParser().parseFromString(svg, 'image/svg+xml');
const all = (node, kind) => Array.from(node.getElementsByTagName(kind));
const port = (doc, name) => all(doc, 'g').find(group => group.getAttribute('data-port') === name);
const painted = (group, field, color) => all(group, 'path').some(shape => shape.getAttribute(field) === color);
const specimen = await readFile(new URL('../examples/port-stereotype-styles.ink', import.meta.url), 'utf8');

for (const renderer of rendererNames) {
  test(`${renderer} applies the first listed matching stereotype for each tied property`, async () => {
    const doc = xml(await renderSvg(specimen, { renderer }));
    const receipt = port(doc, 'receipt'), notice = port(doc, 'notice');
    assert.ok(painted(receipt, 'fill', '#f6d9c4'));
    assert.ok(painted(receipt, 'stroke', '#923927'));
    assert.equal(all(receipt, 'text')[0].getAttribute('fill'), '#492e24');
    assert.ok(painted(notice, 'fill', '#dce8cd'));
    assert.ok(painted(notice, 'stroke', '#4b7131'));
    assert.equal(all(notice, 'text')[0].getAttribute('fill'), '#27460d');
  });

  test(`${renderer} retains complementary properties and lets explicit inline paint win`, async () => {
    const css = 'port { .Routing { LineColor #276a54 } .Reported { BackgroundColor pink; FontColor navy } }';
    const doc = xml(await renderSvg(stylesheet(css, 'port p <<Routing>><<Reported>> #gold'), { renderer }));
    const endpoint = port(doc, 'p');
    assert.ok(painted(endpoint, 'fill', '#ffd700'));
    assert.ok(painted(endpoint, 'stroke', '#276a54'));
    assert.equal(all(endpoint, 'text')[0].getAttribute('fill'), '#000080');
  });
}

test('records the literal stereotype selector, priority and source paints', () => {
  const result = compile('port { .Routing { BackgroundColor #badcfe; LineColor #123455; FontSize 18 } }');
  assert.ok(result.ok);
  const rules = portRules(result);
  assert.deepEqual(rules.map(rule => rule.style), [{ background: '#badcfe' }, { color: '#123455' }, { text: { size: 18 } }]);
  for (const { selector } of rules) assert.deepEqual(selector, {
    target: 'port', stereotype: 'Routing', cascade: 'source-order', stereotypePriority: 'first', excludeKinds: ['initial', 'final', 'choice'],
  });
});

test('normalizes inverted nesting without changing a matching stereotype', () => {
  const result = compile('root { .Routing { port { BackgroundColor pink } } }');
  assert.ok(result.ok);
  assert.equal(portRules(result)[0].selector.stereotype, 'Routing');
  assert.equal(portRules(result)[0].style.background, 'pink');
});

test('enables case folding for declared variants while preserving the authored key', async () => {
  const input = 'port p <<Routing>>\nport q <<ROUTING>>';
  const css = 'port { .Routing { BackgroundColor #abcdef } }';
  const result = compile(css, input);
  assert.ok(result.ok);
  assert.equal(portRules(result)[0].selector.stereotypeCase, 'insensitive');
  const doc = xml(await renderSvg(stylesheet(css, input)));
  assert.ok(painted(port(doc, 'p'), 'fill', '#abcdef'));
  assert.ok(painted(port(doc, 'q'), 'fill', '#abcdef'));
});

test('does not fold absent spellings and leaves exact case authored', () => {
  const result = compile('port { .Routing { BackgroundColor pink } .Other { BackgroundColor blue } }');
  assert.ok(result.ok);
  assert.deepEqual(portRules(result).map(rule => [rule.selector.stereotype, rule.selector.stereotypeCase]), [['Routing', undefined], ['Other', undefined]]);
});

test('resolves quoted blank keys separately from quoted padding', async () => {
  const css = 'port { "." { BackgroundColor #abcdef } ". " { LineColor #751322 } }';
  const result = compile(css, 'port p << >>');
  assert.ok(result.ok);
  assert.deepEqual(portRules(result).map(rule => rule.selector.stereotype), ['', ' ']);
  const doc = xml(await renderSvg(stylesheet(css, 'port p << >>')));
  assert.ok(painted(port(doc, 'p'), 'fill', '#abcdef'));
  assert.ok(!painted(port(doc, 'p'), 'stroke', '#751322'));
});

test('preserves padding at the end of a quoted stereotype key', async () => {
  const css = 'port { ".Routing " { LineColor #751322 } }';
  const result = compile(css);
  assert.ok(result.ok);
  assert.equal(portRules(result)[0].selector.stereotype, 'Routing ');
  const doc = xml(await renderSvg(stylesheet(css)));
  assert.ok(!painted(port(doc, 'p'), 'stroke', '#751322'));
});

test('expands comma alternatives in order and accepts a quoted alternative', () => {
  const result = compile('port { .Routing, ".In stock" { BackgroundColor pink } }');
  assert.ok(result.ok);
  assert.deepEqual(portRules(result).map(rule => rule.selector.stereotype), ['Routing', 'In stock']);
});

test('retains shared Component family selectors for both owning diagram types', () => {
  const result = compile('componentDiagram { port { .Routing { LineColor navy } } }');
  assert.ok(result.ok);
  assert.deepEqual(portRules(result).map(rule => [rule.selector.diagram, rule.selector.stereotype, rule.selector.excludeKinds]), [
    ['component', 'Routing', undefined], ['deployment', 'Routing', undefined],
  ]);
});

test('keeps matching nested alternatives and warns about crossed signatures', () => {
  const result = compile('port { .Routing, .Other { .Routing { BackgroundColor pink } } }');
  assert.ok(result.ok);
  assert.deepEqual(portRules(result).map(rule => rule.selector.stereotype), ['Routing']);
  assert.equal(result.diagnostics[0].message, 'Distinct nested stereotype scopes do not select a joint UML signature.');
  assert.equal(result.diagnostics[0].location.column, 37);
});

test('locates flat inactive selectors and retains nested angle-bearing keys', () => {
  const result = compile('port."<Routing>" { BackgroundColor pink }\nport { ".<Routing>" { LineColor navy } }', 'port p << <Routing> >>');
  assert.ok(result.ok);
  assert.equal(result.diagnostics[0].message, 'Style selector port.<Routing> has no implemented effect.');
  assert.equal(result.diagnostics[0].location.column, 19);
  assert.deepEqual(portRules(result).map(rule => rule.selector.stereotype), ['<Routing>']);
});

test('keeps scoped no-effect paint properties as diagnostics', () => {
  const result = compile('port { .Routing { LineThickness 5; Shadowing 4 } }');
  assert.ok(result.ok);
  assert.deepEqual(portRules(result), []);
  assert.deepEqual(result.diagnostics.map(row => [row.code, row.message]), [
    ['text-style-noop', 'Port LineThickness has no native effect.'],
    ['text-style-noop', 'Style port .Routing Shadowing has no native shadow effect.'],
  ]);
});

test('captures an uncaptured font reference on its physical scoped declaration', () => {
  const result = compile('port { .Routing { FontName MissingFace } }');
  assert.ok(result.ok);
  assert.equal(result.input.fontAliases.MissingFace, 'diagram');
  assert.equal(portRules(result)[0].style.text.font, 'MissingFace');
  assert.equal(result.diagnostics[0].code, 'font-fallback');
  assert.equal(result.diagnostics[0].location.column, 18);
});

test('an inactive triple group does not bind a nested CSS rule', async () => {
  const css = 'port { .Routing { LineColor #751322 } }';
  const input = 'port p <<<Routing>>>';
  const result = compile(css, input);
  assert.ok(result.ok);
  assert.equal(result.diagnostics[0].code, 'text-port-stereotype-noop');
  const doc = xml(await renderSvg(stylesheet(css, input)));
  assert.ok(!painted(port(doc, 'p'), 'stroke', '#751322'));
});

test('locates paint fields in the authored stereotype declaration', () => {
  const result = compile('port { .Routing {\n  BackgroundColor #abcdef\n} }');
  assert.ok(result.ok);
  assert.deepEqual(result.sourceMap['styleRules.0.style.background'], { file: 'styles.ink', line: 3, column: 1 });
});
