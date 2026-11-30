import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, compileTextAsync, createMemoryIncludeResolver, exportXmi, render, validate } from '@inkstick/core';

test('a flat Map clause keeps its previous row entries and creates distinct relationship kinds', async () => {
  const source = await readFile(new URL('../examples/source-map-inheritance-clauses.ink', import.meta.url), 'utf8');
  const compiled = compileText(source);
  assert.equal(compiled.ok, true);
  const { input } = compiled;
  assert.equal(input.type, 'class');
  const panel = input.nodes.find(node => node.id === 'Dispatch');
  assert.deepEqual([panel.kind, panel.objectNotation, panel.label], ['object', 'map', 'Open dispatch']);
  assert.deepEqual(panel.mapEntries, [{ key: 'state', value: 'sealed' }, { key: 'slot', value: 'C4' }]);
  assert.deepEqual(input.edges, [
    { from: 'Dispatch', to: 'Shipment', kind: 'view-connection', endNotation: { target: 'generalization' } },
    { from: 'Dispatch', to: 'Auditable', kind: 'realization', realizationType: 'generic' },
  ]);
  assert.equal(validate(input).ok, true);
  assert.equal(validate({ ...input, edges: [{ ...input.edges[1], realizationType: 'interface' }] }).ok, false);
  for (const renderer of ['inkstick', 'excalidraw']) {
    const { svg } = await render(input, { renderer });
    assert.ok(svg.includes('data-kind="view-connection"') && svg.includes('data-kind="realization"'));
    assert.ok(svg.includes('sealed') && svg.includes('C4'));
  }
  const xmi = exportXmi(input);
  assert.equal(xmi.xml.includes('<UML:Abstraction '), true);
  assert.equal(xmi.model.edges[1].realizationType, 'generic');
});

test('new Map clauses admit an empty brace pair and refuse row bodies at their origin', async () => {
  const fresh = compileText('map Dispatch extends Parcel { }');
  assert.equal(fresh.ok, true);
  assert.deepEqual(fresh.input.nodes[0].mapEntries, []);
  const include = createMemoryIncludeResolver({ 'routes.iuml': '  map Dispatch extends Parcel {\n  state => ready\n}' });
  const malformed = await compileTextAsync('!include routes.iuml\nclass Parcel', { include });
  assert.equal(malformed.ok, false);
  const [error] = malformed.diagnostics;
  assert.equal(error.code, 'text-syntax');
  assert.deepEqual([error.location.file, error.location.line, error.location.column], ['routes.iuml', 1, 31]);
  const duplicate = compileText('class Parcel\nmap Dispatch {\n state => ready\n}\nmap Dispatch extends Parcel {}');
  assert.equal(duplicate.ok, false);
  assert.equal(duplicate.diagnostics[0].code, 'text-syntax');
  assert.deepEqual(duplicate.diagnostics[0].location, { line: 5, column: 5 });
  const rowsOnly = compileText('map Dispatch {\n state => ready\n}\nmap Dispatch extends Parcel');
  assert.equal(rowsOnly.ok, false);
  assert.equal(rowsOnly.diagnostics[0].code, 'classifier-endpoint');
});
