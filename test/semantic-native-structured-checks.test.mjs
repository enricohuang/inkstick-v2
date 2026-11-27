import assert from 'node:assert/strict';
import test from 'node:test';
import { NativeConditionalIndex, NativeLoopIndex, getUmlMetamodelCatalog } from '@inkstick/core';
import { parcelConditionalModel, parcelLoopModel } from '../examples/semantic/parcel-structured-checks.mjs';

const record = (model, id) => model.resources[0].elements.find(item => item.id === id);
const decision = (report, rule) => report.decisions.find(item => item.rule === rule);

test('Loop and Conditional checks use native rule IDs in both supported editions', () => {
  for (const version of ['2.5', '2.5.1']) {
    for (const [Index, model] of [
      [NativeLoopIndex, parcelLoopModel(version)],
      [NativeConditionalIndex, parcelConditionalModel(version)],
    ]) {
      const index = new Index(model);
      const report = index.inspect();
      assert.equal(report.status, 'pass-facet');
      assert.equal(index.inspect(), report);
      assert.equal(report.fullModelValidation, false);
      for (const item of report.decisions) {
        assert.equal(item.sourcePath, getUmlMetamodelCatalog(version).definition(item.rule).sourcePath);
        assert.equal(item.value, true);
      }
    }
  }
});

test('Loop input and variable Pins must have identical bounds at their position', () => {
  const model = parcelLoopModel();
  model.resources[0].elements.push({
    id: 'optional', metaclass: 'LiteralInteger', properties: { value: [{ integer: '0' }] },
  });
  record(model, 'initialLabel').properties.lowerValue = [{ ref: 'optional' }];
  const report = new NativeLoopIndex(model).inspect();
  assert.equal(report.status, 'invalid');
  assert.equal(decision(report, 'LoopNode-matching_loop_variables').value, false);
  assert.equal(decision(report, 'LoopNode-matching_result_pins').value, true);
});

test('Loop executable nodes occupy disjoint setup, test and body parts', () => {
  const model = parcelLoopModel();
  record(model, 'scan').properties.setupPart = [{ ref: 'refresh' }];
  const report = new NativeLoopIndex(model).inspect();
  assert.equal(report.status, 'invalid');
  assert.equal(decision(report, 'LoopNode-setup_test_and_body').value, false);
});

test('Loop body output conformance without an established Type is inconclusive', () => {
  const model = parcelLoopModel();
  delete record(model, 'readLabel').properties.type;
  const report = new NativeLoopIndex(model).inspect();
  assert.equal(report.status, 'inconclusive');
  assert.equal(decision(report, 'LoopNode-matching_output_pins').value, undefined);
  assert.ok(report.diagnostics.some(item => item.code === 'loop-pin-type-inconclusive'));
});

test('a Clause decider uses the release-pinned Boolean Type at multiplicity one', () => {
  const model = parcelConditionalModel();
  record(model, 'ParcelLabel').properties.name = ['Boolean'];
  record(model, 'hasLabel').properties.type = [{ ref: 'ParcelLabel' }];
  const report = new NativeConditionalIndex(model).inspect();
  assert.equal(report.status, 'invalid');
  assert.equal(decision(report, 'Clause-decider_output').value, false);
});

test('a Conditional body output must match the ordering flag of its corresponding result', () => {
  const model = parcelConditionalModel();
  record(model, 'readLabel').properties.isOrdered = [true];
  const report = new NativeConditionalIndex(model).inspect();
  assert.equal(report.status, 'invalid');
  assert.equal(decision(report, 'ConditionalNode-matching_output_pins').value, false);
  assert.equal(decision(report, 'Clause-body_output_pins').value, true);
});
