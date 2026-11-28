import assert from 'node:assert/strict';
import test from 'node:test';
import {
  inspectNativeStaticWorkspace, NativeStaticValidationError, NativeValidatedWorkspaceRepository,
} from '@inkstick/core';
import { parcelOperationsWorkspace, selections } from '../examples/semantic/parcel-operations-workspace.mjs';
import { validationOptions } from '../examples/semantic/parcel-static-validation.mjs';
import { auditXmiModel } from '../examples/semantic/xmi-audit-profile.mjs';

const resource = 'urn:example:catalogue-bound';
const refs = (...ids) => ids.map(ref => ({ ref }));
const fixture = (bound = { metaclass: 'LiteralInteger', properties: { value: [{ integer: '0' }] } }) => ({
  format: 'inkstick.uml-workspace', version: 1, model: {
    format: 'inkstick.uml-model', version: 1, umlVersion: '2.5.1',
    resources: [{ uri: resource, elements: [
      { id: 'Catalogue', metaclass: 'Package', properties: { packagedElement: refs('Shelf') } },
      { id: 'Shelf', metaclass: 'Class', properties: { ownedAttribute: refs('capacity') } },
      { id: 'capacity', metaclass: 'Property', properties: { lowerValue: refs('minimum') } },
      { id: 'minimum', ...bound },
    ] }],
  },
  views: [],
});
const requireMissingResult = result => {
  assert.equal(result.workspace, undefined);
  assert.equal(result.views, undefined);
  assert.equal(result.fullModelValidation, false);
};

test('selected static validation accounts for every phase over one bound mixed workspace', () => {
  const workspace = parcelOperationsWorkspace();
  const report = inspectNativeStaticWorkspace(workspace, validationOptions);
  assert.equal(report.status, 'pass-selected-facets');
  assert.deepEqual(report.views.map(view => view.diagram.type), ['activity', 'state', 'sequence', 'timing']);
  assert.ok(Object.values(report.work.phases).every(value => value > 0));
  assert.equal(report.work.usedSteps, Object.values(report.work.phases).reduce((sum, value) => sum + value, 0));
  assert.equal(report.work.phases.projection, report.views.at(-1).work.usedInteractionSteps);
  const decoded = inspectNativeStaticWorkspace(JSON.stringify(workspace), validationOptions);
  assert.deepEqual(decoded, report);
});

test('one-less work refuses publication and the exact allowance passes', () => {
  const input = fixture();
  const report = inspectNativeStaticWorkspace(input, { maxValidationSteps: 1000000 });
  assert.equal(report.status, 'pass-selected-facets');
  const exact = report.work.usedSteps;
  assert.equal(inspectNativeStaticWorkspace(input, { maxValidationSteps: exact }).status, 'pass-selected-facets');
  const refused = inspectNativeStaticWorkspace(input, { maxValidationSteps: exact - 1 });
  assert.equal(refused.status, 'inconclusive');
  assert.equal(refused.work.exhausted, true);
  assert.equal(refused.diagnostics[0].code, 'native-validation-work-budget-exhausted');
  requireMissingResult(refused);
});

test('passive validation never invokes option getters, model getters or proxy traps', () => {
  let invoked = 0;
  const options = { get maxValidationSteps() { invoked++; return 1; } };
  const optionReport = inspectNativeStaticWorkspace(fixture(), options);
  assert.equal(optionReport.status, 'malformed');
  assert.equal(optionReport.diagnostics[0].path, '/options/maxValidationSteps');
  const forged = { ...fixture(), get model() { invoked++; return fixture().model; } };
  const getter = inspectNativeStaticWorkspace(forged);
  assert.equal(getter.status, 'malformed');
  assert.equal(getter.diagnostics[0].path, '/model');
  const trap = new Proxy(fixture(), { ownKeys() { invoked++; throw Error('unexpected trap'); } });
  assert.equal(inspectNativeStaticWorkspace(trap).status, 'malformed');
  assert.equal(invoked, 0);
});

test('passive validation identifies a cycle or sparse input before native binding', () => {
  const circular = fixture();
  circular.self = circular;
  const cycle = inspectNativeStaticWorkspace(circular);
  assert.equal(cycle.status, 'malformed');
  assert.equal(cycle.diagnostics[0].path, '/self');
  const sparse = fixture();
  sparse.views = new Array(3);
  const list = inspectNativeStaticWorkspace(sparse);
  assert.equal(list.status, 'malformed');
  assert.equal(list.diagnostics[0].path, '/views');
});

test('invalid literal and symbolic multiplicities are located refusals', () => {
  const invalid = inspectNativeStaticWorkspace(fixture({
    metaclass: 'LiteralInteger', properties: { value: [{ integer: '-1' }] },
  }));
  assert.equal(invalid.status, 'invalid');
  assert.ok(invalid.diagnostics.some(item => item.path.startsWith('/model') && item.hint));
  requireMissingResult(invalid);
  const symbolic = inspectNativeStaticWorkspace(fixture({
    metaclass: 'OpaqueExpression', properties: { body: ['configured shelf count'] },
  }));
  assert.equal(symbolic.status, 'inconclusive');
  requireMissingResult(symbolic);
});

test('complete expanded Profile checks admit compatible candidate roles and enforce one active role', () => {
  const workspace = { format: 'inkstick.uml-workspace', version: 1, model: auditXmiModel(), views: [] };
  assert.equal(inspectNativeStaticWorkspace(workspace).status, 'pass-selected-facets');
  const alternate = structuredClone(workspace);
  const [first, second] = alternate.model.profileData.instances;
  const machineRole = first.baseProperties[0];
  first.baseProperties = second.baseProperties;
  assert.equal(inspectNativeStaticWorkspace(alternate).status, 'pass-selected-facets');
  first.baseProperties.push(machineRole);
  const refused = inspectNativeStaticWorkspace(alternate);
  assert.equal(refused.status, 'invalid');
  assert.equal(refused.diagnostics[0].code, 'profile-base-properties-one-active');
  assert.equal(refused.diagnostics[0].path, '/model/profileData/instances/0/baseProperties');
  requireMissingResult(refused);
});

test('validated repository success and a late refusal preserve the last accepted revision', () => {
  const repository = new NativeValidatedWorkspaceRepository(parcelOperationsWorkspace(), validationOptions);
  const update = repository.beginTransaction();
  update.model.renameElement(selections[1].stateMachine.resource, 'Unlocked', 'Pickup available');
  update.commit();
  assert.equal(repository.revision, 1);
  const before = repository.inspection();
  const views = structuredClone(repository.bindings().view('pickup-timing'));
  views.timingView.samples[0].at = '9007199254741012.00';
  const bad = repository.beginTransaction();
  bad.replaceView(views);
  assert.throws(() => bad.commit(), error => error instanceof NativeStaticValidationError &&
    error.diagnostics.some(item => item.code === 'native-timing-sample-window'));
  assert.equal(repository.revision, 1);
  assert.equal(repository.inspection(), before);
});
