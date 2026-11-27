import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { NativeOclIndex, NativeOperationIndex, NativeReferenceRelations } from '@inkstick/core';

const sample = name => readFile(new URL(`../examples/semantic/${name}.model.json`, import.meta.url), 'utf8');
const [methods, includes] = await Promise.all([sample('parcel-method'), sample('returns-includes')]);
const method = () => JSON.parse(methods);
const include = () => JSON.parse(includes);
const entry = (model, id) => model.resources[0].elements.find(element => element.id === id);
const refs = (...names) => names.map(ref => ({ ref }));
const codes = result => result.diagnostics.map(issue => issue.code);

test('two native Behavior rules inspect Class and BehavioredClassifier roles in both releases', () => {
  for (const umlVersion of ['2.5', '2.5.1']) {
    const model = { ...method(), umlVersion };
    const index = new NativeOclIndex(model);
    assert.equal(index.inspectClassBehaviors().status, 'pass-facet');
    const invalid = structuredClone(model);
    entry(invalid, 'Sorter').properties.classifierBehavior = refs('Routing');
    const report = new NativeOclIndex(invalid).inspectClassBehaviors();
    assert.deepEqual(codes(report), ['Class-passive_class', 'BehavioredClassifier-class_behavior']);
    assert.ok(report.diagnostics.every(issue => issue.elementId === 'Sorter' && issue.path === '/resources/0/elements/0'));
  }
});

test('an active class can designate a separate behavior with no specification', () => {
  const input = method();
  const sorter = entry(input, 'Sorter');
  sorter.properties.isActive = [true];
  sorter.properties.ownedBehavior.push(...refs('SortingCycle'));
  sorter.properties.classifierBehavior = refs('SortingCycle');
  input.resources[0].elements.push({ id: 'SortingCycle', metaclass: 'OpaqueBehavior', properties: {} });
  assert.equal(new NativeOclIndex(input).inspectClassBehaviors().status, 'pass-facet');
});

test('Operation reports include the native class constraint results and expose the same evaluator', () => {
  const input = method();
  entry(input, 'Sorter').properties.isActive = [true];
  entry(input, 'Sorter').properties.classifierBehavior = refs('Routing');
  const operations = new NativeOperationIndex(input);
  assert.deepEqual(codes(operations.inspect()), ['BehavioredClassifier-class_behavior']);
  assert.equal(operations.ocl(), operations.ocl());
  assert.deepEqual(codes(operations.ocl().inspectRules()), codes(operations.inspect()));
});

test('native name presence permits an explicit empty string and rejects an absent value', () => {
  const input = include();
  entry(input, 'ConfirmReceipt').properties.name = [''];
  delete entry(input, 'FindOrder').properties.name;
  const report = new NativeOclIndex(input).inspectRules();
  assert.deepEqual(report.diagnostics.map(issue => [issue.code, issue.elementId]), [['UseCase-must_have_name', 'FindOrder']]);
});

test('the no self-inclusion rule checks each native receiver in a finite cycle', () => {
  const input = include();
  entry(input, 'FindOrder').properties.include = refs('ReturnAgain');
  input.resources[0].elements.push({ id: 'ReturnAgain', metaclass: 'Include', properties: { addition: refs('ReturnItem') } });
  const report = new NativeOclIndex(input).inspectRules();
  assert.equal(report.status, 'invalid');
  assert.deepEqual(report.diagnostics.map(issue => [issue.code, issue.elementId]),
    ['ReturnItem', 'ConfirmReceipt', 'IssueRefund', 'FindOrder'].map(id => ['UseCase-cannot_include_self', id]));
});

test('a generalization set with different general classifiers violates its native invariant', () => {
  const input = method();
  const classRecord = (id, generalization) => ({ id, metaclass: 'Class', properties: { ...(generalization && { generalization: refs(generalization) }) } });
  input.resources[0].elements.push(classRecord('SmallBox', 'SmallGeneral'), classRecord('LargeBox', 'LargeGeneral'), classRecord('Container'), classRecord('ParcelType'),
    { id: 'SmallGeneral', metaclass: 'Generalization', properties: { general: refs('Container') } },
    { id: 'LargeGeneral', metaclass: 'Generalization', properties: { general: refs('ParcelType') } },
    { id: 'BoxOptions', metaclass: 'GeneralizationSet', properties: { generalization: refs('SmallGeneral', 'LargeGeneral') } });
  assert.deepEqual(codes(new NativeOclIndex(input).inspectRules()), ['GeneralizationSet-generalization_same_classifier']);
});

test('exhausted inspection returns a bounded rule diagnostic', () => {
  const relationIndex = new NativeReferenceRelations(method());
  const report = new NativeOclIndex(relationIndex, { maxSteps: 1 }).inspectRules();
  assert.equal(report.status, 'inconclusive');
  assert.ok(report.diagnostics[0].message.startsWith('Class-passive_class:'));
});
