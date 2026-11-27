import assert from 'node:assert/strict';
import test from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import {
  exportUmlDiagramXmi, importUmlDiagramXmi,
  prepareNativeClassViewArtifacts, renderNativeClassView, rendererNames,
  SemanticDataError, umlDiagramXmiProfile,
} from '@inkstick/core';
import { mapNativeStructuralUmlDiView } from '../dist/semantic/structural-umldi.js';
import { libraryLoanClassWorkspace } from '../examples/semantic/library-loan-class.mjs';
import { libraryRef } from '../examples/semantic/library-workspace.mjs';

const U = 'http://www.omg.org/spec/UML/20161101/UMLDI.xmi';
const DI = 'http://www.omg.org/spec/DD/20131001/DI.xmi';
const umlDi = { resource: 'urn:example:checkout-loan-diagram', diagramId: 'Loan' };
const options = { showAssociations: true, showAssociationClasses: true, showOperations: true, showMemberValues: true, umlDi };
const render = (renderer, extra = {}) =>
  renderNativeClassView(libraryLoanClassWorkspace(), 'loan-details', { ...options, renderer, ...extra });
const diagnostic = code => error => error instanceof SemanticDataError && error.diagnostics.some(item => item.code === code);

test('the box, path and measured attachment share one model identity in both backends', async () => {
  for (const renderer of rendererNames) {
    const { image, umlDi: mapped, projection } = await render(renderer);
    const [compound] = projection.associationClasses;
    const records = mapped.bindings.relationships;
    const path = records.find(item => item.kind === 'association-class-relationship');
    const attachment = records.find(item => item.kind === 'association-class-attachment');
    const box = mapped.presentations.find(item => item.presentationId === compound.presentationId);
    for (const item of [path, attachment, box]) assert.deepEqual(item.element, libraryRef('Borrowing'));
    assert.deepEqual(attachment.source, path.diagram);
    assert.deepEqual(attachment.target, box.diagram);
    const link = image.layout.associationClassLinks[0];
    const actual = mapped.document.resources[0].elements.find(item => item.id === attachment.diagram.ref);
    assert.deepEqual(actual.properties[DI + '#Edge-waypoint'].map(p => Object.fromEntries(
      Object.entries(p.properties).map(([key, value]) => [key.split('-').at(-1), Number(value[0].real)]),
    )), link.points);
    assert.deepEqual(mapped.document.model, projection.workspace.model);
  }
});

test('primary XML round-trips the attachment and its reference to the measured path', async () => {
  const { umlDi: mapped, image } = await render('excalidraw');
  const attachment = mapped.bindings.relationships.find(item => item.kind === 'association-class-attachment');
  const bundle = exportUmlDiagramXmi(mapped.document, { profile: umlDiagramXmiProfile, diagramProfiles: true });
  const xml = bundle.resources.find(item => item.uri === umlDi.resource).xml;
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  const xmi = 'http://www.omg.org/spec/XMI/20131001';
  const element = Array.from(doc.getElementsByTagName('*')).find(item => item.getAttributeNS(xmi, 'id') === attachment.diagram.ref);
  const waypoints = Array.from(element.getElementsByTagName('waypoint'));
  assert.deepEqual(waypoints.map(p => ({ x: Number(p.getAttribute('x')), y: Number(p.getAttribute('y')) })),
    image.layout.associationClassLinks[0].points);
  const restored = importUmlDiagramXmi({ profile: bundle.profile, resources: bundle.resources }, {
    diagramProfiles: true, expandedProfiles: true,
  });
  const record = restored.document.resources[0].elements.find(item => item.id === attachment.diagram.ref);
  const identity = field => {
    const [reference] = record.properties[U + '#' + field];
    return { resource: reference.resource ?? umlDi.resource, ref: reference.ref };
  };
  assert.deepEqual(identity('UMLEdge-source'), attachment.source);
  assert.deepEqual(identity('UMLEdge-target'), attachment.target);
  assert.deepEqual(identity('UMLDiagramElement-modelElement'), libraryRef('Borrowing'));
});

test('missing and mismatched attachment geometry refuse as a single view', async () => {
  const { image, projection } = await render();
  const missing = { ...image.layout, associationClassLinks: [] };
  assert.throws(() => mapNativeStructuralUmlDiView(projection, missing, umlDi),
    diagnostic('structural-umldi-view-compound-attachments'));
  const wrong = {
    ...image.layout, associationClassLinks: [{ ...image.layout.associationClassLinks[0], classifier: 'wrong' }],
  };
  assert.throws(() => mapNativeStructuralUmlDiView(projection, wrong, umlDi),
    diagnostic('structural-umldi-compound-attachment-endpoints'));
});

test('the artifact bundle retains the separate attachment receipt', async () => {
  const bundle = await prepareNativeClassViewArtifacts(libraryLoanClassWorkspace(), 'loan-details', options);
  const sidecar = JSON.parse(bundle.files.find(item => item.fileName === 'diagram-bindings.json').content);
  assert.ok(sidecar.bindings.relationships.some(item => item.kind === 'association-class-attachment'));
  assert.deepEqual(bundle.manifest.umlDi.validation, sidecar.validation);
});
