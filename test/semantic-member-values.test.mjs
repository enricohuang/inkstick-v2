import assert from 'node:assert/strict';
import test from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import {
  prepareNativeClassViewArtifacts, projectNativeClassView, parseNativeMemberValueOptions,
  SemanticDataError, rendererNames,
} from '@inkstick/core';
import { parcelDefaultsWorkspace } from '../examples/semantic/parcel-defaults.mjs';
import { catalogueTemplateWorkspace } from '../examples/semantic/catalogue-template-view.mjs';
import { catalogueRef, record, refs } from '../examples/semantic/catalogue-template-transfer.mjs';

const options = { showMemberValues: true, showInheritedMembers: true, showOperations: true };
const project = (workspace = parcelDefaultsWorkspace(), chosen = options) =>
  projectNativeClassView(workspace, 'parcel-defaults', chosen);
const element = (workspace, id) => workspace.model.resources[0].elements.find(item => item.id === id);
const failure = (code, category) => error => error instanceof SemanticDataError &&
  error.diagnostics.some(item => item.code === code && (category === undefined || item.category === category));
const baseRow = (view, id) =>
  view.memberValues.find(binding => binding.occurrenceId === 'Parcel' && binding.member.ref === id);

test('six literal kinds expose their native denotation, escaping and stored scalar status', () => {
  const source = parcelDefaultsWorkspace();
  const before = structuredClone(source);
  const view = project(source);
  assert.deepEqual(source, before);
  const expected = {
    description: ['LiteralString', JSON.stringify('Keep "upright"\nif wet'), true],
    fragile: ['LiteralBoolean', 'false', false],
    coverage: ['LiteralReal', '12.5', true],
    retryLimit: ['LiteralUnlimitedNatural', '*', true],
    instructions: ['LiteralNull', 'null', false],
    attempts: ['LiteralInteger', '2', true],
  };
  for (const [id, literal] of Object.entries(expected)) {
    const { defaultValue } = baseRow(view, id);
    assert.deepEqual([defaultValue.metaclass, defaultValue.text, defaultValue.scalarStored], literal, id);
  }
  assert.equal(baseRow(view, 'instructions').defaultValue.cardinality, '0');
  assert.equal(baseRow(view, 'coverage').defaultValue.cardinality, '1');
  element(source, 'notFragile').properties.value = [false];
  assert.equal(baseRow(project(source), 'fragile').defaultValue.scalarStored, true);
});

test('Operation spans include defaults and modifiers in original Parameter order', () => {
  const projection = project();
  const operation = projection.operations.find(row => row.occurrenceId === 'Parcel');
  assert.deepEqual(operation.parameters.map(item => [item.parameter.ref, item.direction]), [
    ['attempts', 'in'], ['accepted', 'out'], ['label', 'inout'], ['handling', 'in'],
  ]);
  for (const row of [...operation.parameters, operation.result]) {
    assert.equal(operation.text.slice(row.start, row.end), row.text);
  }
  assert.match(operation.text, /attempts: Integer \[1\] = 2 \{stream\}/);
  assert.match(operation.text, /accepted: Boolean \[1\] \{exception\}/);
  assert.match(operation.text, /handling: Parcel \[1\] \{effect=read\}/);
  assert.match(operation.text, /\{query\}$/);
  assert.equal(projection.diagram.nodes[0].operations[0].static, true);
  assert.equal(operation.result.direction, 'return');
  assert.deepEqual(baseRow(projection, 'label').parameterFlags.stored, ['isStream']);
});

test('inherited value rows retain native identity while view-specific edits refresh captions', () => {
  const workspace = parcelDefaultsWorkspace();
  element(workspace, 'description').properties.name = ['route description'];
  element(workspace, 'note').properties.value = ['New note'];
  const projection = project(workspace);
  const [base, derived] = projection.diagram.nodes;
  for (const item of [base, derived]) {
    assert.match(item.attributes.find(row => row.name === 'description').display, /route description.*"New note"/);
  }
  const binding = projection.memberValues.find(row => row.occurrenceId === 'ExpressParcel' && row.member.ref === 'description');
  assert.equal(binding.defaultValue.element.ref, 'note');
  assert.equal(binding.viewClassifier.ref, 'ExpressParcel');
});

test('a bound Template resolves both the row Type and the default literal Type', () => {
  const workspace = catalogueTemplateWorkspace();
  element(workspace, 'entry').properties.defaultValue = refs('ExampleDefault');
  workspace.model.resources[0].elements.push(
    record('ExampleDefault', 'LiteralString', { type: refs('Entry'), value: ['sample'] }),
  );
  workspace.views[0].occurrences = workspace.views[0].occurrences.filter(item => item.id === 'books');
  const projection = projectNativeClassView(workspace, 'catalogue-templates', { ...options, showTemplates: true });
  const entry = projection.memberValues.find(row => row.member.ref === 'entry');
  assert.deepEqual(entry.declaredType, catalogueRef('Entry'));
  assert.deepEqual(entry.effectiveType, catalogueRef('Book'));
  assert.deepEqual(entry.defaultValue.declaredValueType, catalogueRef('Entry'));
  assert.deepEqual(entry.defaultValue.valueType, catalogueRef('Book'));
  assert.match(projection.diagram.nodes[0].attributes[0].display, /entry: Book \[1\] = "sample"/);
});

test('nonliteral defaults refuse without changing the source Property or executing its body', () => {
  const workspace = parcelDefaultsWorkspace();
  Object.assign(element(workspace, 'note'), {
    metaclass: 'OpaqueExpression', properties: { body: ['throw new Error("body")'], language: ['JavaScript'] },
  });
  const before = structuredClone(workspace);
  assert.throws(() => project(workspace), failure('native-default-notation-unsupported', 'unsupported-capability'));
  assert.deepEqual(workspace, before);
});

test('qualified defaults distinguish custom, disjoint standard and cross-numeric Types', () => {
  const workspace = parcelDefaultsWorkspace();
  const type = name => workspace.model.resources[1].elements.find(item => item.id === name);
  const ref = name => ({ resource: workspace.model.resources[1].uri, ref: type(name).id });
  element(workspace, 'description').properties.type = [ref('Boolean')];
  assert.throws(() => project(workspace), failure('native-default-type-incompatible', 'invalid-model'));
  element(workspace, 'description').properties.type = [ref('String')];
  element(workspace, 'coverage').properties.type = [ref('Integer')];
  assert.throws(() => project(workspace), failure('native-default-type-inconclusive', 'inconclusive'));
  element(workspace, 'coverage').properties.type = [ref('Real')];
  element(workspace, 'Shipping').properties.packagedElement.push(...refs('LocalString'));
  workspace.model.resources[0].elements.push(record('LocalString', 'PrimitiveType', { name: ['String'] }));
  element(workspace, 'description').properties.type = refs('LocalString');
  delete element(workspace, 'note').properties.type;
  assert.throws(() => project(workspace), failure('native-default-type-inconclusive', 'inconclusive'));
  element(workspace, 'note').properties.type = refs('LocalString');
  const resulting = baseRow(project(workspace), 'description');
  assert.equal(resulting.defaultValue.valueType.ref, 'LocalString');
  assert.equal(resulting.effectiveType.resource, workspace.model.resources[0].uri);
});

test('legacy mode and work limits retain structured diagnostics', () => {
  assert.throws(() => project(parcelDefaultsWorkspace(), { ...options, showMemberValues: false }),
    failure('native-property-notation-unavailable', 'unsupported-capability'));
  assert.throws(() => project(parcelDefaultsWorkspace(), { ...options, maxValueSteps: 2 }),
    failure('native-member-value-budget', 'inconclusive'));
  assert.throws(() => parseNativeMemberValueOptions({ showMemberValues: 'yes' }),
    failure('native-member-value-options', 'malformed-transport'));
});

test('artifact bundles retain literal rows in both rendering backends', async () => {
  for (const renderer of rendererNames) {
    const bundle = await prepareNativeClassViewArtifacts(parcelDefaultsWorkspace(), 'parcel-defaults', { ...options, renderer });
    const projection = JSON.parse(bundle.files.find(file => file.fileName === 'projection.json').content);
    assert.equal(baseRow(projection, 'attempts').defaultValue.text, '2');
    const image = bundle.files.find(file => file.fileName === 'view.svg').content;
    const xml = new DOMParser().parseFromString(image, 'image/svg+xml');
    const words = Array.from(xml.getElementsByTagName('text'), node => node.textContent).join(' ');
    assert.ok(words.includes(JSON.stringify('Keep "upright"\nif wet')));
    assert.match(words, /effect=read/);
  }
});
