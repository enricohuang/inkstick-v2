import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, parseText, renderSvg, rendererNames, validate } from '@inkstick/core';

test('lowers one stereotype group to the legacy classifier label', () => {
  const { nodes: [node] } = parseText('class Register <<Tracked>>');
  assert.equal(node.stereotype, 'Tracked');
  assert.equal(node.stereotypes, undefined);
});

test('retains an alias and display caption beside an adjacent stereotype group', () => {
  const model = parseText('class "Dispatch register" as Register<<Tracked>>\nRegister --> Depot');
  assert.equal(model.nodes[0].label, 'Dispatch register');
  assert.equal(model.nodes[0].stereotype, 'Tracked');
  assert.equal(model.edges[0].from, 'Register');
});

test('retains source order and duplicates across adjacent stereotype groups', () => {
  const { nodes: [node] } = parseText('class Register <<Tracked>><<Custody>> <<Tracked>>');
  assert.deepEqual(node.stereotypes, ['Tracked', 'Custody', 'Tracked']);
  assert.equal(node.stereotype, undefined);
});

test('keeps commas and internal spaces as part of a single stereotype identity', () => {
  const { nodes: [node] } = parseText('class Register <<  Tracking, Archive  >>');
  assert.equal(node.stereotype, ' Tracking, Archive ');
});

test('retains a displayable empty group amid ordered labels', () => {
  const { nodes: [node] } = parseText('class Register <<Tracked>><<>>');
  assert.deepEqual(node.stereotypes, ['Tracked', { name: '', delimiters: 'angle' }]);
});

test('retains a space-only caption as an explicit presentation label', () => {
  const { nodes: [node] } = parseText('class Register << >>');
  assert.deepEqual(node.stereotypes, [{ name: '', label: ' ' }]);
});

test('keeps multiline and inline classifier members after the stereotype groups', () => {
  const model = parseText('class Register <<Tracked>> {\nroute: String\n}\nclass Depot <<Ready>> { bay: String }');
  assert.equal(model.nodes[0].stereotype, 'Tracked');
  assert.equal(model.nodes[1].stereotype, 'Ready');
  assert.ok(model.nodes[0].attributes[0]);
  assert.ok(model.nodes[1].attributes[0]);
});

test('retains an abstract Class alongside its display stereotype', () => {
  const { nodes: [node] } = parseText('abstract class Route <<Tracked>>');
  assert.equal(node.abstract, true);
  assert.equal(node.stereotype, 'Tracked');
});

test('uses the explicit Interface label in place of its default label', async () => {
  const svg = await renderSvg('interface Contract <<Remote>>');
  assert.match(svg, /«Remote»/);
  assert.doesNotMatch(svg, /«interface»/);
});

test('supports ordered classifier labels in Enumeration and DataType declarations', () => {
  const { nodes: [stage, batch] } = parseText('enum Stage <<Visible>><<Recorded>>\ndatatype Batch <<Identifier>>');
  assert.equal(stage.kind, 'enumeration');
  assert.deepEqual(stage.stereotypes, ['Visible', 'Recorded']);
  assert.equal(batch.kind, 'datatype');
  assert.equal(batch.stereotype, 'Identifier');
});

test('keeps Object name underlining separate from its displayed labels', async () => {
  const svg = await renderSvg('object Sample <<Recorded>>');
  assert.match(svg, /<text[^>]* text-decoration="underline"[^>]*>Sample<\/text>/);
  assert.doesNotMatch(svg, /<text[^>]* text-decoration="underline"[^>]*>«Recorded»<\/text>/);
});

test('replaces explicitly redeclared labels and retains them on an unqualified declaration', () => {
  const source = 'class Card <<First>><<Second>>\nclass Card <<Final>>\nclass Card';
  const compiled = compileText(source);
  assert.equal(compiled.ok, true);
  assert.equal(compiled.input.nodes[0].stereotype, 'Final');
  assert.equal(compiled.input.nodes[0].stereotypes, undefined);
  assert.equal(compiled.sourceMap['nodes.0.stereotype'].line, 2);
  assert.equal(compiled.sourceMap['nodes.0.stereotypes.0'], undefined);
});

test('locates each original group after a quoted classifier name', () => {
  const source = '  class "Route lookup" as Route <<First>><<Second>>';
  const compiled = compileText(source, { sourceName: 'lookup.ink' });
  assert.equal(compiled.ok, true);
  assert.deepEqual(compiled.sourceMap['nodes.0.stereotypes.0'], { file: 'lookup.ink', line: 1, column: source.indexOf('<<First') + 1 });
  assert.deepEqual(compiled.sourceMap['nodes.0.stereotypes.1'], { file: 'lookup.ink', line: 1, column: source.indexOf('<<Second') + 1 });
});

test('locates empty and unterminated single groups at their opening token', () => {
  for (const suffix of ['<<>>', '<<Unclosed']) {
    const result = validate('class Register ' + suffix, { sourceName: 'lookup.ink' });
    assert.equal(result.ok, false);
    assert.equal(result.diagnostics[0].code, 'text-syntax');
    assert.deepEqual(result.diagnostics[0].location, { file: 'lookup.ink', line: 1, column: 16 });
  }
});

test('distinguishes a separate selector-class group from an ordinary stereotype', () => {
  const result = validate('class Register <<<tracked>>>');
  assert.equal(result.ok, false);
  assert.equal(result.diagnostics[0].code, 'text-unsupported');
});

test('renders the packaged ordered label source with both drawing styles', async () => {
  const source = await readFile(new URL('../examples/classifier-labels.ink', import.meta.url), 'utf8');
  for (const renderer of rendererNames) {
    const svg = await renderSvg(source, { renderer });
    assert.match(svg, /«Tracked»[\s\S]*«Custody record»[\s\S]*Dispatch card/);
    assert.match(svg, /data-kind="realization" data-source-marker="none" data-target-marker="triangle"/);
  }
});
