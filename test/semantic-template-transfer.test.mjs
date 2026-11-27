import assert from 'node:assert/strict';
import test from 'node:test';
import { NativeTemplateIndex, parseNativeTemplateTransferRequests, SemanticDataError, serializeUmlModelJson } from '@inkstick/core';
import { catalogueRef, catalogueTemplateModel, catalogueUri, record, refs } from '../examples/semantic/catalogue-template-transfer.mjs';

const locate = (model, id) => model.resources[0].elements.find(element => element.id === id);
const has = (code, category) => error => error instanceof SemanticDataError &&
  error.diagnostics.some(item => item.code === code && (!category || item.category === category));
const copyId = (transfer, source) => transfer.copies.find(item => item.source.ref === source).copy;
const copied = (transfer, source) => transfer.resource.elements.find(element => element.id === copyId(transfer, source).ref);
const transfer = (model = catalogueTemplateModel()) => new NativeTemplateIndex(model).transfer(catalogueRef('BookBinding'));

test('transfer substitutes owned references and redirects references to the copied root', () => {
  const model = catalogueTemplateModel();
  const before = serializeUmlModelJson(model);
  const result = transfer(model);
  assert.deepEqual(copied(result, 'entry').properties.type, [catalogueRef('Book')]);
  assert.deepEqual(copied(result, 'result').properties.type, [catalogueRef('Book')]);
  assert.deepEqual(copied(result, 'related').properties.type, [result.root]);
  assert.deepEqual(result.appliedSteps, [1, 3, 4]);
  assert.deepEqual(result.removed.map(item => item.source.ref).sort(), ['Entry', 'EntryFormal', 'Signature']);
  assert.equal(result.canonicalModel, false);
  assert.equal(serializeUmlModelJson(model), before);
  assert.ok(Object.isFrozen(result.resource.elements));
});

test('a compatible omitted actual uses its default and an unbound copy retains its formal', () => {
  const model = catalogueTemplateModel();
  model.resources[0].elements = model.resources[0].elements.filter(element => element.id !== 'SelectBook');
  delete locate(model, 'BookBinding').properties.parameterSubstitution;
  const partial = transfer(model);
  assert.equal(partial.complete, false);
  assert.deepEqual(partial.removed, []);
  assert.deepEqual(copied(partial, 'entry').properties.type, [copyId(partial, 'Entry')]);
  locate(model, 'EntryFormal').properties.default = refs('Book');
  const completed = transfer(model);
  assert.equal(completed.actuals[0].origin, 'default');
  assert.deepEqual(copied(completed, 'entry').properties.type, [catalogueRef('Book')]);
});

test('resource and copy identities are deterministic and avoid occupied resources', () => {
  const model = catalogueTemplateModel();
  const result = transfer(model);
  model.resources[0].elements.reverse();
  assert.deepEqual(transfer(model), result);
  model.resources.push({ uri: result.resource.uri, elements: [record('Archive', 'Package')] });
  const occupied = transfer(model);
  assert.equal(occupied.resource.uri, result.resource.uri + ':copy');
  assert.equal(occupied.root.ref, result.root.ref);
});

test('equivalent Generalizations apply the actuals for each inherited formal', () => {
  const model = catalogueTemplateModel();
  locate(model, 'Library').properties.packagedElement.push(...refs('Collection', 'Periodical'));
  locate(model, 'Catalogue').properties.generalization = refs('collectionParent');
  locate(model, 'Signature').properties.extendedSignature = refs('CollectionSignature');
  locate(model, 'BookBinding').properties.parameterSubstitution.push(...refs('SelectPeriodical'));
  model.resources[0].elements.push(
    record('Periodical', 'Class'),
    record('Collection', 'Class', {
      ownedTemplateSignature: refs('CollectionSignature'), ownedAttribute: refs('example'),
    }),
    record('CollectionSignature', 'RedefinableTemplateSignature', { ownedParameter: refs('ExampleFormal') }),
    record('ExampleFormal', 'ClassifierTemplateParameter', {
      allowSubstitutable: [false], ownedParameteredElement: refs('Example'),
    }),
    record('Example', 'Class', { name: ['Example'] }),
    record('example', 'Property', { type: refs('Example') }),
    record('collectionParent', 'Generalization', { general: refs('Collection') }),
    record('SelectPeriodical', 'TemplateParameterSubstitution', { formal: refs('ExampleFormal'), actual: refs('Periodical') }),
  );
  const result = transfer(model);
  const [parent] = result.equivalentGenerals;
  assert.deepEqual(result.appliedSteps, [1, 2, 3, 4]);
  assert.deepEqual(copied(result, 'collectionParent').properties.general, [parent.root]);
  assert.deepEqual(copied(parent, 'example').properties.type, [catalogueRef('Periodical')]);
  assert.throws(() => new NativeTemplateIndex(model, { maxTemplateBindings: 1 }).transfer(catalogueRef('BookBinding')),
    has('template-equivalent-context-budget-exhausted', 'inconclusive'));
});

test('an Operation and its method get separate copies with reciprocal references', () => {
  const model = catalogueTemplateModel();
  locate(model, 'Library').properties.packagedElement.push(...refs('Finder'));
  model.resources[0].elements.push(
    record('Finder', 'Class', { ownedOperation: refs('Find', 'FindBook'), ownedBehavior: refs('FindBody') }),
    record('Find', 'Operation', { method: refs('FindBody'), ownedTemplateSignature: refs('FindSignature') }),
    record('FindSignature', 'TemplateSignature', { ownedParameter: refs('FindFormal') }),
    record('FindFormal', 'ClassifierTemplateParameter', { allowSubstitutable: [false], ownedParameteredElement: refs('Requested') }),
    record('Requested', 'Class', { name: ['Requested'] }),
    record('FindBody', 'OpaqueBehavior', { ownedTemplateSignature: refs('BodySignature'), body: ['Use library index'] }),
    record('BodySignature', 'RedefinableTemplateSignature', { ownedParameter: refs('BodyFormal') }),
    record('BodyFormal', 'ClassifierTemplateParameter', { allowSubstitutable: [false], ownedParameteredElement: refs('Query') }),
    record('Query', 'Class', { name: ['Query'] }),
    record('FindBook', 'Operation', { templateBinding: refs('FindBinding') }),
    record('FindBinding', 'TemplateBinding', { signature: refs('FindSignature'), parameterSubstitution: refs('FindSubstitution') }),
    record('FindSubstitution', 'TemplateParameterSubstitution', { formal: refs('FindFormal'), actual: refs('Book') }),
  );
  const result = new NativeTemplateIndex(model).transfer(catalogueRef('FindBinding'));
  const [method] = result.equivalentMethods;
  assert.deepEqual(method.parameterCorrespondence,
    [{ operationFormal: catalogueRef('FindFormal'), methodFormal: catalogueRef('BodyFormal') }]);
  assert.deepEqual(copied(result, 'Find').properties.method, [method.root]);
  assert.deepEqual(copied(method, 'FindBody').properties.specification, [result.root]);
  assert.deepEqual(copied(method, 'FindBody').properties.body, ['Use library index']);
});

test('transfer reports malformed requests, unsupported combinations and exhausted work', () => {
  const model = catalogueTemplateModel();
  assert.throws(() => new NativeTemplateIndex(model).transfer(catalogueRef('BookBinding'), undefined, { maxSteps: 1 }),
    has('template-transfer-work-budget-exhausted', 'inconclusive'));
  assert.throws(() => new NativeTemplateIndex(model).transfer(catalogueRef('Catalogue')),
    has('template-transfer-binding-required', 'malformed-transport'));
  locate(model, 'BookCatalogue').properties.ownedAttribute = refs('notes');
  model.resources[0].elements.push(record('notes', 'Property', { type: refs('Book') }));
  assert.throws(() => transfer(model), has('template-transfer-kind-combination-required', 'unsupported-capability'));
  assert.deepEqual(parseNativeTemplateTransferRequests(JSON.stringify([catalogueRef('BookBinding')])),
    [{ resource: catalogueUri, ref: 'BookBinding' }]);
  assert.throws(() => parseNativeTemplateTransferRequests(Array(65).fill(catalogueRef('BookBinding'))),
    has('template-transfer-request-limit', 'inconclusive'));
});
