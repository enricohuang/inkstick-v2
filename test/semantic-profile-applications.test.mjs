import assert from 'node:assert/strict';
import { test } from 'node:test';
import { applyNativeUmlProfile, applyNativeUmlStereotype, NativeProfileApplicationIndex, SemanticDataError } from '@inkstick/core';
import { auditIdentity, expandedAuditModel } from '../examples/semantic/expanded-audit-profile.mjs';
import { auditInstance, auditedIdentity, taggedAuditModel } from '../examples/semantic/audit-tag-values.mjs';
import { applyAuditPackage, dispatchLogSpec } from '../examples/semantic/apply-audit-profile.mjs';

const classRole = auditIdentity('@profile/Audit/Logged/base');
const machineRole = auditIdentity('MachineBase');
const tag = auditIdentity('eventCount');
const hasCode = code => error => error instanceof SemanticDataError && error.diagnostics.some(issue => issue.code === code);
const item = (model, id) => model.resources.flatMap(resource => resource.elements).find(element => element.id === id);
const refs = (...names) => names.map(ref => ({ ref }));

test('two instances of a stereotype each preserve one different compatible base role', () => {
  const base = applyAuditPackage();
  const original = JSON.stringify(base);
  const first = applyNativeUmlStereotype(base, dispatchLogSpec());
  const customerSpec = { ...dispatchLogSpec(), id: 'CustomerLog', base: auditedIdentity('Customer'), baseProperties: undefined };
  const second = applyNativeUmlStereotype(first, customerSpec);
  const applications = new NativeProfileApplicationIndex(second);
  assert.equal(applications.inspect().status, 'pass-facet');
  assert.deepEqual(applications.instances().map(entry => entry.instance.baseProperties), [[machineRole], [classRole]]);
  assert.ok(applications.instances().every(entry => entry.profileApplication.ref === 'AuditOnWorkflows'));
  assert.equal(JSON.stringify(base), original);
});

test('two simultaneously active compatible roles are invalid in the authored carrier and SDK', () => {
  const input = taggedAuditModel();
  input.profileData.instances[0].baseProperties.push(classRole);
  const report = new NativeProfileApplicationIndex(input).inspect();
  const located = report.diagnostics.find(issue => issue.code === 'profile-base-properties-one-active');
  assert.equal(located.path, '/profileData/instances/0/baseProperties');
  assert.throws(() => applyNativeUmlStereotype(applyAuditPackage(), { ...dispatchLogSpec(), baseProperties: [classRole, machineRole] }), hasCode('profile-base-properties-one-active'));
});

test('an ambiguous compatible pair requires an explicit selected role', () => {
  assert.throws(() => applyNativeUmlStereotype(applyAuditPackage(), { ...dispatchLogSpec(), baseProperties: undefined }), hasCode('stereotype-base-property-ambiguous'));
});

test('a selected base Property must be an Extension role with compatible native Type', () => {
  const model = applyAuditPackage();
  assert.throws(() => applyNativeUmlStereotype(model, { ...dispatchLogSpec(), baseProperties: [tag] }), hasCode('stereotype-base-property'));
  assert.throws(() => applyNativeUmlStereotype(model, { ...dispatchLogSpec(), base: auditedIdentity('Customer') }), hasCode('stereotype-base-incompatible'));
});

test('abstract stereotypes and stale carrier hashes are diagnosed at the instance', () => {
  assert.throws(() => applyNativeUmlStereotype(applyAuditPackage(), { ...dispatchLogSpec(), stereotype: auditIdentity('Logged') }), hasCode('abstract-stereotype-application'));
  const input = taggedAuditModel();
  input.profileData.instances[0].definitionHash = 'f'.repeat(64);
  assert.throws(() => new NativeProfileApplicationIndex(input).assertApplications(), hasCode('profile-definition-conflict'));
});

test('non-strict expanded application reaches a nested Package', () => {
  const input = taggedAuditModel();
  item(input, 'Workflows').properties.packagedElement = refs('Customer', 'DispatchTeam');
  input.resources.at(-1).elements.push({ id: 'DispatchTeam', metaclass: 'Package', properties: { packagedElement: refs('Dispatch') } });
  assert.equal(new NativeProfileApplicationIndex(input).instances()[0].instance.base.ref, 'Dispatch');
});

test('required completion verifies the actual active inherited role', () => {
  const definitions = expandedAuditModel();
  const end = item(definitions, 'MachineEnd');
  end.properties.lowerValue = refs('RequiredMachine');
  definitions.resources[0].elements.push({ id: 'RequiredMachine', metaclass: 'LiteralInteger', properties: { value: [{ integer: '1' }] } });
  const input = taggedAuditModel([], definitions);
  const report = new NativeProfileApplicationIndex(input, { completeApplications: true }).inspect();
  assert.deepEqual(report.completion, { scope: 'explicit-nearest-or-ancestor-Package', requiredBindings: 1, missingRequiredBindings: 0 });
  input.profileData.instances[0].baseProperties = [classRole];
  assert.equal(new NativeProfileApplicationIndex(input).inspect().status, 'pass-facet');
  const incomplete = new NativeProfileApplicationIndex(input, { completeApplications: true });
  assert.throws(() => incomplete.assertApplications(), hasCode('required-stereotype-application-missing'));
});

test('the joined index exposes the unchanged concrete tag values and scope', () => {
  const applications = new NativeProfileApplicationIndex(taggedAuditModel());
  const [value] = applications.tags.values(auditInstance, tag);
  assert.equal(value.fromDefault, true);
  assert.deepEqual(value.effective, [{ integer: '0' }]);
  assert.throws(() => applyNativeUmlProfile(applyAuditPackage(), { id: 'Duplicate', package: auditedIdentity('Workflows'), profile: auditIdentity('Audit') }), SemanticDataError);
});
