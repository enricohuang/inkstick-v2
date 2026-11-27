import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createNativeUmlProfile, nativeProfileLibraries, NativeProfileIndex, SemanticDataError } from '@inkstick/core';

const library = nativeProfileLibraries();
const uri = 'urn:example:inspect-audit-profile';
const namespace = 'urn:example:inspect-audit-namespace';
const make = (resource = uri) => createNativeUmlProfile({
  uri: resource, id: 'Audit', name: 'Audit', namespace,
  stereotypes: [{ id: 'Logged', name: 'Logged', extends: 'Class', tags: [{ id: 'events', name: 'events', type: library.primitives.types.Integer }] }],
});
const document = () => ({ format: 'inkstick.uml-model', version: 1, umlVersion: '2.5.1', resources: structuredClone([make(), ...library.resources]) });
const id = ref => ({ ref, resource: uri });
const hasCode = code => error => error instanceof SemanticDataError && error.diagnostics.some(issue => issue.code === code);

test('flat Profile lookup returns the native Extension, base Property and tag identities', () => {
  const index = new NativeProfileIndex(document());
  assert.deepEqual(index.inspect(), { status: 'pass-facet', profiles: 1, diagnostics: [], fullModelValidation: false });
  const profile = index.profile({ ref: 'Audit' }, uri);
  const logged = index.stereotypeInScope(profile.identity, id('Logged'));
  assert.equal(logged, index.stereotypeInScope(id('Audit'), 'Logged'));
  assert.equal(logged.target, 'Class');
  assert.equal(logged.baseProperty.ref, '@profile/Audit/Logged/base');
  assert.equal(logged.extensionEnd.ref, '@profile/Audit/Logged/end');
  assert.deepEqual(logged.tags, [id('events')]);
  assert.equal(Object.isFrozen(profile.stereotypes), true);
});

test('the definition hash is stable across resource order and changes with declaration edits', () => {
  const model = document();
  const expected = new NativeProfileIndex(model).profile(id('Audit')).definitionHash;
  model.resources[0].elements.reverse();
  model.resources.reverse();
  assert.equal(new NativeProfileIndex(model).profile(id('Audit')).definitionHash, expected);
  model.resources.at(-1).elements.find(row => row.id === 'events').properties.name = ['loggedEvents'];
  assert.notEqual(new NativeProfileIndex(model).profile(id('Audit')).definitionHash, expected);
});

test('qualified lookup returns an actionable diagnostic for a missing stereotype', () => {
  const index = new NativeProfileIndex(document());
  assert.throws(() => index.stereotypeInScope(id('Audit'), 'Missing'), hasCode('profile-stereotype-not-visible'));
});

test('legacy definition inspection reports abstract stereotypes as an unsupported capability', () => {
  const model = document();
  model.resources[0].elements.find(row => row.id === 'Logged').properties.isAbstract = [true];
  const index = new NativeProfileIndex(model);
  assert.equal(index.inspect().status, 'unsupported');
  assert.throws(() => index.assertProfiles(), hasCode('unsupported-profile-feature'));
});

test('a shared namespace is rejected across distinct resource-local profile identities', () => {
  const model = document();
  model.resources.push(make('urn:example:another-audit-profile'));
  assert.equal(new NativeProfileIndex(model).inspect().status, 'invalid');
  assert.throws(() => new NativeProfileIndex(model).assertProfiles(), hasCode('profile-namespace-collision'));
});

test('an exhausted Profile input budget has a source-local diagnostic', () => {
  assert.throws(() => new NativeProfileIndex(document(), { maxSteps: 1 }), hasCode('profile-work-budget-exhausted'));
});
