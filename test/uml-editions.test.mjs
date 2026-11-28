import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import {
  defaultUmlVersion, diagram, documentSet, getUmlBackend, multiplicityContains, parseDocumentSet,
  parseMultiplicity, supportedUmlVersions, umlProfiles, validateModel,
} from '@inkstick/core';

const classes = (umlVersion, relation = {}) => ({
  umlVersion, type: 'class',
  nodes: [{ id: 'whole', kind: 'class' }, { id: 'part', kind: 'class' }],
  edges: [{ from: 'whole', to: 'part', kind: 'association', ...relation }],
});
const diagnostic = (model, code, path) => validateModel(model).diagnostics.some(row => row.code === code && row.path === path);

test('canonical editions remain explicit in builders, validation and independent document entries', () => {
  assert.equal(defaultUmlVersion, '2.5.1');
  assert.deepEqual(supportedUmlVersions, ['1.4', '1.5', '2.4.1', '2.5', '2.5.1']);
  const builder = documentSet();
  for (const [index, version] of supportedUmlVersions.entries()) {
    builder.document('diagram-' + index, diagram('class', { umlVersion: version }).class('Subject'));
    const selected = getUmlBackend(version);
    assert.equal(selected.profile, umlProfiles[version]);
    assert.ok(selected.profile.specification.endsWith('/' + version));
  }
  assert.deepEqual(parseDocumentSet(builder).documents.map(row => row.diagram.umlVersion), supportedUmlVersions);
  assert.ok(diagnostic(classes('1.3'), 'unsupported-uml-version', 'umlVersion'));
});

test('legacy multiplicity range sets preserve gaps and arbitrary-size bounds', () => {
  const value = '0..1, 3..5, 100000000000000000000000..*';
  assert.equal(validateModel(classes('1.5', { targetMultiplicity: value })).ok, true);
  assert.equal(multiplicityContains(value, 2, '1.5'), false);
  assert.equal(multiplicityContains(value, 5n, '1.5'), true);
  assert.equal(multiplicityContains(value, '100000000000000000000001', '1.5'), true);
  assert.deepEqual(parseMultiplicity('0003..005', '1.4').ranges, [{ lower: '3', upper: '5' }]);
});

test('modern intervals, legacy zero-only bounds and reversed ranges have distinct diagnostics', () => {
  assert.ok(diagnostic(classes('2.5.1', { targetMultiplicity: '0..1,3..5' }), 'multiplicity', 'edges.0.targetMultiplicity'));
  assert.ok(diagnostic(classes('1.4', { targetMultiplicity: '0' }), 'multiplicity-zero', 'edges.0.targetMultiplicity'));
  assert.equal(validateModel(classes('2.4.1', { targetMultiplicity: '0' })).ok, true);
  assert.ok(diagnostic(classes('2.5', { targetMultiplicity: '5..3' }), 'multiplicity-range', 'edges.0.targetMultiplicity'));
  assert.ok(diagnostic(classes('1.5', { kind: 'composition', sourceMultiplicity: '1..2' }),
    'composition-multiplicity', 'edges.0.sourceMultiplicity'));
});

test('legacy admission rejects modern families, package import, ports and fragments', async () => {
  const timing = JSON.parse(await readFile(new URL('../examples/timing.json', import.meta.url), 'utf8'));
  assert.ok(diagnostic({ ...timing, umlVersion: '1.4' }, 'uml-version-diagram', 'type'));
  const port = classes('1.5');
  port.nodes[0].ports = [{ id: 'link' }];
  assert.ok(diagnostic(port, 'uml-version-feature', 'nodes.0.ports'));
  const packageImport = { umlVersion: '1.5', type: 'package',
    nodes: [{ id: 'A', kind: 'package' }, { id: 'B', kind: 'package' }],
    edges: [{ from: 'A', to: 'B', kind: 'import' }] };
  assert.ok(diagnostic(packageImport, 'notation', 'edges.0.kind'));
  const sequence = { umlVersion: '1.5', type: 'sequence', participants: [{ id: 'A' }], events: [
    { type: 'fragment', operator: 'opt', operands: [{ events: [] }] },
  ] };
  assert.ok(diagnostic(sequence, 'uml-version-feature', 'events.0'));
});

test('legacy Sequence distinguishes found and lost occurrences from passive boundary arrows', () => {
  const input = {
    umlVersion: '1.5', type: 'sequence', participants: [{ id: 'A' }],
    events: [{ type: 'message', from: { kind: 'found', side: 'left' }, to: 'A', label: 'Inbound' }],
  };
  assert.ok(diagnostic(input, 'uml-version-feature', 'events.0.from.kind'));
  input.events[0].from.kind = 'boundary';
  assert.equal(validateModel(input).ok, true);
});
