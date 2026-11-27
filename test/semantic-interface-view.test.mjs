import assert from 'node:assert/strict';
import test from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import {
  parseNativeInterfaceViewOptions, projectNativeClassView, renderNativeClassView, SemanticDataError, validate,
} from '@inkstick/core';
import { libraryInterfaceWorkspace } from '../examples/semantic/library-interface-view.mjs';
import { libraryRef } from '../examples/semantic/library-workspace.mjs';

const input = libraryInterfaceWorkspace;
const viewId = 'interface-contract';
const project = (doc = input(), options = {}) => projectNativeClassView(doc, viewId, { showInterfaces: true, ...options });
const native = (doc, id) => doc.model.resources[0].elements.find(element => element.id === id);
const visible = doc => doc.views.find(item => item.id === viewId).occurrences;
const issue = (code, check = () => true) => error =>
  error instanceof SemanticDataError && error.diagnostics.some(diagnostic => diagnostic.code === code && check(diagnostic));
const presentationId = (projection, id) => projection.nodes.find(item => item.occurrenceId === id).presentationId;

test('optional Interface mode binds the two concrete interface occurrences', () => {
  assert.throws(() => projectNativeClassView(input(), viewId), issue('native-class-metaclass-unavailable'));
  const projection = project();
  assert.deepEqual(projection.interfaces.map(binding => binding.interface), ['Recordable', 'Lendable'].map(libraryRef));
  const row = projection.interfaces[1];
  assert.equal(row.keyword, 'interface');
  assert.equal(row.visibilityRule, 'Interface-visibility');
  assert.equal(row.fullInterfaceValidation, false);
  assert.equal(projection.diagram.nodes.find(node => node.id === row.presentationId).kind, 'interface');
});

test('Interface member rows retain native Feature identities and the Operation mode', () => {
  const hidden = project(input(), { showAttributes: false });
  assert.equal(hidden.diagram.nodes.find(({ label }) => label === 'Lendable').attributes.length, 0);
  const bound = project(input(), { showOperations: true });
  const contract = bound.diagram.nodes.find(({ label }) => label === 'Lendable');
  assert.equal(contract.attributes[0].display, '+ reader: Member [1]');
  assert.equal(contract.operations[0].display, '+ lend()');
  assert(bound.members.some(item => item.presentationId === contract.id && item.element.ref === 'lend'));
});

test('native InterfaceRealization retains exact implementer, contract and owner roles', () => {
  const projection = project();
  const [realization] = projection.interfaceRealizations;
  assert.deepEqual(realization.implementingClassifier, libraryRef('Book'));
  assert.deepEqual(realization.contract, libraryRef('Lendable'));
  assert.deepEqual(realization.owner, libraryRef('Book'));
  assert.equal(realization.implementingOccurrenceId, 'book');
  assert.equal(realization.contractOccurrenceId, 'lendable');
  const edge = projection.diagram.edges.find(item => item.id === realization.presentationId);
  assert.equal(edge.realizationType, 'interface');
  assert.equal(edge.from, presentationId(projection, 'book'));
  assert.equal(edge.to, presentationId(projection, 'lendable'));
});

test('Interface Generalization uses the general Interface as its arrow target', () => {
  const projection = project(input(), { direction: 'left' });
  const specialization = projection.diagram.edges.find(item => item.kind === 'generalization');
  assert.equal(specialization.from, presentationId(projection, 'lendable'));
  assert.equal(specialization.to, presentationId(projection, 'recordable'));
});

test('Interface Feature visibility is checked even if attributes and glyphs are hidden', () => {
  const document = input();
  native(document, 'reader').properties.visibility = ['private'];
  visible(document).find(({ id }) => id === 'lendable').hidden = true;
  assert.throws(() => project(document, { showAttributes: false }),
    issue('Interface-visibility', ({ elementId, path }) => elementId === 'reader' && path.endsWith('/visibility')));
});

test('omitted public visibility is not inferred from a view title or classifier name', () => {
  const document = input();
  delete native(document, 'lend').properties.visibility;
  assert.throws(() => project(document), issue('Interface-visibility', ({ elementId }) => elementId === 'lend'));
});

test('extra client endpoints cannot be dropped to manufacture a binary realization', () => {
  const document = input();
  native(document, 'fulfills').properties.client = [{ ref: 'Book' }, { ref: 'Member' }];
  assert.throws(() => project(document), issue('native-interface-realization-multi-endpoint-unsupported'));
});

test('InterfaceRealization endpoint occurrences must be visible and unique in their view', () => {
  const document = input();
  visible(document).find(({ id }) => id === 'lendable').hidden = true;
  assert.throws(() => project(document), issue('native-interface-endpoint-occurrence-unavailable'));
  const duplicate = input();
  visible(duplicate).push({ id: 'other lendable', element: libraryRef('Lendable') });
  assert.throws(() => project(duplicate), issue('native-interface-endpoint-occurrence-unavailable'));
});

test('Interface options enforce the native edition and shared work budget', () => {
  assert.deepEqual(parseNativeInterfaceViewOptions({}), { showInterfaces: false, maxInterfaceSteps: 100000 });
  const doc = input();
  doc.model.umlVersion = '2.5';
  assert.throws(() => project(doc), issue('native-interface-view-version'));
  assert.throws(() => project(input(), { maxInterfaceSteps: 1 }), issue('native-interface-view-budget'));
});

test('public canonical input validates the supplier of an InterfaceRealization', () => {
  const projection = project();
  const invalid = structuredClone(projection.diagram);
  invalid.edges.find(edge => edge.realizationType === 'interface').to = presentationId(projection, 'book');
  assert(validate(invalid).diagnostics.some(({ code }) => code === 'interface-realization'));
});

test('both renderers label Interfaces and draw the realization target with a hollow triangle', async () => {
  for (const renderer of ['inkstick', 'excalidraw']) {
    const result = await renderNativeClassView(input(), viewId, { renderer, showInterfaces: true });
    assert.match(result.image.svg, /«interface»/);
    const { presentationId } = result.projection.interfaceRealizations[0];
    const svg = new DOMParser().parseFromString(result.image.svg, 'image/svg+xml');
    const edge = Array.from(svg.getElementsByTagName('g')).find(node => node.getAttribute('data-edge') === presentationId);
    assert.equal(edge.getAttribute('data-kind'), 'realization');
    assert.equal(edge.getAttribute('data-source-marker'), 'none');
    assert.equal(edge.getAttribute('data-target-marker'), 'triangle');
  }
});
