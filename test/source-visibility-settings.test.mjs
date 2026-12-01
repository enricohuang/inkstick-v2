import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { compileText, createMemoryIncludeResolver, parseText, render, rendererNames } from '@inkstick/core';

const fixture = await readFile(new URL('../examples/member-visibility-source.ink', import.meta.url), 'utf8');
const body = '\nclass Counter {\n + record : String\n}';

test('compact visibility role paint applies to members and filled relationship captions', async () => {
  const model = parseText(fixture);
  assert.equal(model.visibilityIcons.size, 18);
  assert.deepEqual(model.styleRules.map(rule => rule.selector.target), ['visibility-icon', 'visibility-icon', 'visibility-icon']);
  for (const renderer of rendererNames) {
    const { layout } = await render(model, { renderer });
    const { compartments } = layout.nodes.find(({ node }) => node.id === 'Counter');
    const [field, method, protectedMethod] = compartments.flat().map(row => row.glyph);
    assert.equal(field.style.color, '#000080');
    assert.equal(field.style.fill, 'none');
    assert.equal(method.style.background, 'lightblue');
    assert.equal(protectedMethod.style.color, '#228b22');
    const relationship = layout.edges[0].labels[0].rows[0].glyph;
    assert.equal(relationship.style.background, 'lightblue');
    assert.equal(relationship.envelope, 19);
  }
});

test('the last unqualified value supplies the size with a physical origin', () => {
  const source = 'skinparam ClassAttributeIconSize 2147483648\n!include settings.ink' + body;
  const value = '  ClassAttributeIconSize 0';
  const compiled = compileText(source, { sourceName: 'main.ink',
    include: createMemoryIncludeResolver({ 'settings.ink': 'skinparam {\n' + value + '\n}' }) });
  assert.ok(compiled.ok, JSON.stringify(compiled.diagnostics));
  assert.equal(compiled.input.visibilityIcons.size, 0);
  assert.deepEqual(compiled.sourceMap['visibilityIcons.size'], { file: 'settings.ink', line: 2, column: value.indexOf('0') + 1,
    expansionTrace: [{ file: 'main.ink', line: 2, column: 1 }] });
});

test('fallback, disallowed scope and effective overflow produce actionable diagnostics', () => {
  const fallback = compileText('skinparam ClassAttributeIconSize -1' + body);
  assert.equal(fallback.input.visibilityIcons.size, 10);
  assert.equal(fallback.diagnostics[0].code, 'text-style-noop');
  const overflow = compileText('skinparam ClassAttributeIconSize 2147483648' + body);
  assert.equal(overflow.ok, false);
  const error = overflow.diagnostics[0];
  assert.equal(error.code, 'text-unsupported');
  assert.deepEqual(error.location, { line: 1, column: 34 });
  assert.match(error.hint, /unsigned integer/);
  const scoped = compileText('<style>\nclassDiagram { visibilityIcon { LineColor Navy } }\n</style>' + body);
  assert.equal(scoped.input.styleRules, undefined);
  assert.equal(scoped.diagnostics[0].code, 'text-style-noop');
});
