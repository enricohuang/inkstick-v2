import assert from 'node:assert/strict';
import test from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import {
  exportUmlDiagramXmi, importUmlDiagramXmi, prepareNativeClassViewArtifacts,
  renderNativeClassView, rendererNames, SemanticDataError, umlDiagramXmiProfile,
} from '@inkstick/core';
import { mapNativeStructuralUmlDiView } from '../dist/semantic/structural-umldi.js';
import { libraryEndModifiersWorkspace } from '../examples/semantic/library-end-modifiers.mjs';
import { libraryRef } from '../examples/semantic/library-workspace.mjs';

const U = 'http://www.omg.org/spec/UML/20161101/UMLDI.xmi';
const DI = 'http://www.omg.org/spec/DD/20131001/DI.xmi';
const resource = 'urn:example:measured-association-ends';
const umlDi = { resource, diagramId: 'QualifiedLoan' };
const options = {
  showAssociations: true, showAssociationQualifiers: true, showAssociationEndModifiers: true, showOwnershipDots: true, umlDi,
};
const measured = (partial = {}, workspace = libraryEndModifiersWorkspace()) =>
  renderNativeClassView(workspace, 'loan-details', { ...options, ...partial });
const bounds = record => Object.fromEntries(
  Object.entries(record.properties[DI + '#Shape-bounds'][0].properties)
    .map(([key, value]) => [key.split('-').at(-1), Number(value[0].real)]),
);
const get = (mapped, id) => mapped.document.resources[0].elements.find(item => item.id === id);
const find = (mapped, kind, position) => mapped.bindings.endDecorations.find(item => item.kind === kind && item.position === position);
const failure = code => error => error instanceof SemanticDataError && error.diagnostics.some(d => d.code === code);

test('measured box and dot shapes bind native ends in both backends', async () => {
  for (const renderer of rendererNames) {
    const { image, umlDi: mapped, projection } = await measured({ renderer });
    const box = find(mapped, 'qualifier-box', 'source');
    const dot = find(mapped, 'ownership-dot', 'source');
    const placedQualifier = image.layout.qualifiers.find(item => item.end === 'from');
    const placedDot = image.layout.ownershipDots[0];
    assert.deepEqual(box.element, libraryRef('bookEnd'));
    assert.equal(box.endpointOccurrenceId, 'book-for-review');
    assert.deepEqual(dot.element, box.element);
    assert.deepEqual(dot.owner, libraryRef('Member'));
    const { x, y, width, height } = placedQualifier;
    assert.deepEqual(bounds(get(mapped, box.diagram.ref)), { x, y, width, height });
    assert.deepEqual(bounds(get(mapped, dot.diagram.ref)), {
      x: placedDot.center.x - 3, y: placedDot.center.y - 3, width: 6, height: 6,
    });
    assert.deepEqual(mapped.document.model, projection.workspace.model);
  }
});

test('one measured qualifier label binds every native row and preserves its order', async () => {
  const { umlDi: mapped } = await measured();
  const rows = mapped.bindings.endDecorations.filter(item => item.kind === 'qualifier' && item.position === 'source');
  assert.deepEqual(rows.map(item => [item.rowIndex, item.element.ref]), [[0, 'edition'], [1, 'branch']]);
  assert.deepEqual(rows[0].diagram, rows[1].diagram);
  const label = get(mapped, rows[0].diagram.ref);
  assert.deepEqual(label.properties[U + '#UMLDiagramElement-modelElement'], [libraryRef('edition'), libraryRef('branch')]);
  assert.match(label.properties[U + '#UMLLabel-text'][0], /edition: Book \[1\][\s\S]*branch \[0\.\.1\]/);
});

test('primary UMLDI XML carries the box, label and dot with qualified model references', async () => {
  const { umlDi: mapped } = await measured({ renderer: 'excalidraw' });
  const pack = exportUmlDiagramXmi(mapped.document, { profile: umlDiagramXmiProfile });
  const xml = pack.resources.find(item => item.uri === resource).xml;
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  const xmi = 'http://www.omg.org/spec/XMI/20131001';
  const byId = new Map(Array.from(doc.getElementsByTagName('*')).map(item => [item.getAttributeNS(xmi, 'id'), item]));
  const refs = item => Array.from(item.getElementsByTagName('modelElement'), child => child.getAttribute('href'));
  const box = find(mapped, 'qualifier-box', 'source');
  const dot = find(mapped, 'ownership-dot', 'source');
  const label = find(mapped, 'qualifier', 'source');
  assert.deepEqual(refs(byId.get(box.diagram.ref)).map(item => item.split('#').at(-1)), ['bookEnd', 'edition', 'branch']);
  assert.deepEqual(refs(byId.get(dot.diagram.ref)).map(item => item.split('#').at(-1)), ['bookEnd']);
  assert.deepEqual(refs(byId.get(label.diagram.ref)).map(item => item.split('#').at(-1)), ['edition', 'branch']);
  const primary = importUmlDiagramXmi({ profile: pack.profile, resources: pack.resources }).document;
  assert.deepEqual(get({ document: primary }, dot.diagram.ref).properties[U + '#UMLDiagramElement-modelElement'], [libraryRef('bookEnd')]);
  assert.deepEqual(importUmlDiagramXmi(pack).document, mapped.document);
});

test('AssociationClass UMLDI keeps end boxes and the compound attachment separate', async () => {
  const workspace = libraryEndModifiersWorkspace();
  workspace.model.resources[0].elements.find(item => item.id === 'Borrowing').metaclass = 'AssociationClass';
  const { umlDi: mapped, projection } = await measured({ showAssociationClasses: true }, workspace);
  const [compound] = projection.associationClasses;
  const box = find(mapped, 'qualifier-box', 'source');
  assert.equal(box.relationshipPresentationId, compound.relationshipPresentationId);
  assert.ok(mapped.bindings.relationships.some(item => item.kind === 'association-class-attachment'));
});

test('missing or duplicate decoration geometry fails with located diagnostics', async () => {
  const { image, projection } = await measured();
  const layout = image.layout;
  assert.throws(() => mapNativeStructuralUmlDiView(projection, { ...layout, ownershipDots: [] }, umlDi),
    failure('structural-umldi-decoration-dot-binding'));
  const duplicate = { ...layout, qualifiers: [...layout.qualifiers, layout.qualifiers[0]] };
  assert.throws(() => mapNativeStructuralUmlDiView(projection, duplicate, umlDi),
    failure('structural-umldi-decoration-qualifier-geometry'));
});

test('selected decoration sidecars and mapping budgets are reproducible', async () => {
  const workspace = libraryEndModifiersWorkspace();
  const initial = await prepareNativeClassViewArtifacts(workspace, 'loan-details', options);
  const used = initial.manifest.umlDi.work.usedSteps;
  const limited = { ...options, umlDi: { ...umlDi, maxSteps: used } };
  const result = await prepareNativeClassViewArtifacts(workspace, 'loan-details', limited);
  const sidecar = JSON.parse(result.files.find(item => item.fileName === 'diagram-bindings.json').content);
  assert.equal(sidecar.bindings.endDecorations.length, 6);
  assert.equal(result.manifest.umlDi.work.usedSteps, used);
  await assert.rejects(prepareNativeClassViewArtifacts(workspace, 'loan-details', {
    ...options, umlDi: { ...umlDi, maxSteps: used - 1 },
  }), error => error.diagnostic?.code === 'native-validation-work-budget-exhausted');
});
