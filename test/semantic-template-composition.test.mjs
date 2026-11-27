import assert from 'node:assert/strict';
import test from 'node:test';
import {
  NativeClassifierIndex, NativeOwnershipRepository, NativeTemplateIndex, parseNativeClassifierCompositionRequests,
  SemanticDataError, serializeUmlModelJson,
} from '@inkstick/core';
import { catalogueCompositionModel } from '../examples/semantic/catalogue-template-composition.mjs';
import { catalogueRef, catalogueTemplateModel, catalogueUri, record, refs } from '../examples/semantic/catalogue-template-transfer.mjs';

const code = 'UML-7.3.3.4-invalid-effective-expansion';
const has = expected => error => error instanceof SemanticDataError && error.diagnostics.some(item => item.code === expected);
const element = (model, id) => model.resources[0].elements.find(item => item.id === id);
const query = (model = catalogueCompositionModel()) => new NativeTemplateIndex(model);
const compose = model => query(model).classifierComposition(catalogueRef('BookCatalogue'));

function checkedCatalogueModel(conforming) {
  const model = catalogueTemplateModel();
  element(model, 'Library').properties.packagedElement.push(...refs('LicensedRecord', 'IndexRecord'));
  element(model, 'Catalogue').properties.ownedBehavior = refs('indexContent');
  Object.assign(element(model, 'EntryFormal').properties, {
    allowSubstitutable: [true], constrainingClassifier: refs('LicensedRecord'),
  });
  element(model, 'Entry').properties.generalization = refs('formalGeneral');
  element(model, 'Book').properties[conforming ? 'generalization' : 'substitution'] = refs('bookContract');
  model.resources[0].elements.push(
    record('LicensedRecord', 'Class'),
    record('formalGeneral', 'Generalization', { general: refs('LicensedRecord') }),
    conforming
      ? record('bookContract', 'Generalization', { general: refs('LicensedRecord') })
      : record('bookContract', 'Substitution', { contract: refs('LicensedRecord') }),
    record('IndexRecord', 'OpaqueBehavior', { ownedParameter: refs('indexInput') }),
    record('indexInput', 'Parameter', { direction: ['in'], type: refs('LicensedRecord') }),
    record('indexContent', 'Activity', { node: refs('runIndex') }),
    record('runIndex', 'CallBehaviorAction', { behavior: refs('IndexRecord'), argument: refs('recordArgument') }),
    record('recordArgument', 'InputPin', { type: refs('Entry'), isUnique: [false] }),
  );
  return model;
}

test('each binding contributes one anonymous general while the source is preserved', () => {
  const model = catalogueCompositionModel();
  const before = serializeUmlModelJson(model);
  const composition = compose(model);
  const classifier = new NativeClassifierIndex(composition.evaluationModel);
  assert.deepEqual(composition.root, catalogueRef('BookCatalogue'));
  assert.deepEqual(composition.intermediates.map(item => item.binding.ref), ['BookBinding', 'PeriodicalBinding']);
  assert.deepEqual(classifier.allParents(composition.root), composition.intermediates.map(item => item.root));
  assert.deepEqual(element(composition.evaluationModel, 'BookCatalogue').properties.ownedAttribute, refs('sectionName'));
  assert.equal(classifier.allFeatures(composition.root).length, 7);
  for (const intermediate of composition.intermediates) {
    const resource = composition.evaluationModel.resources.find(item => item.uri === intermediate.root.resource);
    assert.equal(resource.elements.find(item => item.id === intermediate.root.ref).properties.name, undefined);
    assert.ok(resource.elements.every(item => item.metaclass !== 'Realization'));
  }
  assert.equal(serializeUmlModelJson(model), before);
});

test('copy references stay isolated even when several bindings use the same template', () => {
  const composition = compose();
  for (const intermediate of composition.intermediates) {
    const transfer = intermediate.transfer;
    const copied = id => transfer.resource.elements.find(item => item.id === transfer.copies.find(copy => copy.source.ref === id).copy.ref);
    assert.deepEqual(copied('entry').properties.type,
      [catalogueRef(intermediate.binding.ref === 'BookBinding' ? 'Book' : 'Periodical')]);
    assert.deepEqual(copied('related').properties.type, [intermediate.root]);
  }
  assert.equal(new Set(composition.intermediates.map(item => item.root.resource)).size, 2);
});

test('effective checks map invalid copied CallAction Types to the bound classifier', () => {
  const templates = query(checkedCatalogueModel(false));
  assert.equal(templates.binding(catalogueRef('BookBinding')).complete, true);
  const report = templates.inspectEffectiveTransfers();
  assert.equal(report.status, 'invalid');
  const issue = report.violations.find(issue => issue.effectiveDiagnostic.code === 'CallAction-argument_pins');
  assert.deepEqual(issue.binding, catalogueRef('BookBinding'));
  assert.deepEqual(issue.boundElement, catalogueRef('BookCatalogue'));
  assert.deepEqual(issue.source, catalogueRef('runIndex'));
  assert.match(issue.diagnostic.path, /properties\/templateBinding\/0$/);
  assert.equal(templates.inspect().status, 'invalid');
  assert.throws(() => new NativeOwnershipRepository(checkedCatalogueModel(false)), has(code));
  assert.ok(new NativeOwnershipRepository(checkedCatalogueModel(true)));
});

test('a composition-induced Generalization cycle is reported on its original binding', () => {
  const model = catalogueTemplateModel();
  element(model, 'Catalogue').properties.generalization = refs('backToBound');
  model.resources[0].elements.push(record('backToBound', 'Generalization', { general: refs('BookCatalogue') }));
  const report = query(model).inspectEffectiveTransfers();
  assert.equal(report.status, 'invalid');
  assert.ok(report.violations.some(item =>
    item.binding.ref === 'BookBinding' && item.effectiveDiagnostic.code === 'Classifier-no_cycles_in_generalization'));
});

test('an invalid effective binding edit leaves the published repository revision intact', () => {
  const model = checkedCatalogueModel(true);
  element(model, 'Library').properties.packagedElement.push(...refs('UnlicensedBook'));
  model.resources[0].elements.push(
    record('UnlicensedBook', 'Class', { substitution: refs('claimedContract') }),
    record('claimedContract', 'Substitution', { contract: refs('LicensedRecord') }),
  );
  const repo = new NativeOwnershipRepository(model);
  const snapshot = repo.snapshot();
  const edit = repo.beginTransaction();
  edit.setRecordProperty(catalogueUri, 'SelectBook', 'actual', refs('UnlicensedBook'));
  assert.throws(() => edit.commit(), has(code));
  assert.equal(repo.snapshot(), snapshot);
});

test('effective budgets and passive composition request parsing avoid partial results', () => {
  const templates = query();
  assert.throws(() => templates.classifierComposition(catalogueRef('BookCatalogue'), undefined, { maxSteps: 1 }),
    has('classifier-composition-work-budget-exhausted'));
  const report = new NativeTemplateIndex(catalogueCompositionModel(), { maxTemplateBindings: 1 }).inspectEffectiveTransfers();
  assert.equal(report.status, 'inconclusive');
  assert.equal(report.checked, 0);
  assert.deepEqual(parseNativeClassifierCompositionRequests([catalogueRef('BookCatalogue')]), [catalogueRef('BookCatalogue')]);
  assert.throws(() => parseNativeClassifierCompositionRequests(Array(65).fill(catalogueRef('BookCatalogue'))),
    has('classifier-composition-request-limit'));
});
