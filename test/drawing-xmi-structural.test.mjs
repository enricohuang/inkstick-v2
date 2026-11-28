import assert from 'node:assert/strict';
import test from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import {
  diagram, DiagramError, exportXmi, inkstickXmiNamespace, legacyXmiUmlNamespace,
  modernXmiNamespace, structuralXmiFamilies, xmiIdentity,
} from '@inkstick/core';
import { dispatchDeployment } from '../examples/drawing-structural-xmi.mjs';
import { legacyImplementation } from '../examples/legacy-implementation.mjs';

const parse = xml => new DOMParser({
  onError: (_level, error) => { throw new Error(error); },
}).parseFromString(xml, 'application/xml');
const all = doc => Array.from(doc.getElementsByTagName('*'));
const modernId = node => node.getAttributeNS(modernXmiNamespace, 'id');
const modernType = node => node.getAttributeNS(modernXmiNamespace, 'type');
const byId = (doc, id) => all(doc).find(row => modernId(row) === id);
const typed = (doc, kind) => all(doc).filter(row => modernType(row) === 'uml:' + kind);
const legacy = (doc, kind) => Array.from(doc.getElementsByTagNameNS(legacyXmiUmlNamespace, kind));

function resolves(doc, idOf, fields) {
  const ids = all(doc).map(idOf).filter(Boolean);
  assert.equal(ids.length, new Set(ids).size);
  for (const row of all(doc)) for (const field of fields) {
    for (const ref of (row.getAttribute(field) ?? '').split(/\s+/).filter(Boolean))
      assert.ok(ids.includes(ref), row.localName + '.' + field + '=' + ref);
  }
}

test('modern Deployment and Manifestation own the intended locations and artifacts', () => {
  const result = exportXmi(dispatchDeployment());
  assert.deepEqual([...structuralXmiFamilies], ['component', 'package', 'deployment', 'use-case']);
  const doc = parse(result.xml);
  const [allocation] = typed(doc, 'Deployment');
  const [manifestation] = typed(doc, 'Manifestation');
  const [environment] = typed(doc, 'ExecutionEnvironment');
  assert.equal(environment.localName, 'nestedNode');
  assert.equal(modernId(environment.parentNode), xmiIdentity('node', 'host'));
  assert.equal(allocation.parentNode, environment);
  assert.equal(allocation.getAttribute('client'), xmiIdentity('node', 'runtime'));
  assert.equal(allocation.getAttribute('supplier'), xmiIdentity('node', 'bundle'));
  assert.equal(allocation.getAttribute('deployedArtifact'), xmiIdentity('node', 'bundle'));
  assert.equal(manifestation.getAttribute('utilizedElement'), xmiIdentity('node', 'dispatch'));
  assert.equal(modernId(manifestation.parentNode), xmiIdentity('node', 'bundle'));
  assert.equal(result.relationshipCount, 2);
  resolves(doc, modernId, ['client', 'supplier', 'location', 'deployedArtifact', 'utilizedElement']);
  assert.throws(() => exportXmi(dispatchDeployment(), { dialect: 'argo' }), error => error instanceof DiagramError &&
    error.diagnostics.some(row => row.code === 'xmi-implementation-carrier'));
});

test('legacy implementation relationships use role references and ElementResidence, with no inferred namespace', () => {
  const result = exportXmi(legacyImplementation(), { dialect: 'argo' });
  const doc = parse(result.xml);
  assert.equal(result.model.umlVersion, '1.5');
  assert.equal(result.relationshipCount, 3);
  assert.equal(legacy(doc, 'Dependency').length, 0);
  const residence = legacy(doc, 'ElementResidence')[0];
  assert.equal(residence.getAttribute('visibility'), 'public');
  assert.equal(residence.getAttribute('resident'), xmiIdentity('node', 'ticket'));
  assert.equal(residence.getAttribute('container'), xmiIdentity('node', 'console'));
  assert.equal(legacy(doc, 'Component.deploymentLocation').length, 1);
  assert.equal(legacy(doc, 'Node.deployedComponent').length, 1);
  assert.equal(legacy(doc, 'Component.implementation').length, 1);
  const component = legacy(doc, 'Component').find(row => row.hasAttribute('xmi.id'));
  assert.equal(legacy(component, 'Namespace.ownedElement').length, 0);
  resolves(doc, row => row.getAttribute('xmi.id'), ['xmi.idref', 'resident', 'container']);
  assert.throws(() => exportXmi(legacyImplementation()), error => error instanceof DiagramError &&
    error.diagnostics.some(row => row.code === 'xmi-implementation-carrier' && row.path === 'umlVersion'));
});

test('Package import and merge use the receiving Scope while legacy import emits Permission', () => {
  const authored = diagram('package').package('application').package('api').package('platform')
    .within('api', builder => builder.interface('contract'))
    .connect('application', 'api', 'import').connect('api', 'platform', 'merge');
  const modern = parse(exportXmi(authored).xml);
  const [imported] = typed(modern, 'PackageImport');
  const [merged] = typed(modern, 'PackageMerge');
  assert.equal(modernId(imported.parentNode), xmiIdentity('node', 'application'));
  assert.equal(imported.getAttribute('importedPackage'), xmiIdentity('node', 'api'));
  assert.equal(modernId(merged.parentNode), xmiIdentity('node', 'api'));
  assert.equal(merged.getAttribute('mergedPackage'), xmiIdentity('node', 'platform'));
  assert.equal(modernId(byId(modern, xmiIdentity('node', 'contract')).parentNode), xmiIdentity('node', 'api'));
  const projected = exportXmi(authored, { dialect: 'argo' });
  assert.equal(legacy(parse(projected.xml), 'Permission').length, 1);
  assert.ok(projected.diagnostics.some(row => row.code === 'xmi-structural-relation' && row.path === 'edges.1'));
});

test('a resolved Include has a typed relationship while Extend with no ExtensionPoint remains passive', () => {
  const graph = diagram('use-case').actor('clerk')
    .node('system', 'boundary', 'Pickup service')
    .within('boundary', builder => builder.usecase('pick').usecase('verify').usecase('assist'))
    .associate('clerk', 'pick').connect('pick', 'verify', 'include').connect('assist', 'pick', 'extend', { guard: 'unreadable' });
  const result = exportXmi(graph, { metadata: true });
  const doc = parse(result.xml);
  const [include] = typed(doc, 'Include');
  assert.equal(include.getAttribute('includingCase'), xmiIdentity('node', 'pick'));
  assert.equal(include.getAttribute('addition'), xmiIdentity('node', 'verify'));
  assert.equal(modernId(include.parentNode), xmiIdentity('node', 'pick'));
  assert.equal(typed(doc, 'Extend').length, 0);
  const diagnostics = result.diagnostics.map(row => row.code);
  assert.ok(diagnostics.includes('xmi-structural-view'));
  assert.ok(diagnostics.includes('xmi-structural-relation'));
  const metadata = doc.getElementsByTagNameNS(inkstickXmiNamespace, 'metadata').item(0);
  assert.equal(JSON.parse(metadata.getAttribute('model')).edges[2].guard, 'unreadable');
});

test('Component InterfaceRealization retains its contract and typed Association bounds use the correct end', () => {
  const graph = diagram('component').component('application').component('worker').interface('work')
    .realize('worker', 'work', { realizationType: 'interface' })
    .compose('application', 'worker', { id: 'workers', sourceMultiplicity: '1', targetMultiplicity: '0..*' })
    .associate('worker', 'application', { id: 'observed', navigation: 'target' });
  const doc = parse(exportXmi(graph).xml);
  const [realization] = typed(doc, 'InterfaceRealization');
  assert.equal(realization.getAttribute('contract'), xmiIdentity('node', 'work'));
  assert.equal(modernId(realization.parentNode), xmiIdentity('node', 'worker'));
  const [relation, navigable] = typed(doc, 'Association');
  const [sourceId, targetId] = relation.getAttribute('memberEnd').split(' ');
  assert.equal(navigable.getAttribute('navigableOwnedEnd'), xmiIdentity('edge', 'observed') + '_target');
  assert.equal(byId(doc, sourceId).getAttribute('aggregation'), 'composite');
  assert.equal(byId(doc, targetId).getElementsByTagName('upperValue').item(0).getAttribute('value'), '*');
  resolves(doc, modernId, ['client', 'supplier', 'contract', 'implementingClassifier', 'memberEnd', 'navigableOwnedEnd', 'association']);
});

test('legacy disjoint multiplicity remains canonical data with a carrier diagnostic', () => {
  const graph = diagram('component', { umlVersion: '1.5' }).component('application').component('worker')
    .compose('application', 'worker', { sourceMultiplicity: '1', targetMultiplicity: '0..1,3..5' });
  const result = exportXmi(graph, { dialect: 'argo' });
  const doc = parse(result.xml);
  assert.equal(result.model.edges[0].targetMultiplicity, '0..1,3..5');
  assert.equal(legacy(doc, 'MultiplicityRange').length, 1);
  assert.ok(result.diagnostics.some(row => row.code === 'xmi-structural-multiplicity' && row.path === 'edges.0.targetMultiplicity'));
});

test('unsupported drawing families refuse XMI before emitting an artifact', () => {
  const graph = diagram('activity').initial().action('review').connect('start', 'review');
  assert.throws(() => exportXmi(graph), error => error instanceof DiagramError &&
    error.diagnostics.some(row => row.code === 'xmi-family' && row.path === 'type'));
});
