import assert from 'node:assert/strict';
import test from 'node:test';
import {
  diagramElementRecord, exportUmlDiagramXmi, importUmlDiagramXmi, NativeProfileApplicationIndex,
  NativeProfileTagIndex, parseUmlDiagramJson, SemanticDataError, SemanticReferenceIndex,
  UmlDiagramIndex, umlDiagramXmiProfile,
} from '@inkstick/core';
import { auditedDiagram } from '../examples/semantic/diagram-audit-xmi.mjs';
import { libraryInterchange } from '../examples/semantic/diagram-library-xmi.mjs';

const options = { profile: umlDiagramXmiProfile, diagramProfiles: true };
const mode = { diagramProfiles: true, expandedProfiles: true };
const auditUri = 'urn:example:audited-workflows';
const viewUri = 'urn:example:audited-workflow-diagram';
const encode = (doc = auditedDiagram(), overrides = {}) => exportUmlDiagramXmi(doc, { ...options, ...overrides });
const primary = ({ profile, resources }) => ({ profile, resources: structuredClone(resources) });
const xmlDocument = wire => wire.resources.find(({ uri }) => uri === auditUri);
const fails = (code, witness = () => true) => error =>
  error instanceof SemanticDataError && error.diagnostics.some(item => item.code === code && witness(item));

test('Profile XML emits native application objects and preserves canonical carriers', () => {
  const doc = auditedDiagram();
  const bundle = encode(doc);
  const xml = xmlDocument(bundle).xml;
  assert.match(xml, /<p0:WorkflowLog xmi:id="DispatchLog">\s+<base_StateMachine xmi:idref="Dispatch"\/>/);
  assert.match(xml, /<p0:WorkflowLog xmi:id="CustomerLog">\s+<base_Class xmi:idref="Customer"\/>/);
  assert(bundle.capabilities.appliedProfiles);
  assert(bundle.profileWork.usedSteps > 0);
  assert.equal(bundle.preservation.profiles.version, 2);
  assert.deepEqual(importUmlDiagramXmi(bundle, { diagramProfiles: true }).document, parseUmlDiagramJson(doc));
});

test('primary applications bind one active role per instance and preserve exact tag values', () => {
  const loaded = importUmlDiagramXmi(primary(encode()), mode);
  const { model } = loaded.document;
  const instances = model.profileData.instances;
  const index = new NativeProfileApplicationIndex(model);
  index.assertApplications();
  assert.equal(instances.length, 2);
  const resources = new SemanticReferenceIndex(model);
  const roleName = (identity) => resources.resolve(identity).element.properties.name[0];
  const actual = new Map(instances.map(item => [item.id, item.baseProperties.map(roleName)]));
  assert.deepEqual(actual.get('DispatchLog'), ['base_StateMachine']);
  assert.deepEqual(actual.get('CustomerLog'), ['base_Class']);
  const exact = instances.find(({ id }) => id === 'CustomerLog').values[0];
  assert.deepEqual(exact.values, [{ integer: '9007199254740993' }]);
  const tags = new NativeProfileTagIndex(model);
  const [dispatchCount] = tags.values({ resource: auditUri, ref: 'DispatchLog' }, exact.property);
  assert.deepEqual(dispatchCount.effective, [{ integer: '0' }]);
  const topology = new UmlDiagramIndex(loaded.document);
  assert.deepEqual(topology.referenceSet({ resource: viewUri, ref: 'CustomerShape' }, 'modelElement'),
    [{ resource: auditUri, ref: 'Customer' }]);
});

test('explicit profile options cannot change the plain UMLDI import mode implicitly', () => {
  const bundle = encode();
  assert.throws(() => importUmlDiagramXmi(bundle), fails('diagram-profile-mode-required'));
  assert.throws(() => importUmlDiagramXmi(bundle, { expandedProfiles: true }), fails('profile-xmi-option-scope'));
  assert.throws(() => importUmlDiagramXmi(bundle, { diagramProfiles: false }), fails('diagram-profile-mode'));
});

test('tampered Profile primary XML reports the location of a second base role', () => {
  const input = primary(encode());
  const resource = xmlDocument(input);
  resource.sourceName = 'audit-primary.xmi';
  resource.xml = resource.xml.replace(
    '<base_StateMachine xmi:idref="Dispatch"/>',
    '<base_StateMachine xmi:idref="Dispatch"/>\n<base_Class xmi:idref="Dispatch"/>',
  );
  assert.throws(() => importUmlDiagramXmi(input, mode),
    fails('profile-xmi-base', ({ source }) => source?.name === 'audit-primary.xmi' && source.line > 1));
});

test('removing primary applications cannot be repaired by preserved carrier metadata', () => {
  const wire = structuredClone(encode());
  const resource = xmlDocument(wire);
  resource.xml = resource.xml.replace(/  <p0:WorkflowLog[\s\S]*?<\/p0:WorkflowLog>\n/g, '');
  assert.throws(() => importUmlDiagramXmi(wire, mode), fails('diagram-xmi-preservation-source'));
  const loaded = importUmlDiagramXmi(primary(wire), mode);
  assert.deepEqual(loaded.document.model.profileData.instances, []);
});

test('diagram definitions and stereotype applications share the same resource ID space', () => {
  const doc = auditedDiagram();
  doc.resources[0].uri = auditUri;
  doc.resources[0].elements.push(diagramElementRecord('CustomerLog', 'UMLStyle', { fontSize: [{ real: '10' }] }));
  assert.throws(() => encode(doc), fails('diagram-profile-identity-collision'));
});

test('Profile wire processing uses a separately bounded and reported work budget', () => {
  assert.throws(() => encode(auditedDiagram(), { maxProfileSteps: 1 }),
    error => error instanceof SemanticDataError && error.diagnostics[0].category === 'inconclusive');
  const loaded = importUmlDiagramXmi(primary(encode()), { ...mode, maxProfileSteps: 50000 });
  assert.equal(loaded.profileWork.maxSteps, 50000);
  assert(loaded.profileWork.usedSteps > 1);
});

test('explicit Profile-aware import restores native field names on a diagram without applications', () => {
  const wire = primary(encode(libraryInterchange()));
  const native = importUmlDiagramXmi(wire, { diagramProfiles: true }).document.model;
  const book = native.resources[0].elements.find(({ id }) => id === 'Book');
  assert.deepEqual(book.properties.name, ['Book']);
  assert.equal(native.profileData, undefined);
});
