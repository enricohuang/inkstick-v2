import assert from 'node:assert/strict';
import test from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import {
  exportUmlDiagramXmi, importUmlDiagramXmi, inspectUmlDiagramRules, prepareNativeClassViewArtifacts,
  renderNativeClassView, umlDiagramXmiProfile,
} from '@inkstick/core';
import { libraryHandoffWorkspace } from '../examples/semantic/library-handoff-view.mjs';
import { measuredLibraryView } from '../examples/semantic/library-measured-umldi.mjs';

const U = 'http://www.omg.org/spec/UML/20161101/UMLDI.xmi';
const rule = { source: U, ref: 'UMLAssociationOrConnectorOrLinkShape-edge_association' };
const scope = { resource: 'urn:example:handoff-measurement', diagramId: 'LoanHandoff' };
const options = { showAssociations: true, showNaryAssociations: true, umlDi: scope };

test('actual diamond and caption bands have separate measured bounds in both backends', async () => {
  for (const renderer of ['inkstick', 'excalidraw']) {
    const { image, umlDi, projection } = await renderNativeClassView(libraryHandoffWorkspace(), 'handoff', { ...options, renderer });
    const { presentationId } = projection.naryAssociations[0];
    const placed = image.layout.nodes.find(node => node.node.id === presentationId);
    const { radius, centerY, labelY } = placed.compactSymbol;
    const records = umlDi.document.resources[0].elements;
    const hub = records.find(record => record.metaclass.ref === 'UMLAssociationOrConnectorOrLinkShape');
    const label = records.find(record => record.id === hub.id + '_name');
    const bounds = element => Object.entries(Object.values(element.properties)
      .flat().find(item => item.datatype?.ref === 'Bounds').properties)
      .map(([key, values]) => [key.split('-').at(-1), Number(values[0].real)]);
    assert.deepEqual(Object.fromEntries(bounds(hub)), {
      x: placed.x + placed.width / 2 - radius, y: placed.y + centerY - radius,
      width: radius * 2, height: radius * 2,
    });
    assert.deepEqual(Object.fromEntries(bounds(label)), {
      x: placed.x, y: placed.y + labelY, width: placed.width, height: placed.height - labelY,
    });
  }
});

test('leg model references follow native end Properties and selected repeated occurrences', async () => {
  const { umlDi, projection } = await renderNativeClassView(libraryHandoffWorkspace(), 'staff-review', options);
  const [nary] = projection.naryAssociations;
  const hub = umlDi.presentations.find(item => item.element.ref === 'Handoff');
  assert.equal(hub.presentationId, nary.hub.presentationId);
  const legs = umlDi.bindings.relationships.filter(item => item.kind === 'nary-leg');
  assert.deepEqual(legs.map(item => item.element.ref), ['handoffMember', 'handoffBook', 'handoffStaff']);
  assert.ok(legs.every(item => item.source.ref === hub.diagram.ref));
  assert.deepEqual(legs.map(item => umlDi.presentations.find(node => node.diagram.ref === item.target.ref).occurrenceId),
    ['Member', 'review-copy', 'Librarian']);
  assert.deepEqual(umlDi.document.model, projection.workspace.model);
});

test('the ordinary source rule evaluator reports the same violated pinned predicate', async () => {
  const { umlDi } = await measuredLibraryView({ nary: true });
  const [facet] = umlDi.sourceFacets;
  assert.equal(facet.status, 'violated');
  assert.deepEqual(facet.rule, rule);
  assert.match(facet.reason, /3 memberEnds/);
  const report = inspectUmlDiagramRules(umlDi.document);
  const check = report.checks.find(check => check.rule.ref === rule.ref);
  assert.deepEqual(check.element, facet.diagram);
  assert.equal(check.status, 'violated');
  assert.equal(check.value.value, false);
  assert.equal(umlDi.validation.fullDiagramInterchangeConformance, false);
});

test('primary XML carries the hub, native Property hrefs, and ordered finite waypoints in the absence of sidecars', async () => {
  const { umlDi, image } = await measuredLibraryView({ nary: true, renderer: 'excalidraw' });
  const bundle = exportUmlDiagramXmi(umlDi.document, { profile: umlDiagramXmiProfile });
  const xml = bundle.resources.find(item => item.uri === umlDi.diagram.resource).xml;
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  const xmi = 'http://www.omg.org/spec/XMI/20131001';
  const elements = Array.from(doc.getElementsByTagName('*'));
  const byType = type => elements.filter(element => element.getAttributeNS(xmi, 'type')?.split(':').at(-1) === type);
  const [hub] = byType('UMLAssociationOrConnectorOrLinkShape');
  assert.equal(hub.getAttribute('kind'), 'diamond');
  assert.ok(hub.getElementsByTagName('modelElement')[0].getAttribute('href').endsWith('#Handoff'));
  const legs = byType('UMLEdge');
  assert.deepEqual(legs.map(edge => edge.getElementsByTagName('modelElement')[0].getAttribute('href').split('#').at(-1)),
    ['handoffMember', 'handoffBook', 'handoffStaff']);
  for (const [index, edge] of legs.entries()) {
    const waypoints = Array.from(edge.getElementsByTagName('waypoint'));
    assert.deepEqual(waypoints.map(point => [Number(point.getAttribute('x')), Number(point.getAttribute('y'))]),
      image.layout.edges[index].points.map(({ x, y }) => [x, y]));
  }
  const restored = importUmlDiagramXmi({ profile: bundle.profile, resources: bundle.resources });
  const edgeIds = restored.document.resources[0].elements.filter(item => item.metaclass.ref === 'UMLEdge')
    .map(item => item.id);
  assert.deepEqual(edgeIds, legs.map(item => item.getAttributeNS(xmi, 'id')));
  const primaryRule = inspectUmlDiagramRules(restored.document).checks.find(check => check.rule.ref === rule.ref);
  assert.equal(primaryRule.status, 'violated');
  assert.deepEqual(importUmlDiagramXmi(bundle).document, umlDi.document);
});

test('the exported view artifact carries the source facet with a reproducible mapping budget', async () => {
  const workspace = libraryHandoffWorkspace();
  const bundle = await prepareNativeClassViewArtifacts(workspace, 'handoff', options);
  const mapped = bundle.manifest.umlDi;
  const sidecar = JSON.parse(bundle.files.find(file => file.fileName === 'diagram-bindings.json').content);
  assert.deepEqual(sidecar.sourceFacets, mapped.sourceFacets);
  const exact = await prepareNativeClassViewArtifacts(workspace, 'handoff', {
    ...options, umlDi: { ...scope, maxSteps: mapped.work.usedSteps },
  });
  assert.equal(exact.manifest.umlDi.work.usedSteps, mapped.work.usedSteps);
  await assert.rejects(prepareNativeClassViewArtifacts(workspace, 'handoff', {
    ...options, umlDi: { ...scope, maxSteps: mapped.work.usedSteps - 1 },
  }), error => error.diagnostic?.code === 'native-validation-work-budget-exhausted');
});
