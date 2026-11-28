import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildNativeUmlWorkspace, NativeProfileIndex, parseUmlWorkspaceJson,
  SemanticDataError, SemanticWorkspaceBindings, serializeUmlWorkspaceJson,
} from '@inkstick/core';
import { lockerProfileDeclarations } from '../examples/semantic/locker-profile-authoring.mjs';

const build = (input = lockerProfileDeclarations()) => buildNativeUmlWorkspace(input);
const alias = (result, name) => result.aliases.find(row => row.alias === name).element;
const definitions = input => input.resources[1].declarations[0];
const profiles = workspace => new NativeProfileIndex(workspace.model, { expandedProfiles: true }).profiles();

test('authored Profile candidates retain actual Extension and base Property ownership', () => {
  const result = build();
  const ownership = new SemanticWorkspaceBindings(result.workspace).ownership();
  const audit = profiles(result.workspace).find(row => row.name === 'Audit');
  const tracked = audit.stereotypes.find(row => row.name === 'Tracked');
  assert.deepEqual(tracked.extensions.map(role => role.target), ['Association', 'Class']);
  for (const role of tracked.extensions) {
    assert.deepEqual(ownership.ownerOf(role.baseProperty), tracked.identity);
    assert.deepEqual(ownership.ownerOf(role.extensionEnd), role.extension);
    assert.deepEqual(ownership.ownerOf(role.extension), audit.identity);
  }
  assert.deepEqual(result.workspace.model.profileData, { version: 2, bindings: [], instances: [] });
});

test('qualified Profile imports and nested roots preserve native identities', () => {
  const result = build();
  const local = profiles(result.workspace).find(row => row.name === 'Local profiles');
  assert.deepEqual(local.importScope.members.find(row => row.name === 'Reportable').identity,
    alias(result, 'Audit::Tracked'));
  assert.deepEqual(local.importScope.coappliedProfiles, [
    alias(result, 'Local::Courier'), alias(result, 'Audit'),
  ]);
});

test('an inherited authored Enumeration tag keeps its native default and type', () => {
  const result = build();
  const references = new SemanticWorkspaceBindings(result.workspace).relations();
  const tag = alias(result, 'Audit::Reported::urgency');
  const tracked = profiles(result.workspace).find(row => row.name === 'Audit')
    .stereotypes.find(row => row.name === 'Tracked');
  assert.deepEqual(tracked.effectiveTags, [tag]);
  assert.deepEqual(references.referenceSet(tag, 'type'), [alias(result, 'Audit::Urgency')]);
  const [defaultValue] = references.referenceSet(tag, 'defaultValue');
  assert.deepEqual(references.referenceSet(defaultValue, 'instance'), [alias(result, 'Audit::Urgency::routine')]);
});

test('expanded Profile authoring reports invalid candidate bounds and non-Profile element imports', () => {
  const badBound = lockerProfileDeclarations();
  definitions(badBound).stereotypes[1].extensions[0].baseLower = 1;
  assert.throws(() => build(badBound), error => error instanceof SemanticDataError &&
    error.diagnostics[0].code === 'Stereotype-base_property_multiplicity_multiple_extension');
  const badImport = lockerProfileDeclarations();
  badImport.resources[0].declarations[1].imports[1].target = 'Depot';
  assert.throws(() => build(badImport), error => error instanceof SemanticDataError &&
    error.diagnostics[0].code === 'native-authoring-profile-import-target' &&
    error.diagnostics[0].path.endsWith('/imports/1/target'));
});

test('authored Profile definitions and imported semantic hashes survive a canonical JSON round trip', () => {
  const { workspace } = build();
  const serialized = serializeUmlWorkspaceJson(workspace);
  const reopened = parseUmlWorkspaceJson(serialized);
  assert.equal(serializeUmlWorkspaceJson(reopened), serialized);
  assert.deepEqual(profiles(reopened), profiles(workspace));
});
