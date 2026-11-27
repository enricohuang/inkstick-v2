import assert from 'node:assert/strict';
import test from 'node:test';
import {
  NativePinIndex, SemanticDataError, getUmlMetamodelCatalog, parseNativeNodeQueryRequests,
} from '@inkstick/core';
import { parcelActionModel, parcelNodeRequests } from '../examples/semantic/parcel-action-queries.mjs';

const record = (model, id) => model.resources[0].elements.find(item => item.id === id);
const nodes = result => result.nodes.map(item => item.ref);
const has = (code, path) => error => error instanceof SemanticDataError &&
  error.diagnostics.some(item => item.code === code && (path === undefined || item.path === path));

test('structured Action queries distinguish recursive ownership and direct edge boundaries', () => {
  for (const version of ['2.5', '2.5.1']) {
    const index = new NativePinIndex(parcelActionModel(version));
    assert.equal(index.inspect().status, 'pass-facet');
    const results = index.queryMany(parcelNodeRequests);
    assert.deepEqual(results.map(nodes), [
      ['scan', 'decode'],
      ['label', 'address', 'decode', 'raw', 'parsed'],
      ['decode', 'label', 'parsed'],
      ['decode', 'address', 'raw'],
    ]);
    for (const result of results) {
      const rule = getUmlMetamodelCatalog(version).definition(result.nativeOperation);
      assert.equal(result.sourceOwner, 'StructuredActivityNode');
      assert.equal(result.sourcePath, rule.sourcePath);
    }
    assert.ok(Object.isFrozen(results));
  }
});

test('native Pin flags use explicit uniqueness and control type', () => {
  const model = parcelActionModel();
  record(model, 'label').properties.isUnique = [true];
  record(model, 'label').properties.isControl = [true];
  const report = new NativePinIndex(model).inspect();
  assert.equal(report.status, 'invalid');
  for (const rule of ['Pin-not_unique', 'Pin-control_pins']) {
    assert.equal(report.decisions.find(item => item.element.ref === 'label' && item.rule === rule).value, false);
  }
});

test('an input Pin cannot send tokens outside its enclosing structured Action', () => {
  const model = parcelActionModel();
  record(model, 'load').properties.target = [{ ref: 'finish' }];
  const report = new NativePinIndex(model).inspect();
  const rule = report.decisions.find(item => item.element.ref === 'label' &&
    item.rule === 'InputPin-outgoing_edges_structured_only');
  assert.equal(report.status, 'invalid');
  assert.equal(rule.value, false);
});

test('a node query validates the entire passive request before returning an array', () => {
  const index = new NativePinIndex(parcelActionModel());
  assert.throws(() => index.queryMany([
    ...parcelNodeRequests, { ...parcelNodeRequests[0], query: 'unknown' },
  ]), has('native-node-query-unavailable', '/options/nodeQueries/4/query'));
  let read = false;
  const request = {
    node: { ref: 'scan' },
    get query() { read = true; return 'allActions'; },
  };
  assert.throws(() => parseNativeNodeQueryRequests([request]), has('non-passive-node-query'));
  assert.equal(read, false);
});

test('a Pin work budget is shared by the whole node-query request', () => {
  const index = new NativePinIndex(parcelActionModel(), { maxSteps: 30 });
  assert.equal(index.queryMany(parcelNodeRequests.slice(0, 1)).length, 1);
  assert.throws(() => index.queryMany(parcelNodeRequests), has('pin-work-budget-exhausted'));
  assert.equal(index.inspect().status, 'inconclusive');
});
