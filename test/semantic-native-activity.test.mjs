import assert from 'node:assert/strict';
import test from 'node:test';
import { NativeActivityIndex, SemanticDataError, getUmlMetamodelCatalog } from '@inkstick/core';
import { parcelActivityModel, parcelActivityRef } from '../examples/semantic/parcel-activity-inspection.mjs';

const record = (model, id) => model.resources[0].elements.find(item => item.id === id);
const refs = (...ids) => ids.map(ref => ({ ref }));
const report = (model = parcelActivityModel(), options) => new NativeActivityIndex(model, options).inspect();
const decision = (view, ref, rule) => view.decisions.find(item => item.element.ref === ref && item.rule === rule);

test('Activity nodes retain resource-qualified containment and rules retain source origins', () => {
  for (const version of ['2.5', '2.5.1']) {
    const model = parcelActivityModel(version);
    const index = new NativeActivityIndex(model);
    assert.deepEqual(index.containingActivity(parcelActivityRef('scan')), parcelActivityRef('sort'));
    assert.deepEqual(index.containingActivity(parcelActivityRef('archived')), parcelActivityRef('archive'));
    const view = index.inspect();
    assert.equal(view.status, 'pass-facet');
    assert.equal(view.fullActivityValidation, false);
    const predicate = decision(view, 'begin', 'ActivityEdge-source_and_target');
    assert.equal(predicate.value, true);
    assert.equal(predicate.sourcePath, getUmlMetamodelCatalog(version).definition(predicate.rule).sourcePath);
  }
});

test('an Activity edge cannot cross Activity boundaries', () => {
  const model = parcelActivityModel();
  record(model, 'complete').properties.target = refs('archived');
  const view = report(model);
  assert.equal(view.status, 'invalid');
  assert.equal(decision(view, 'complete', 'ActivityEdge-source_and_target').value, false);
  const diagnostic = view.diagnostics.find(item => item.code === 'ActivityEdge-source_and_target');
  assert.deepEqual(diagnostic.relatedElements, [parcelActivityRef('scan'), parcelActivityRef('archived')]);
  assert.equal(diagnostic.path, '/resources/0/elements/8');
});

test('extra control checks are explicit and report a final node with an outgoing edge', () => {
  const model = parcelActivityModel();
  record(model, 'begin').properties.source = refs('finish');
  assert.equal(report(model).status, 'pass-facet');
  assert.deepEqual(report(model, { controlNodeChecks: false }), report(model));
  const checked = report(model, { controlNodeChecks: true });
  assert.equal(checked.status, 'invalid');
  assert.equal(decision(checked, 'finish', 'FinalNode-no_outgoing_edges').value, false);
  assert.equal(checked.fullControlNodeValidation, false);
});

test('ObjectFlow compatibility follows object endpoints and their declared Types', () => {
  const model = parcelActivityModel();
  const elements = model.resources[0].elements;
  record(model, 'dispatch').properties.packagedElement.push(...refs('Barcode', 'Address'));
  record(model, 'sort').properties.node.push(...refs('inbox', 'outbox', 'forward'));
  record(model, 'sort').properties.edge.push(...refs('deliver', 'receive'));
  elements.push(
    { id: 'Barcode', metaclass: 'PrimitiveType', properties: {} },
    { id: 'Address', metaclass: 'PrimitiveType', properties: {} },
    { id: 'inbox', metaclass: 'CentralBufferNode', properties: { type: refs('Barcode') } },
    { id: 'outbox', metaclass: 'CentralBufferNode', properties: { type: refs('Barcode') } },
    { id: 'forward', metaclass: 'MergeNode', properties: {} },
    { id: 'deliver', metaclass: 'ObjectFlow', properties: { source: refs('inbox'), target: refs('forward') } },
    { id: 'receive', metaclass: 'ObjectFlow', properties: { source: refs('forward'), target: refs('outbox') } },
  );
  assert.equal(report(model).status, 'pass-facet');
  record(model, 'outbox').properties.type = refs('Address');
  assert.equal(decision(report(model), 'deliver', 'ObjectFlow-compatible_types').value, false);
  assert.equal(decision(report(model), 'receive', 'ObjectFlow-compatible_types').value, false);
});

test('reports use immutable input snapshots and return inconclusive on budget exhaustion', () => {
  const model = parcelActivityModel();
  const index = new NativeActivityIndex(model);
  record(model, 'complete').properties.target = refs('archived');
  const view = index.inspect();
  assert.equal(view.status, 'pass-facet');
  assert.equal(index.inspect(), view);
  assert.ok(Object.isFrozen(view.decisions));
  const limited = report(parcelActivityModel(), { maxSteps: 1 });
  assert.equal(limited.status, 'inconclusive');
  assert.ok(limited.diagnostics.some(item => item.code === 'activity-work-budget-exhausted'));
  assert.throws(() => report(parcelActivityModel(), { maxSteps: 0 }), error =>
    error instanceof SemanticDataError && error.diagnostics[0].code === 'invalid-activity-work-budget');
});
