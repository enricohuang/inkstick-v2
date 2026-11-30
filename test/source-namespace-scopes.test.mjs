import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { compileText, render, rendererNames } from '@inkstick/core';

const example = readFileSync(new URL('../examples/source-namespace-scopes.ink', import.meta.url), 'utf8');

test('namespace aliases give descendants qualified paths and keep physical origins', () => {
  const result = compileText(example);
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  assert.equal(result.input.type, 'class');
  assert.deepEqual(result.input.nodes.map(({ id, kind, label, parent, qualifiedName }) =>
    [id, kind, label, parent, qualifiedName]), [
    ['Freight', 'package', 'Freight office', undefined, undefined],
    ['Intake', 'package', undefined, 'Freight', ['Freight', 'Intake']],
    ['Manifest', 'class', undefined, 'Intake', ['Freight', 'Intake', 'Manifest']],
    ['Gate', 'class', undefined, 'Intake', ['Freight', 'Intake', 'Gate']],
  ]);
  assert.deepEqual(result.sourceMap['nodes.0.label'], { line: 3, column: 11 });
  assert.deepEqual(result.sourceMap['nodes.2.qualifiedName'], { line: 5, column: 11 });
  assert.equal(result.input.edges[0].from, 'Manifest');
  assert.equal(result.input.edges[0].to, 'Gate');
});

test('namespace braces are structural, and member-body text stays literal', () => {
  const empty = compileText('NaMeSpAcE Vault {\n}');
  assert.ok(empty.ok, JSON.stringify(empty.diagnostics));
  assert.equal(empty.input.type, 'package');
  assert.ok(empty.input.nodes[0].container);
  const literal = compileText('class Form {\nnamespace Token\n}');
  assert.ok(literal.ok, JSON.stringify(literal.diagnostics));
  assert.deepEqual(literal.input.nodes[0].attributes, ['namespace Token']);
  for (const [input, line, column] of [
    ['namespace Vault', 1, 16],
    ['namespace Vault {}', 1, 17],
    ['namespace Vault as "Main vault" {\n}', 1, 11],
    ['namespace Vault {\n  component Dock\n}', 2, 3],
  ]) {
    const invalid = compileText(input);
    assert.equal(invalid.ok, false);
    assert.equal(invalid.diagnostics[0].code, 'text-syntax');
    assert.deepEqual(invalid.diagnostics[0].location, { line, column });
  }
});

for (const renderer of rendererNames) {
  test(renderer + ' draws explicit namespace and package frames around their members', async () => {
    const { svg, layout } = await render(example, { renderer });
    const captions = Array.from(new DOMParser().parseFromString(svg, 'image/svg+xml').getElementsByTagName('text'))
      .map(node => node.textContent);
    assert.ok(captions.includes('Freight office'));
    assert.ok(captions.includes('Manifest'));
    assert.deepEqual(layout.nodes.filter(({ node }) => node.parent === 'Intake').map(({ node }) => node.id).sort(),
      ['Gate', 'Manifest']);
  });
}
