import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { diagram, exportXmi, InterfaceSymbolsSchema, render, rendererNames, validateModel } from '@inkstick/core';

const example = JSON.parse(await readFile(new URL('../examples/compact-interface-views.json', import.meta.url), 'utf8'));

for (const renderer of rendererNames) {
  test(`${renderer} cuts the shaft around source, middle and target interface symbols`, async () => {
    const result = await render(example, { renderer, metadata: false });
    const document = new DOMParser().parseFromString(result.svg, 'image/svg+xml');
    const groups = Array.from(document.getElementsByTagName('g'));
    const glyphs = groups.filter(group => group.hasAttribute('data-interface-position'));
    assert.deepEqual(glyphs.map(group => [
      group.getAttribute('data-interface-position'), group.getAttribute('data-interface-kind'), group.getElementsByTagName('path').length,
    ]), [
      ['source', 'provided', 2], ['target', 'required', 1], ['middle', 'assembly-both', 4],
      ['source', 'assembly', 3], ['middle', 'provided', 2], ['target', 'assembly', 3],
    ]);
    assert.deepEqual(glyphs.map(group => group.getAttribute('data-interface-edge')),
      ['receive', 'receive', 'register', 'file', 'file', 'file']);
    const stems = id => groups.find(group => group.getAttribute('data-edge') === id).getElementsByTagName('path').length;
    assert.deepEqual(['receive', 'register', 'file'].map(stems), [3, 2, 4]);
    const placed = result.layout.interfaceGlyphs.filter(glyph => glyph.edgeIndex === 2);
    assert.deepEqual(placed.map(glyph => glyph.position), ['source', 'middle', 'target']);
    for (let index = 1; index < placed.length; index++) assert.ok(placed[index - 1].end < placed[index].start);
    assert.deepEqual(result.layout.edges.map(({ edge }) => [edge.from, edge.to]), example.edges.map(edge => [edge.from, edge.to]));
  });
}

test('canonical Package builder keeps symbols for drawing XMI as view data', () => {
  const interfaces = InterfaceSymbolsSchema.parse({ source: 'required', middle: 'assembly-left', target: 'provided' });
  const model = diagram('package').package('Intake').package('Ledger').viewConnect('Intake', 'Ledger', { interfaces }).build();
  assert.deepEqual(model.edges[0].interfaces, interfaces);
  const xmi = exportXmi(model, { metadata: false });
  assert.equal(xmi.relationshipCount, 0);
  assert.deepEqual(xmi.model.edges[0].interfaces, interfaces);
});

test('empty glyph sets and inappropriate relationship owners give located diagnostics', () => {
  const edge = example.edges[0];
  for (const [kind, interfaces, code, path] of [
    ['dependency', { source: 'provided' }, 'interface-notation', 'edges.0.interfaces'],
    ['view-connection', {}, 'schema', 'edges.0.interfaces'],
    ['view-connection', { middle: 'required' }, 'schema', 'edges.0.interfaces.middle'],
  ]) {
    const invalid = validateModel({ ...example, edges: [{ ...edge, kind, interfaces }] });
    assert.equal(invalid.ok, false);
    assert.deepEqual([invalid.diagnostics[0].code, invalid.diagnostics[0].path], [code, path]);
  }
});
