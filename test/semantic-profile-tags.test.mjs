import assert from 'node:assert/strict';
import { test } from 'node:test';
import { NativeProfileTagIndex, nativeExpandedProfileLibraries, SemanticDataError } from '@inkstick/core';
import { auditIdentity, expandedAuditModel } from '../examples/semantic/expanded-audit-profile.mjs';
import { auditInstance, auditedIdentity, taggedAuditModel } from '../examples/semantic/audit-tag-values.mjs';

const tag = auditIdentity('eventCount');
const item = (model, id) => model.resources[0].elements.find(node => node.id === id);
const code = diagnostic => error => error instanceof SemanticDataError && error.diagnostics.some(issue => issue.code === diagnostic);
const values = input => new NativeProfileTagIndex(input).values(auditInstance, tag)[0];

test('an inherited typed literal default is effective while the carrier stays absent', () => {
  const model = taggedAuditModel();
  const index = new NativeProfileTagIndex(model);
  assert.equal(index.inspect().status, 'pass-facet');
  const [definition] = index.tags();
  assert.equal(definition.stereotype.ref, 'Logged');
  assert.equal(definition.domain.name, 'Integer');
  const effective = index.values(auditInstance, tag)[0];
  assert.deepEqual(effective.effective, [{ integer: '0' }]);
  assert.equal(effective.fromDefault, true);
  assert.equal(Object.hasOwn(effective, 'explicit'), false);
  assert.deepEqual(model.profileData.instances[0].values, []);
});

test('an exact explicit integer overrides the inherited default', () => {
  const integer = { integer: '900719925474099312345' };
  const result = values(taggedAuditModel([{ property: tag, values: [integer] }]));
  assert.equal(result.fromDefault, false);
  assert.deepEqual(result.explicit, [integer]);
  assert.deepEqual(result.effective, [integer]);
});

test('an explicit empty collection is checked against the required tag lower bound', () => {
  const model = taggedAuditModel([{ property: tag, values: [] }]);
  const index = new NativeProfileTagIndex(model);
  assert.throws(() => index.assertTags(), code('profile-tag-multiplicity'));
  const [value] = index.inspect().values;
  assert.deepEqual(value.explicit, []);
  assert.deepEqual(value.effective, []);
  assert.equal(value.fromDefault, false);
});

test('a wrong primitive atom fails with the concrete instance and property paths', () => {
  const model = taggedAuditModel([{ property: tag, values: ['0'] }]);
  const [issue] = new NativeProfileTagIndex(model).inspect().diagnostics;
  assert.equal(issue.code, 'profile-tag-type');
  assert.equal(issue.path, '/profileData/instances/0/values/0/values/0');
  assert.deepEqual(issue.relatedElements, [tag]);
});

test('equal Real denotations are invalid in a unique collection even when spelled differently', () => {
  const model = expandedAuditModel();
  const native = nativeExpandedProfileLibraries();
  const property = item(model, 'eventCount');
  property.properties.type = [native.primitives.types.Real];
  property.properties.upperValue = [{ ref: 'MaxSamples' }];
  const defaultValue = item(model, property.properties.defaultValue[0].ref);
  defaultValue.metaclass = 'LiteralReal';
  defaultValue.properties.value = [{ real: '0' }];
  model.resources[0].elements.push({ id: 'MaxSamples', metaclass: 'LiteralUnlimitedNatural', properties: { value: [{ unlimited: '*' }] } });
  const input = taggedAuditModel([{ property: tag, values: [{ real: '1.00e13' }, { real: '10000000000000' }] }], model);
  assert.throws(() => new NativeProfileTagIndex(input).assertTags(), code('profile-tag-unique'));
});

test('expanded reference tags resolve local identity and require exact native Type compatibility', () => {
  const model = expandedAuditModel();
  const native = nativeExpandedProfileLibraries();
  const property = item(model, 'eventCount');
  const defaultId = property.properties.defaultValue[0].ref;
  delete property.properties.defaultValue;
  model.resources[0].elements = model.resources[0].elements.filter(element => element.id !== defaultId);
  property.properties.type = [native.metaclasses.StateMachine];
  const input = taggedAuditModel([{ property: tag, values: [{ ref: 'Dispatch' }] }], model);
  assert.deepEqual(values(input).effective, [auditedIdentity('Dispatch')]);
  input.profileData.instances[0].values[0].values = [auditedIdentity('Customer')];
  assert.throws(() => new NativeProfileTagIndex(input).assertTags(), code('profile-tag-reference-type'));
});

test('an Extension base cannot be used as an ordinary tag Property', () => {
  const input = taggedAuditModel([{ property: auditIdentity('MachineBase'), values: [] }]);
  assert.throws(() => new NativeProfileTagIndex(input).assertTags(), code('profile-tag-property'));
});
