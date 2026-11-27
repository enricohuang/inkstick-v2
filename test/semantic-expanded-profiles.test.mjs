import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createNativeUmlProfile, NativeProfileIndex, SemanticDataError } from '@inkstick/core';
import { auditIdentity, auditResource, expandedAuditModel } from '../examples/semantic/expanded-audit-profile.mjs';

const refs = (...names) => names.map(ref => ({ ref }));
const row = (model, ref) => model.resources.flatMap(resource => resource.elements).find(element => element.id === ref);
const scope = auditIdentity('Audit');
const index = model => new NativeProfileIndex(model, { expandedProfiles: true });
const hasCode = code => error => error instanceof SemanticDataError && error.diagnostics.some(issue => issue.code === code);
const childResource = (id = 'Operations', resource = auditResource, stereotype = 'Tracked') => createNativeUmlProfile({
  uri: resource, id, name: id, namespace: `urn:example:${id}`, stereotypes: [{ id: stereotype, name: 'Tracked', extends: 'Class' }],
});

function nest(model) {
  model.resources[0].elements.push(...structuredClone(childResource()).elements);
  row(model, 'Audit').properties.packagedElement.push(...refs('Operations'));
}

function imported(model, id, ref, property, value) {
  const declaration = row(model, id);
  (declaration.properties[property] ??= [...(property === 'elementImport' ? declaration.properties.metaclassReference ?? [] : [])]).push({ ref });
  model.resources[0].elements.push(value);
}

test('expanded definitions retain multiple inherited base identities and declaring stereotypes', () => {
  const profiles = index(expandedAuditModel());
  const parent = profiles.stereotypeInScope(scope, 'Logged');
  const child = profiles.stereotypeInScope(scope, 'WorkflowLog');
  assert.equal(parent.isAbstract, true);
  assert.equal(child.isAbstract, false);
  assert.deepEqual(child.inheritance.parents, [auditIdentity('Logged')]);
  assert.deepEqual(child.extensions, parent.extensions);
  assert.deepEqual(child.extensions.map(extension => extension.target).sort(), ['Class', 'StateMachine']);
  assert.ok(child.extensions.every(extension => extension.declaringStereotype.ref === 'Logged'));
  assert.deepEqual(child.effectiveTags, [auditIdentity('eventCount')]);
});

test('the legacy Profile option keeps its exact flat subset', () => {
  const profiles = new NativeProfileIndex(expandedAuditModel());
  assert.equal(profiles.capabilities.flatProfileDefinitions, true);
  assert.throws(() => profiles.assertProfiles(), hasCode('unsupported-profile-feature'));
});

test('multiple candidate metaclasses require optional base Properties', () => {
  const model = expandedAuditModel();
  delete row(model, 'MachineBase').properties.lowerValue;
  model.resources[0].elements = model.resources[0].elements.filter(element => element.id !== 'OptionalMachine');
  assert.throws(() => index(model), hasCode('Stereotype-base_property_multiplicity_multiple_extension'));
});

test('a forbidden Stereotype ancestry boundary belongs to the actual Generalization', () => {
  const model = expandedAuditModel();
  const library = model.resources[1];
  row(model, 'InheritsLog').properties.general = [{ resource: library.uri, ref: 'Class' }];
  assert.throws(() => index(model), hasCode('Stereotype-generalize'));
});

test('a nested Profile is available by qualification and an ElementImport creates a local alias', () => {
  const model = expandedAuditModel();
  nest(model);
  imported(model, 'Audit', 'Alias', 'elementImport', { id: 'Alias', metaclass: 'ElementImport', properties: { alias: ['ImportedTracking'], importedElement: refs('Tracked') } });
  const profiles = index(model);
  assert.equal(profiles.stereotypeInScope(scope, auditIdentity('Tracked')).profile.ref, 'Operations');
  assert.equal(profiles.stereotypeInScope(scope, 'ImportedTracking').identity.ref, 'Tracked');
  assert.throws(() => profiles.stereotypeInScope(scope, 'Tracked'), hasCode('profile-stereotype-not-visible'));
  assert.ok(profiles.profile(scope).importScope.coappliedProfiles.some(identity => identity.ref === 'Operations'));
});

test('a PackageImport uses qualified identity and reports duplicate visible names', () => {
  const model = expandedAuditModel();
  const left = childResource('Left', 'urn:example:left-profile', 'TrackLeft');
  const right = childResource('Right', 'urn:example:right-profile', 'TrackRight');
  model.resources.push(left, right);
  for (const [profile, name] of [[left, 'Left'], [right, 'Right']]) {
    imported(model, 'Audit', `Import${name}`, 'packageImport', { id: `Import${name}`, metaclass: 'PackageImport', properties: { importedPackage: [{ ref: name, resource: profile.uri }] } });
  }
  const profiles = index(model);
  assert.throws(() => profiles.stereotypeInScope(scope, 'Tracked'), hasCode('profile-import-name-ambiguous'));
  assert.equal(profiles.stereotypeInScope(scope, { resource: right.uri, ref: 'TrackRight' }).profile.ref, 'Right');
});

test('an imported definition contributes to the importing Profile hash', () => {
  const model = expandedAuditModel();
  nest(model);
  const first = index(model).profile(scope).definitionHash;
  row(model, 'Tracked').properties.name = ['RepositoryTrack'];
  assert.notEqual(index(model).profile(scope).definitionHash, first);
});

test('an explicit dependency cycle reports unsupported Profile import scope', () => {
  const model = expandedAuditModel();
  nest(model);
  imported(model, 'Operations', 'ImportAudit', 'packageImport', { id: 'ImportAudit', metaclass: 'PackageImport', properties: { importedPackage: refs('Audit') } });
  assert.throws(() => index(model), hasCode('unsupported-profile-import-cycle'));
});
