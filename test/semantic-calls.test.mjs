import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { NativeCallActionIndex, NativeClassifierIndex, SemanticDataError } from '@inkstick/core';

const data = await readFile(new URL('../examples/semantic/register-parcel.model.json', import.meta.url), 'utf8');
const fixture = () => JSON.parse(data);
const entry = (input, id) => input.resources[0].elements.find(item => item.id === id);
const identity = ref => ({ ref, resource: 'urn:example:register-parcel' });
const refs = (...names) => names.map(ref => ({ ref }));
const index = input => new NativeCallActionIndex(input);
const diagnostics = input => index(input).inspect().diagnostics;
const call = identity('CheckIn');

test('a native call resolves argument and result roles with their original directions', () => {
  for (const umlVersion of ['2.5', '2.5.1']) {
    const calls = index({ ...fixture(), umlVersion });
    assert.doesNotThrow(() => calls.assertCalls());
    assert.deepEqual(calls.signature(call), {
      call, callee: identity('Register'), inputParameters: [identity('ParcelInput')], outputParameters: [identity('ExpressOutput')],
      argumentPins: [identity('Incoming')], resultPins: [identity('Registered')], isSynchronous: true,
    });
  }
});

test('an argument subtype satisfies the input while a too-narrow result type is refused', () => {
  const input = fixture();
  entry(input, 'ExpressOutput').properties.type = refs('Parcel');
  entry(input, 'Registered').properties.type = refs('Express');
  const report = index(input).inspect();
  assert.equal(report.status, 'invalid');
  assert.deepEqual(report.diagnostics.map(issue => [issue.code, issue.path]), [['CallAction-result_pins', '/resources/0/elements/7/properties/result/0']]);
});

test('wrong target membership uses Type identity even with a matching operation caption', () => {
  const input = fixture();
  entry(input, 'RegistryTarget').properties.type = refs('Parcel');
  entry(input, 'Register').properties.name = ['register'];
  entry(input, 'Parcel').properties.ownedOperation = refs('UnrelatedRegister');
  input.resources[0].elements.push({ id: 'UnrelatedRegister', metaclass: 'Operation', properties: { name: ['register'] } });
  assert.ok(diagnostics(input).some(issue => issue.code === 'CallOperationAction-type_target_pin'));
});

test('a native result Pin requires synchronous call semantics', () => {
  const input = fixture();
  entry(input, 'CheckIn').properties.isSynchronous = [false];
  assert.ok(diagnostics(input).some(issue => issue.code === 'CallAction-synchronous_call'));
});

test('a control Pin requires control type and explicit non-uniqueness', () => {
  const input = fixture();
  delete entry(input, 'Incoming').properties.isUnique;
  entry(input, 'Incoming').properties.isControl = [true];
  assert.deepEqual(diagnostics(input).filter(issue => issue.elementId === 'Incoming').map(issue => issue.code),
    ['Pin-not_unique', 'Pin-control_pins']);
});

test('a StartObjectBehaviorAction selects the actual Behavior Type before classifierBehavior', () => {
  const input = fixture();
  input.resources[0].elements.push(
    { id: 'Start', metaclass: 'StartObjectBehaviorAction', properties: { object: refs('JobToStart') } },
    { id: 'JobToStart', metaclass: 'InputPin', properties: { type: refs('Job'), isUnique: [false] } },
    { id: 'Job', metaclass: 'OpaqueBehavior', properties: {} },
  );
  const calls = index(input);
  assert.deepEqual(calls.behavior(identity('Start')), identity('Job'));
  assert.deepEqual(calls.callee(identity('Start')), identity('Job'));
  assert.equal(calls.inspect().status, 'pass-facet');
});

test('bounded call work gives an inconclusive result instead of a partial signature', () => {
  const calls = new NativeCallActionIndex(new NativeClassifierIndex(fixture()), { maxSteps: 1 });
  assert.throws(() => calls.signature(call), error => error instanceof SemanticDataError &&
    error.diagnostics.some(issue => issue.code === 'call-work-budget-exhausted' && issue.category === 'inconclusive'));
});
