import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { compileText, extractDiagramMetadata, render, rendererNames } from '@inkstick/core';

const file = 'classifier-angles.ink';
const compile = source => compileText(source, { sourceName: file });
const origin = (line, column) => ({ file, line, column });
const tag = (group, setting = 'false', kind = 'class') => compile(`${kind} Register ${group}\nskinparam guillemet ${setting}`);
const example = await readFile(new URL('../examples/class-angle-padding-source.ink', import.meta.url), 'utf8');

function classifier(result, id = 'Register') {
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  return result.input.nodes.find(node => node.id === id);
}

test('a padded Class angle tag carries a raw display label and a selector name', () => {
  const result = tag('<< warehouse >>');
  assert.deepEqual(classifier(result).stereotypes, [{ name: 'warehouse', label: ' warehouse ' }]);
  assert.equal(classifier(result).stereotype, undefined);
});

test('a Class angle tag with two spaces preserves the full spelling', () => {
  assert.deepEqual(classifier(tag('<<  warehouse  >>')).stereotypes, [{ name: ' warehouse ', label: '  warehouse  ' }]);
});

test('an unpadded Class stereotype keeps its scalar representation in angle mode', () => {
  const result = tag('<<warehouse>>');
  assert.equal(classifier(result).stereotype, 'warehouse');
  assert.equal(classifier(result).stereotypes, undefined);
  assert.deepEqual(result.sourceMap['nodes.0.stereotype'], origin(1, 18));
});

test('the Class tag and its fields point at the physical non-padding content', () => {
  const source = '  class Register <<  warehouse  >>\nskinparam guillemet false';
  const result = compile(source);
  classifier(result);
  const at = origin(1, source.indexOf('warehouse') + 1);
  for (const path of ['nodes.0.stereotypes', 'nodes.0.stereotypes.0', 'nodes.0.stereotypes.0.name', 'nodes.0.stereotypes.0.label']) {
    assert.deepEqual(result.sourceMap[path], at, path);
  }
});

test('a compact Object uses the same raw angle spelling', () => {
  const result = tag('<< warehouse >>', 'false', 'object');
  assert.equal(result.input.type, 'object');
  assert.deepEqual(classifier(result).stereotypes, [{ name: 'warehouse', label: ' warehouse ' }]);
});

test('compact Interface captions use the final diagram delimiter setting', () => {
  const result = tag('<< warehouse >>', 'false', 'interface');
  assert.deepEqual(classifier(result).stereotypes, [{ name: 'warehouse', label: ' warehouse ' }]);
});

test('a later true setting keeps the legacy guillemet name and scalar origin', () => {
  const result = compile('skinparam guillemet false\nclass Register << receiver >>\nskinparam guillemet true');
  assert.equal(classifier(result).stereotype, 'receiver');
  assert.equal(classifier(result).stereotypes, undefined);
  assert.deepEqual(result.sourceMap['nodes.0.stereotype'], origin(2, 16));
});

test('a Class angle caption preserves its closing run as literal text', () => {
  const result = tag('<<  receiver  >>>>');
  assert.deepEqual(classifier(result).stereotypes, [{ name: ' receiver  >', label: '<<  receiver  >>>', delimiters: 'none' }]);
  assert.deepEqual(result.sourceMap['nodes.0.stereotypes.0.delimiters'], origin(1, 20));
});

test('angle expressions inside a structural tag keep their own delimiters', () => {
  const result = tag('<< level < threshold >>');
  assert.deepEqual(classifier(result).stereotypes, [{ name: 'level < threshold', label: '<< level < threshold >>', delimiters: 'none' }]);
});

test('a lone surplus closer follows the guillemet caption in a Class view', () => {
  const result = tag('<< receiver >>>', 'true');
  assert.deepEqual(classifier(result).stereotypes, [{ name: 'receiver >', label: '«receiver»>', delimiters: 'none' }]);
  assert.deepEqual(classifier(tag('<<>>>', 'true')).stereotypes, [{ name: '>', label: '<<>>>', delimiters: 'none' }]);
  assert.deepEqual(classifier(tag('<< >>>', 'true')).stereotypes, [{ name: '>', label: '« »>', delimiters: 'none' }]);
});

test('the same labeled closing angle is part of an Object tag name in guillemet mode', () => {
  const result = tag('<< receiver >>>', 'true', 'object');
  assert.equal(classifier(result).stereotype, 'receiver >');
});

test('a surplus closing angle is a visible caption when the group otherwise has no contents', () => {
  assert.deepEqual(classifier(tag('<<>>>')).stereotypes, [{ name: '>', label: '<<>>>', delimiters: 'none' }]);
  assert.equal(tag('<<>>').ok, false);
});

test('a spaces-only Class angle caption preserves every authored space', () => {
  assert.deepEqual(classifier(tag('<<  >>')).stereotypes, [{ name: '', label: '  ' }]);
});

test('neighboring labels and an empty group retain their authored order', () => {
  const result = tag('<<>> <<  floor >> <<receiver>>');
  assert.deepEqual(classifier(result).stereotypes, [{ name: '' }, { name: ' floor', label: '  floor ' }, 'receiver']);
});

test('the latest classifier labels own the angle caption and source locations', () => {
  const result = compile('class Register << first >>\n  class Register << last >>\nskinparam guillemet false');
  assert.deepEqual(classifier(result).stereotypes, [{ name: 'last', label: ' last ' }]);
  assert.deepEqual(result.sourceMap['nodes.0.stereotypes.0.label'], origin(2, 21));
});

test('source recovery keeps the authored spacing separate from the stereotype identity', async () => {
  const { svg } = await render(example, { metadata: true });
  const { model } = extractDiagramMetadata(svg);
  assert.deepEqual(model.nodes[0].stereotypes, [{ name: ' warehouse receiver ', label: '  warehouse receiver  ' }]);
});

for (const renderer of rendererNames) {
  test(`${renderer} renders the raw Class captions with both authored margins`, async () => {
    const { svg } = await render(example, { renderer });
    const document = new DOMParser().parseFromString(svg, 'image/svg+xml');
    const labels = Array.from(document.getElementsByTagName('text'), node => node.textContent);
    assert.ok(labels.includes('<<  warehouse receiver  >>'), labels);
    assert.ok(labels.includes('<< dispatch record >>'), labels);
    const longLabel = '  Step  '.repeat(14);
    const { layout } = await render({
      type: 'class', stereotypeDelimiters: 'angle',
      nodes: [{ kind: 'class', id: 'Register', stereotypes: [{ name: 'workflow', label: longLabel + '\n  checked ' }] }],
    }, { renderer });
    assert.deepEqual(layout.nodes[0].header.map(row => row.text), ['<<' + longLabel, '  checked >>', 'Register']);
  });
}
