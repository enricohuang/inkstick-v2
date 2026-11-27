import assert from 'node:assert/strict';
import test from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import {
  exportUmlDiagramXmi, getNativeStructuralUmlDiCapabilities, getUmlDiagramInterchangeCatalog,
  importUmlDiagramXmi, renderNativeClassView, SemanticDataError, umlDiagramXmiProfile, UmlDiagramIndex,
} from '@inkstick/core';
import { libraryAssociationWorkspace } from '../examples/semantic/library-association-view.mjs';
import { libraryInterfaceWorkspace } from '../examples/semantic/library-interface-view.mjs';
import { libraryOperationWorkspace } from '../examples/semantic/library-operation-view.mjs';
import { libraryStructuralWorkspace } from '../examples/semantic/library-structural-types.mjs';
import { measuredLibraryView } from '../examples/semantic/library-measured-umldi.mjs';

const U = 'http://www.omg.org/spec/UML/20161101/UMLDI.xmi';
const owned = U + '#UMLDiagramElement-ownedElement';
const resource = 'urn:example:library-measured-diagram';
const options = { umlDi: { resource, diagramId: 'LibraryView' } };
const catalog = getUmlDiagramInterchangeCatalog();
const element = (view, ref) => view.document.resources[0].elements.find(entry => entry.id === ref);
const prop = (element, field) => {
  const { identity } = catalog.property(element.metaclass, field);
  return element.properties[identity.source + '#' + identity.ref];
};
const data = (element, field) => prop(element, field).map(atom =>
  Object.values(atom.properties).map(values => Number(values[0].real)));
const code = expected => error => error instanceof SemanticDataError && error.diagnostics.some(item => item.code === expected);

test('the measured view option creates an explicit document without changing prior render results', async () => {
  const workspace = libraryOperationWorkspace();
  const original = await renderNativeClassView(workspace, 'catalogue', { showOperations: true });
  const measured = await measuredLibraryView();
  assert.equal(original.umlDi, undefined);
  assert.deepEqual(original.projection, measured.projection);
  assert.equal(original.image.svg, measured.image.svg);
  assert.equal(measured.umlDi.diagram.ref, 'LibraryView');
  assert.equal(measured.umlDi.document.format, 'inkstick.uml-diagrams');
  assert.deepEqual(measured.umlDi.document.model, workspace.model);
  assert.equal(getNativeStructuralUmlDiCapabilities().option, 'umlDi');
});

test('measured classifier shapes, names and members own qualified bounds in both backends', async () => {
  for (const renderer of ['inkstick', 'excalidraw']) {
    const { umlDi, image } = await measuredLibraryView({ renderer });
    const classifier = umlDi.bindings.classifiers.find(item => item.kind === 'classifier' && item.element.ref === 'Book');
    const placed = image.layout.nodes.find(node => node.node.id === classifier.presentationId);
    const shape = element(umlDi, classifier.diagram.ref);
    assert.deepEqual(shape.metaclass, { source: U, ref: 'UMLClassifierShape' });
    assert.deepEqual(data(shape, 'bounds'), [[placed.x, placed.y, placed.width, placed.height]]);
    assert.equal(prop(shape, 'modelElement')[0].ref, 'Book');
    const operation = umlDi.bindings.classifiers.find(item => item.memberKey === 'operations.0');
    const row = element(umlDi, operation.diagram.ref);
    assert.equal(row.metaclass.ref, 'UMLNameLabel');
    assert.match(prop(row, 'text').join(' '), /reserve\(/);
    const [[x, y, width, height]] = data(row, 'bounds');
    assert.ok(y >= placed.y + placed.headerHeight && y + height <= placed.y + placed.height);
    assert.equal(x, placed.x);
    assert.equal(width, placed.width);
    assert.equal(operation.element.ref, 'reserve');
    assert.ok(Object.isFrozen(umlDi.bindings.classifiers));
  }
});

test('visual Package containment owns diagram fragments independently of UML model ownership', async () => {
  const workspace = libraryOperationWorkspace();
  workspace.views.at(-1).occurrences.find(item => item.id === 'rare book').parent = undefined;
  const { umlDi } = await renderNativeClassView(workspace, 'catalogue', options);
  const classifier = ref => umlDi.presentations.find(item => item.element.ref === ref).diagram.ref;
  const pack = element(umlDi, classifier('Library'));
  assert.deepEqual(pack.properties[owned].map(item => item.ref), [
    'container_name_' + umlDi.presentations.find(item => item.element.ref === 'Library').presentationId,
    classifier('Book'),
  ]);
  const frame = element(umlDi, umlDi.diagram.ref);
  assert.ok(frame.properties[owned].some(item => item.ref === classifier('RareBook')));
  assert.deepEqual(umlDi.document.model, workspace.model);
});

test('Generalization preserves exact native ends and the ordered measured route', async () => {
  const { umlDi, image, projection } = await measuredLibraryView();
  const native = projection.relationships.find(item => item.element.ref === 'specializesBook');
  const binding = umlDi.bindings.relationships.find(item => item.element.ref === 'specializesBook' && item.kind === 'relationship');
  const edge = element(umlDi, binding.diagram.ref);
  const route = image.layout.edges.find(item => item.edge.id === native.presentationId).points;
  assert.deepEqual(data(edge, 'waypoint'), route.map(point => [point.x, point.y]));
  assert.equal(umlDi.presentations.find(item => item.diagram.ref === binding.source.ref).element.ref, 'RareBook');
  assert.equal(umlDi.presentations.find(item => item.diagram.ref === binding.target.ref).element.ref, 'Book');
});

test('InterfaceRealization binds its implementing Class and Interface contract', async () => {
  const { umlDi } = await renderNativeClassView(libraryInterfaceWorkspace(), 'interface-contract', {
    ...options, showInterfaces: true,
  });
  const binding = umlDi.bindings.relationships.find(item => item.element.ref === 'fulfills' && item.kind === 'relationship');
  assert.equal(umlDi.presentations.find(item => item.diagram.ref === binding.source.ref).element.ref, 'Book');
  assert.equal(umlDi.presentations.find(item => item.diagram.ref === binding.target.ref).element.ref, 'Lendable');
});

test('Enumeration literals map to named member rows with each native identity', async () => {
  const { umlDi } = await renderNativeClassView(libraryStructuralWorkspace(), 'storage-types', {
    ...options, showStructuralTypes: true,
  });
  const rows = umlDi.bindings.classifiers.filter(item => item.memberKey?.startsWith('body.'));
  assert.deepEqual(rows.map(item => [item.element.ref, item.memberKey, element(umlDi, item.diagram.ref).metaclass.ref]),
    [['Current', 'body.0', 'UMLNameLabel'], ['Waiting', 'body.1', 'UMLNameLabel']]);
});

test('paired captions carry real native Property bindings into UMLDI', async () => {
  const { umlDi } = await measuredLibraryView({ associations: true });
  const captions = umlDi.bindings.relationships.filter(item => item.kind === 'end-role' || item.kind === 'end-multiplicity');
  assert.deepEqual(captions.map(item => [item.position, item.element.ref, element(umlDi, item.diagram.ref).metaclass.ref]), [
    ['source-primary', 'bookEnd', 'UMLAssociationEndLabel'],
    ['source-secondary', 'bookEnd', 'UMLMultiplicityLabel'],
    ['target-primary', 'memberEnd', 'UMLAssociationEndLabel'],
    ['target-secondary', 'memberEnd', 'UMLMultiplicityLabel'],
  ]);
});

test('a configured exchange reopens the same diagram and primary XML includes endpoints and waypoints', async () => {
  const { umlDi } = await measuredLibraryView({ associations: true });
  const bundle = exportUmlDiagramXmi(umlDi.document, { profile: umlDiagramXmiProfile });
  const reopened = importUmlDiagramXmi(bundle);
  assert.deepEqual(reopened.document, umlDi.document);
  assert.equal(new UmlDiagramIndex(reopened.document).projectBindings(umlDi.diagram).occurrences.length,
    umlDi.document.resources[0].elements.length);
  const xml = bundle.resources.find(item => item.uri === resource).xml;
  const primary = new DOMParser().parseFromString(xml, 'application/xml');
  const all = Array.from(primary.getElementsByTagName('*'));
  const xmi = 'http://www.omg.org/spec/XMI/20131001';
  const edge = all.find(item => item.getAttributeNS(xmi, 'type')?.split(':').at(-1) === 'UMLEdge');
  assert.ok(edge);
  const binding = umlDi.bindings.relationships.find(item => item.kind === 'association');
  const children = Array.from(edge.childNodes);
  assert.equal(children.find(item => item.nodeName === 'source').getAttributeNS(xmi, 'idref'), binding.source.ref);
  assert.equal(children.find(item => item.nodeName === 'target').getAttributeNS(xmi, 'idref'), binding.target.ref);
  assert.ok(children.filter(item => item.nodeName === 'waypoint').length >= 2);
});

test('malformed options, exhausted mapping and generated identity collision stop output', async () => {
  const workspace = libraryAssociationWorkspace();
  const project = umlDi => renderNativeClassView(workspace, 'loans', { showAssociations: true, umlDi });
  await assert.rejects(project({ resource: 'relative' }), code('structural-umldi-options'));
  await assert.rejects(project({ resource, maxSteps: 1 }),
    error => error.diagnostic?.code === 'native-validation-work-budget-exhausted');
  const mapped = await project({ resource });
  const exact = await project({ resource, maxSteps: mapped.umlDi.work.usedSteps });
  assert.equal(exact.umlDi.work.usedSteps, mapped.umlDi.work.usedSteps);
  assert.deepEqual(exact.umlDi.document, mapped.umlDi.document);
  const nativeUri = workspace.model.resources[0].uri;
  await assert.rejects(project({ resource: nativeUri, diagramId: 'Book' }), code('structural-umldi-view-identity'));
});
