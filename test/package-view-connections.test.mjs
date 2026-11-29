import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { diagram, exportXmi, render, rendererNames, validateModel } from '@inkstick/core';

const example = JSON.parse(await readFile(new URL('../examples/package-view-connections.json', import.meta.url), 'utf8'));

for (const renderer of rendererNames) {
  test(`${renderer} draws view connection navigation and literal endpoint labels`, async () => {
    const result = await render(example, { renderer, metadata: false });
    const svg = new DOMParser().parseFromString(result.svg, 'image/svg+xml');
    const connection = Array.from(svg.getElementsByTagName('g')).find(e => e.getAttribute('data-edge') === 'handoff');
    assert.equal(connection.getAttribute('data-kind'), 'view-connection');
    assert.equal(connection.getAttribute('data-source-marker'), 'open');
    assert.equal(connection.getAttribute('data-target-marker'), 'open');
    assert.match(connection.toString(), /stroke="#386b82"/);
    const placed = result.layout.edges[0];
    assert.deepEqual([placed.edge.from, placed.edge.to], ['Intake', 'Records']);
    assert.ok(placed.labels.some(label => label.lines.includes('7..2')));
    assert.ok(placed.labels.some(label => label.lines.includes('signed copy')));
  });
}

test('the package builder retains a deliberate view edge beside its default Dependency', () => {
  const builder = diagram('package').package('Intake').package('Records').package('Archive');
  for (const { from, to, kind, ...options } of example.edges) {
    if (kind === 'view-connection') builder.viewConnect(from, to, options);
    else builder.connect(from, to, undefined, options);
  }
  const model = builder.build();
  assert.deepEqual(model.edges, example.edges);
  const xmi = exportXmi(model, { metadata: false });
  assert.equal(xmi.relationshipCount, 1);
  assert.match(xmi.xml, /view-connection/);
  assert.equal((xmi.xml.match(/<packagedElement xmi:type="uml:Dependency"/g) ?? []).length, 1);
  assert.deepEqual(xmi.model.edges, model.edges);
});

test('workflow and relationship semantics have separate graph validation', () => {
  const [connection] = example.edges;
  const illegal = validateModel({ ...example, edges: [{ ...connection, sourceMultiplicity: '1', guard: 'receipt' }] });
  assert.equal(illegal.ok, false);
  assert.deepEqual(illegal.diagnostics.map(row => row.code), ['view-connection-semantics', 'multiplicity-kind']);
  const state = { version: 1, type: 'state', nodes: [{ id: 'A', kind: 'state' }, { id: 'B', kind: 'state' }],
    edges: [{ kind: 'view-connection', from: 'A', to: 'B', label: 'Shown together' }] };
  const exported = exportXmi(state, { metadata: false });
  assert.equal(exported.transitionCount, 0);
  assert.equal(exported.model.edges[0].kind, 'view-connection');
  assert.doesNotMatch(exported.xml, /<(?:UML:)?transition[\s>]/i);
});
