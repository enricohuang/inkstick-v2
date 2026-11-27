import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { NativePropertySubsettingIndex, NativeReferenceRelations } from '@inkstick/core';

const source = await readFile(new URL('../examples/semantic/collection-subsets.model.json', import.meta.url), 'utf8');
const fixture = () => JSON.parse(source);
const item = (input, id) => input.resources[0].elements.find(element => element.id === id);
const identity = ref => ({ ref, resource: 'urn:example:collection-subsets' });
const refs = (...names) => names.map(ref => ({ ref }));
const bool = value => ({ kind: 'boolean', value });

test('the subsetting context uses the actual owning classifiers and their native conformance', () => {
  for (const umlVersion of ['2.5', '2.5.1']) {
    const index = new NativePropertySubsettingIndex({ ...fixture(), umlVersion });
    assert.deepEqual(index.subsettingContext(identity('manuscripts')), [identity('Archive')]);
    assert.doesNotThrow(() => index.assertSubsettings());
    assert.deepEqual(index.inspect().decisions[0], {
      property: identity('manuscripts'), target: identity('items'), sourceContext: [identity('Archive')],
      targetContext: [identity('Library')], contextConformance: bool(true), typeConformance: bool(true),
      upperBoundConformance: bool(true), namesDiffer: bool(true),
    });
  }
});

test('the context of an association end includes the Types of the other ends including native null', () => {
  const input = fixture();
  input.resources[0].elements.push(
    { id: 'Bindings', metaclass: 'Association', properties: { ownedEnd: refs('entryEnd', 'libraryEnd', 'optionalEnd') } },
    { id: 'entryEnd', metaclass: 'Property', properties: { type: refs('Item') } },
    { id: 'libraryEnd', metaclass: 'Property', properties: { type: refs('Library') } },
    { id: 'optionalEnd', metaclass: 'Property', properties: {} },
  );
  const index = new NativePropertySubsettingIndex(input);
  assert.deepEqual(index.subsettingContext(identity('entryEnd')), [identity('Library'), null]);
});

test('an unrelated owning class yields contextual nonconformance', () => {
  const input = fixture();
  item(input, 'ArchiveIsLibrary').properties.general = refs('Item');
  const report = new NativePropertySubsettingIndex(input).inspect();
  assert.deepEqual(report.decisions[0].contextConformance, bool(false));
  assert.deepEqual(report.diagnostics.map(issue => [issue.code, issue.elementId]), [['Property-subsetting_context_conforms', 'manuscripts']]);
});

test('a missing Type distinguishes a null conformance receiver from a null argument', () => {
  const input = fixture();
  delete item(input, 'manuscripts').properties.type;
  const rejectedReceiver = new NativePropertySubsettingIndex(input).inspect().decisions[0];
  assert.equal(rejectedReceiver.typeConformance.kind, 'invalid');
  assert.equal(Object.hasOwn(rejectedReceiver, 'upperBoundConformance'), false);
  const alternative = fixture();
  delete item(alternative, 'items').properties.type;
  assert.deepEqual(new NativePropertySubsettingIndex(alternative).inspect().decisions[0].typeConformance, bool(false));
});

test('upper-bound checking compares exact finite limits without host-number rounding', () => {
  const input = fixture();
  item(input, 'AnyCount').properties.value = [{ integer: '9007199254740994' }];
  const report = new NativePropertySubsettingIndex(input).inspect();
  assert.deepEqual(report.decisions[0].upperBoundConformance, bool(false));
  assert.equal(report.diagnostics[0].code, 'Property-subsetting_rules');
});

test('nullable names have distinct semantics from equal explicit names', () => {
  const input = fixture();
  delete item(input, 'manuscripts').properties.name;
  assert.deepEqual(new NativePropertySubsettingIndex(input).inspect().decisions[0].namesDiffer, bool(true));
  delete item(input, 'items').properties.name;
  const same = new NativePropertySubsettingIndex(input).inspect();
  assert.equal(same.status, 'invalid');
  assert.deepEqual(same.decisions[0].namesDiffer, bool(false));
});

test('selected inspection deduplicates receivers and work exhaustion remains inconclusive', () => {
  const relations = new NativeReferenceRelations(fixture());
  const index = new NativePropertySubsettingIndex(relations);
  const first = index.inspect();
  assert.equal(index.inspectReferences([identity('manuscripts'), identity('manuscripts')]).properties, 1);
  assert.equal(index.inspect(), first);
  const limited = new NativePropertySubsettingIndex(relations, { maxSteps: 1 }).inspect();
  assert.equal(limited.status, 'inconclusive');
  assert.equal(limited.diagnostics[0].code, 'subsetting-work-budget-exhausted');
});
