import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { NativeReferenceRelations, NativeUseCaseIndex, SemanticDataError } from '@inkstick/core';

const source = await readFile(new URL('../examples/semantic/returns-includes.model.json', import.meta.url), 'utf8');
const fixture = () => JSON.parse(source);
const resource = 'urn:example:returns-includes';
const identity = ref => ({ resource, ref });
const names = targets => targets.map(target => target.ref);
const hasCode = code => error => error instanceof SemanticDataError && error.diagnostics.some(issue => issue.code === code);

test('Include reachability deduplicates the shared diamond target in both releases', () => {
  for (const umlVersion of ['2.5', '2.5.1']) {
    const index = new NativeUseCaseIndex({ ...fixture(), umlVersion });
    const closure = index.allIncludedUseCases(identity('ReturnItem'));
    assert.deepEqual(names(closure), ['ConfirmReceipt', 'IssueRefund', 'FindOrder']);
    assert.equal(Object.isFrozen(closure), true);
    assert.deepEqual(index.allIncludedUseCases(identity('FindOrder')), []);
  }
});

test('a cycle yields finite closure including the receiver reached through a real edge', () => {
  const input = fixture();
  input.resources[0].elements[3].properties.include = [{ ref: 'Restart' }];
  input.resources[0].elements.push({ id: 'Restart', metaclass: 'Include', properties: { addition: [{ ref: 'ReturnItem' }] } });
  const index = new NativeUseCaseIndex(input);
  assert.deepEqual(names(index.allIncludedUseCases(identity('ReturnItem'))), ['ConfirmReceipt', 'IssueRefund', 'FindOrder', 'ReturnItem']);
});

test('Include closure distinguishes identical fragments in two loaded resources', () => {
  const input = fixture();
  const external = 'urn:example:external-order-lookup';
  input.resources.push({ uri: external, elements: [{ id: 'FindOrder', metaclass: 'UseCase', properties: { name: ['Find external order'] } }] });
  input.resources[0].elements[7].properties.addition = [{ resource: external, ref: 'FindOrder' }];
  const index = new NativeUseCaseIndex(input);
  assert.deepEqual(index.allIncludedUseCases(identity('ReturnItem')).filter(target => target.ref === 'FindOrder'),
    [identity('FindOrder'), { ref: 'FindOrder', resource: external }]);
});

test('receiver validation uses native metaclass, not the presence of Include syntax', () => {
  const index = new NativeUseCaseIndex(fixture());
  assert.throws(() => index.allIncludedUseCases(identity('NeedsReceipt')), hasCode('not-a-native-usecase'));
});

test('a short budget produces an inconclusive diagnostic before a partial closure can return', () => {
  const index = new NativeUseCaseIndex(new NativeReferenceRelations(fixture()), { maxSteps: 3 });
  assert.throws(() => index.allIncludedUseCases(identity('ReturnItem')), error => hasCode('usecase-work-budget-exhausted')(error) &&
    error.diagnostics[0].category === 'inconclusive' && error.diagnostics[0].resourceUri === resource);
});
