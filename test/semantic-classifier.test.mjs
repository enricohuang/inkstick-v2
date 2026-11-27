import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { NativeClassifierIndex, SemanticDataError, parseUmlModelJson } from '@inkstick/core';

const source = await readFile(new URL('../examples/semantic/sorter-classifier.model.json', import.meta.url), 'utf8');
const data = () => JSON.parse(source);
const resource = 'urn:example:parcel-sorter';
const identity = ref => ({ ref, resource });
const refs = (...names) => names.map(ref => ({ ref }));
const row = (input, id) => input.resources[0].elements.find(element => element.id === id);
const ids = rows => rows.map(row => row.ref).sort();
const query = (input = data(), options) => new NativeClassifierIndex(parseUmlModelJson(input), options);
const fails = code => error => error instanceof SemanticDataError && error.diagnostics.some(issue => issue.code === code);

test('native feature inheritance applies identity-based redefinition and visibility', () => {
  for (const umlVersion of ['2.5', '2.5.1']) {
    const input = data();
    input.umlVersion = umlVersion;
    const index = query(input);
    assert.deepEqual(ids(index.allFeatures(identity('BaseSorter'))), ['baselineRoute', 'cache', 'capacity']);
    const features = index.allFeatures(identity('SmartSorter'));
    assert.deepEqual(ids(features), ['capacity', 'fastRoute']);
    assert.ok(Object.isFrozen(features) && features.every(Object.isFrozen));
    assert.equal(index.inspectFeatures().status, 'pass-facet');
  }
});

test('slot eligibility also includes a private attribute of the ancestor', () => {
  const index = query();
  assert.deepEqual(ids(index.allSlottableFeatures(identity('SmartSorter'))), ['cache', 'capacity']);
  assert.ok(!ids(index.allFeatures(identity('SmartSorter'))).includes('cache'));
});

test('explicit substitution, native metaclass compatibility and model ancestry are separate queries', () => {
  const index = query();
  const child = identity('SmartSorter');
  const general = identity('BaseSorter');
  const contract = identity('Fallback');
  assert.deepEqual(index.parents(child), [general]);
  assert.deepEqual(index.allParents(child), [general]);
  assert.equal(index.conformsTo(child, general), true);
  assert.equal(index.conformsTo(child, contract), false);
  assert.equal(index.maySpecializeType(child, contract), true);
  assert.equal(index.isSubstitutableFor(child, contract), true);
  assert.equal(index.isSubstitutableFor(child, general), false);
});

test('native Interface queries preserve their dependency orientation and inheritance', () => {
  const input = data();
  const child = identity('SmartSorter');
  const index = query(input);
  assert.deepEqual(index.directlyRealizedInterfaces(child), []);
  assert.deepEqual(index.allRealizedInterfaces(child), [identity('Routing')]);
  assert.deepEqual(index.directlyUsedInterfaces(child), [identity('Intake')]);
  row(input, 'uses').properties = { client: refs('SmartSorter'), supplier: refs('Intake') };
  assert.deepEqual(query(input).allUsedInterfaces(child), []);
});

test('a non-Interface supplier excludes the entire Realization from the interface query', () => {
  const input = data();
  row(input, 'provides').properties.supplier = refs('Routing', 'Fallback');
  assert.deepEqual(query(input).allRealizedInterfaces(identity('SmartSorter')), []);
});

test('native finality and serialized feature membership can fail independently', () => {
  const input = data();
  row(input, 'BaseSorter').properties.isFinalSpecialization = [true];
  row(input, 'SmartSorter').properties.member = refs('fastRoute', 'capacity', 'baselineRoute');
  const index = query(input);
  assert.throws(() => index.allFeatures(identity('SmartSorter')), fails('classifier-feature-member-assertion'));
  const issues = index.inspectFeatures().diagnostics;
  assert.ok(issues.some(issue => issue.code === 'Classifier-non_final_parents' && issue.elementId === 'SmartSorter'));
  assert.equal(index.inspectFeatures().status, 'invalid');
});

test('native ancestry rejects cycles and reports finite work exhaustion', () => {
  assert.throws(() => query(data(), { maxSteps: 1 }), fails('classifier-work-budget-exhausted'));
  const input = data();
  row(input, 'BaseSorter').properties.generalization = refs('cycle');
  input.resources[0].elements.push({ id: 'cycle', metaclass: 'Generalization', properties: { general: refs('SmartSorter') } });
  assert.throws(() => query(input), fails('Classifier-no_cycles_in_generalization'));
});
