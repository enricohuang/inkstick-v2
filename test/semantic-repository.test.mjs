import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { parseUmlModelJson, SemanticDataError, SemanticResourceRepository } from '@inkstick/core';

const source = await readFile(new URL('../examples/semantic/billing.model.json', import.meta.url), 'utf8');
const document = parseUmlModelJson(source);
const uri = document.resources[0].uri;
const reports = code => error => error instanceof SemanticDataError && error.diagnostics.some(entry => entry.code === code);

test('record edits publish one immutable revision and keep existing addresses', () => {
  const repository = new SemanticResourceRepository(document);
  const before = repository.snapshot();
  const transaction = repository.beginTransaction();
  transaction.renameElement(uri, 'account', 'Customer Account');
  assert.equal(repository.revision, 0);
  assert.equal(repository.snapshot(), before);
  const after = transaction.commit();
  assert.equal(transaction.state, 'committed');
  assert.equal(repository.revision, 1);
  assert.equal(repository.snapshot(), after);
  assert.equal(before.resources[0].elements[1].properties.name[0], 'Account');
  assert.equal(after.resources[0].elements[1].properties.name[0], 'Customer Account');
  assert.deepEqual(after.resources[0].elements[0].properties.packagedElement, [{ ref: 'account' }]);
  assert.throws(() => transaction.commit(), reports('transaction-closed'));
});

test('a stale transaction never overwrites a newer snapshot', () => {
  const repository = new SemanticResourceRepository(document);
  const first = repository.beginTransaction();
  const second = repository.beginTransaction();
  const published = first.renameElement(uri, 'account', 'First account').commit();
  assert.throws(() => second.renameElement(uri, 'account', 'Second account').commit(), reports('stale-transaction'));
  assert.equal(second.state, 'failed');
  assert.equal(repository.revision, 1);
  assert.equal(repository.snapshot(), published);
});

test('unresolved references and abstract metaclasses fail atomically', () => {
  const repository = new SemanticResourceRepository(document);
  const before = repository.snapshot();
  const removal = repository.beginTransaction().removeElementRecord(uri, 'account');
  assert.throws(() => removal.commit(), reports('element-unresolved'));
  assert.equal(removal.state, 'failed');
  const invalid = repository.beginTransaction().createElementRecord(uri, {
    id: 'abstract', metaclass: 'Element', properties: {},
  });
  assert.throws(() => invalid.commit(), reports('abstract-metaclass'));
  assert.equal(repository.revision, 0);
  assert.equal(repository.snapshot(), before);
});

test('preserve-unloaded retains unresolved external data without accepting an absent ID in a loaded resource', () => {
  const altered = JSON.parse(source);
  const foreign = 'urn:example:accounts';
  altered.resources[0].elements[0].properties.packagedElement = [{ ref: 'entry', resource: foreign }];
  assert.throws(() => new SemanticResourceRepository(altered), reports('resource-unavailable'));
  const repository = new SemanticResourceRepository(altered, { referencePolicy: 'preserve-unloaded' });
  assert.equal(repository.referenceDiagnostics()[0].code, 'resource-unavailable');
  const bad = repository.beginTransaction().loadResource({ uri: foreign, elements: [] });
  assert.throws(() => bad.commit(), reports('element-unresolved'));
  repository.beginTransaction().loadResource({
    uri: foreign, elements: [{ id: 'entry', metaclass: 'Class', properties: {} }],
  }).commit();
  assert.deepEqual(repository.referenceDiagnostics(), []);
});

test('aborted transactions discard staged data and cannot be reused', () => {
  const repository = new SemanticResourceRepository(document);
  const transaction = repository.beginTransaction();
  transaction.renameElement(uri, 'account', 'Draft');
  transaction.abort();
  assert.equal(transaction.state, 'aborted');
  assert.equal(repository.revision, 0);
  assert.throws(() => transaction.stagedSnapshot(), reports('transaction-closed'));
});
