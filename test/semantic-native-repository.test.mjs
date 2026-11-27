import assert from 'node:assert/strict';
import { test } from 'node:test';
import { NativeOwnershipRepository, NativeProfileApplicationIndex, SemanticDataError } from '@inkstick/core';
import { auditIdentity, expandedAuditModel } from '../examples/semantic/expanded-audit-profile.mjs';
import { auditedResource, auditedIdentity, auditInstance, taggedAuditModel } from '../examples/semantic/audit-tag-values.mjs';
import { applyAuditPackage, dispatchLogSpec } from '../examples/semantic/apply-audit-profile.mjs';

const tag = auditIdentity('eventCount');
const classRole = auditIdentity('@profile/Audit/Logged/base');
const machineRole = auditIdentity('MachineBase');
const owners = model => new NativeOwnershipRepository(model);
const hasCode = code => error => error instanceof SemanticDataError && error.diagnostics.some(issue => issue.code === code);
const refs = (...names) => names.map(ref => ({ ref }));

test('a complete native snapshot publishes a compound Profile edit at one revision', () => {
  const native = owners(taggedAuditModel());
  const before = native.snapshot();
  const previousClassifierIndex = native.classifiers();
  const tx = native.beginTransaction();
  tx.setTaggedValues(auditInstance, tag, [{ integer: '7' }]);
  tx.applyStereotype({ ...dispatchLogSpec(), id: 'CustomerLog', base: auditedIdentity('Customer'), baseProperties: undefined });
  const after = tx.commit();
  assert.equal(native.revision, 1);
  assert.deepEqual(after.profileData.instances.map(instance => instance.baseProperties), [[machineRole], [classRole]]);
  assert.deepEqual(new NativeProfileApplicationIndex(after).tags.values(auditInstance, tag)[0].effective, [{ integer: '7' }]);
  assert.deepEqual(before.profileData.instances[0].values, []);
  assert.deepEqual(previousClassifierIndex.document, before);
  assert.notEqual(native.classifiers(), previousClassifierIndex);
});

test('an invalid active-role edit leaves the published model and cached indexes intact', () => {
  const native = owners(applyAuditPackage());
  const before = native.snapshot();
  const index = native.classifiers();
  const tx = native.beginTransaction();
  tx.applyStereotype({ ...dispatchLogSpec(), baseProperties: [classRole, machineRole] });
  assert.throws(() => tx.commit(), hasCode('profile-base-properties-one-active'));
  assert.equal(native.snapshot(), before);
  assert.equal(native.revision, 0);
  assert.equal(native.classifiers(), index);
  assert.equal(tx.state, 'failed');
});

test('a stale edit cannot publish over a successful native revision', () => {
  const native = owners(taggedAuditModel());
  const first = native.beginTransaction();
  const second = native.beginTransaction();
  first.setTaggedValues(auditInstance, tag, [{ integer: '1' }]);
  second.setTaggedValues(auditInstance, tag, [{ integer: '2' }]);
  first.commit();
  const accepted = native.snapshot();
  assert.throws(() => second.commit(), hasCode('stale-transaction'));
  assert.equal(native.snapshot(), accepted);
  assert.equal(native.revision, 1);
});

test('cascading native deletion removes a base, its Region and the associated instance', () => {
  const native = owners(taggedAuditModel());
  const tx = native.beginTransaction();
  const deleted = tx.deleteElement(auditedIdentity('Dispatch'));
  assert.deepEqual(deleted.map(identity => identity.ref).sort(), ['Dispatch', 'DispatchStates']);
  const result = tx.commit();
  assert.equal(result.profileData.instances.length, 0);
  assert.ok(result.resources.find(resource => resource.uri === auditedResource).elements.every(element => !['Dispatch', 'DispatchStates'].includes(element.id)));
  assert.ok(result.profileData.bindings.some(binding => binding.application.ref === 'AuditOnWorkflows'));
});

test('unapplying a Profile cleans up its own instances and retains an empty versioned carrier', () => {
  const native = owners(taggedAuditModel());
  const tx = native.beginTransaction();
  tx.unapplyProfile(auditedIdentity('AuditOnWorkflows'));
  const result = tx.commit();
  assert.deepEqual(result.profileData, { version: 2, bindings: [], instances: [] });
  const advanced = native.beginTransaction();
  advanced.replaceProfileDataRecords(undefined);
  assert.throws(() => advanced.commit(), hasCode('profile-carrier-removal'));
});

test('required Profile completion rejects incomplete publication and accepts the role in the same edit', () => {
  const definition = expandedAuditModel();
  const end = definition.resources[0].elements.find(element => element.id === 'MachineEnd');
  end.properties.lowerValue = refs('RequiredMachine');
  definition.resources[0].elements.push({ id: 'RequiredMachine', metaclass: 'LiteralInteger', properties: { value: [{ integer: '1' }] } });
  const before = taggedAuditModel([], definition);
  before.profileData.instances = [];
  const native = owners(before);
  assert.throws(() => native.beginTransaction({ completeProfileApplications: true }).commit(), hasCode('required-stereotype-application-missing'));
  const repair = native.beginTransaction({ completeProfileApplications: true });
  repair.applyStereotype(dispatchLogSpec());
  assert.equal(repair.commit().profileData.instances[0].baseProperties[0].ref, 'MachineBase');
});

test('native PackageMerge topology rejects a cyclic publication before any record changes', () => {
  const resource = 'urn:example:merge-topology';
  const native = owners({ format: 'inkstick.uml-model', version: 1, umlVersion: '2.5.1', resources: [{ uri: resource, elements: [
    { id: 'Left', metaclass: 'Package', properties: {} }, { id: 'Right', metaclass: 'Package', properties: {} },
  ] }] });
  const original = native.snapshot();
  const tx = native.beginTransaction();
  tx.createElementRecord(resource, { id: 'LeftMerge', metaclass: 'PackageMerge', properties: { receivingPackage: refs('Left'), mergedPackage: refs('Right') } });
  tx.createElementRecord(resource, { id: 'RightMerge', metaclass: 'PackageMerge', properties: { receivingPackage: refs('Right'), mergedPackage: refs('Left') } });
  assert.throws(() => tx.commit(), error => error instanceof SemanticDataError &&
    error.diagnostics.some(issue => issue.code.includes('merge') && issue.code.includes('cycle')));
  assert.equal(native.snapshot(), original);
});
