import assert from 'node:assert/strict';
import { test } from 'node:test';
import { NativeInstanceIndex, nativePrimitiveTypesLibrary } from '@inkstick/core';
import { checklistModel } from '../examples/semantic/checklist-slots.mjs';

const entry = (input, id) => input.resources[0].elements.find(item => item.id === id);
const report = input => new NativeInstanceIndex(input).inspect().primitiveSlots[0];

test('ordered nonunique Slots preserve the declared sequence, including repeated denotations', () => {
  for (const umlVersion of ['2.5', '2.5.1']) {
    const slot = report(checklistModel(umlVersion));
    assert.equal(slot.status, 'pass-facet');
    assert.equal(slot.orderKnown, true);
    assert.equal(slot.cardinality, '3');
    assert.equal(slot.multiplicity.upper, '*');
    assert.deepEqual(slot.values.map(row => row.value.value), ['Check lights', 'Unlock doors', 'Check lights']);
  }
});

test('unique Slots detect equal primitive values from different specifications', () => {
  const input = checklistModel();
  entry(input, 'steps').properties.isUnique = [true];
  const slot = report(input);
  assert.equal(slot.status, 'invalid');
  const issue = slot.diagnostics.find(issue => issue.code === 'slot-value-uniqueness');
  assert.deepEqual(issue.relatedElements.map(id => id.ref), ['LightsOn', 'LightsCheck']);
});

test('native Real equality uses exact decimal values', () => {
  const input = checklistModel();
  const feature = entry(input, 'steps');
  feature.properties.type = [nativePrimitiveTypesLibrary().types.Real];
  feature.properties.isUnique = [true];
  for (const [id, real] of [['LightsOn', '12.30e+400'], ['LightsCheck', '123e+399'], ['Unlock', '123.000000000000001e+399']]) {
    Object.assign(entry(input, id), { metaclass: 'LiteralReal', properties: { value: [{ real }] } });
  }
  assert.deepEqual(report(input).diagnostics.map(issue => issue.code), ['slot-value-uniqueness']);
});

test('LiteralNull contributes no value to the required multiplicity', () => {
  const input = checklistModel();
  entry(input, 'OpenSteps').properties.value = [{ ref: 'LightsOn' }];
  Object.assign(entry(input, 'LightsOn'), { metaclass: 'LiteralNull', properties: {} });
  const slot = report(input);
  assert.equal(slot.cardinality, '0');
  assert.equal(slot.values[0].kind, 'no-value');
  assert.ok(slot.diagnostics.some(issue => issue.code === 'slot-value-multiplicity'));
});

test('a distinct primitive domain rejects a mismatched native value', () => {
  const input = checklistModel();
  Object.assign(entry(input, 'Unlock'), { metaclass: 'LiteralInteger', properties: { value: [{ integer: '9007199254740995' }] } });
  const slot = report(input);
  assert.equal(slot.status, 'invalid');
  assert.equal(slot.values[1].value.value, '9007199254740995');
  assert.equal(slot.typeChecks[1].status, 'incompatible');
  assert.ok(slot.diagnostics.some(issue => issue.code === 'slot-primitive-type'));
});

test('an unbound same-named primitive type leaves compatibility inconclusive', () => {
  const input = checklistModel();
  input.resources[1] = { ...input.resources[1], uri: 'urn:example:another-domain' };
  entry(input, 'steps').properties.type = [{ ref: 'String', resource: input.resources[1].uri }];
  const slot = report(input);
  assert.equal(slot.status, 'inconclusive');
  assert.equal(slot.typeChecks[0].status, 'inconclusive');
  assert.ok(slot.diagnostics.every(issue => issue.code === 'slot-primitive-type-inconclusive'));
});

test('an exact finite upper bound rejects a larger denotation count', () => {
  const input = checklistModel();
  entry(input, 'Maximum').properties.value = [{ integer: '2' }];
  const slot = report(input);
  assert.equal(slot.cardinality, '3');
  assert.equal(slot.multiplicity.upper, '2');
  assert.equal(slot.diagnostics[0].code, 'slot-value-multiplicity');
});
