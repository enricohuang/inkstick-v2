import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { NativeClassifierIndex, NativePortIndex, SemanticDataError } from '@inkstick/core';

const source = await readFile(new URL('../examples/semantic/dispatch-ports.model.json', import.meta.url), 'utf8');
const fixture = () => JSON.parse(source);
const identity = ref => ({ resource: 'urn:example:dispatch-ports', ref });
const entry = (input, id) => input.resources[0].elements.find(element => element.id === id);
const hasCode = code => error => error instanceof SemanticDataError && error.diagnostics.some(issue => issue.code === code);

test('a native Interface type directly provides itself and conjugation swaps the public sets', () => {
  for (const umlVersion of ['2.5', '2.5.1']) {
    const index = new NativePortIndex({ ...fixture(), umlVersion });
    assert.deepEqual(index.basicProvided(identity('service')), [identity('Dispatch')]);
    assert.deepEqual(index.basicRequired(identity('service')), []);
    assert.deepEqual(index.provided(identity('service')), [identity('Dispatch')]);
    assert.deepEqual(index.provided(identity('subscriber')), []);
    assert.deepEqual(index.required(identity('subscriber')), [identity('Dispatch')]);
    assert.equal(index.inspect().status, 'pass-facet');
  }
});

test('a stored assertion is independently checked against its derived Port set', () => {
  const input = fixture();
  entry(input, 'subscriber').properties.provided = [{ ref: 'Dispatch' }];
  const index = new NativePortIndex(input);
  assert.throws(() => index.provided(identity('subscriber')), hasCode('Port-provided.1-spec'));
  assert.equal(index.inspect().status, 'invalid');
  assert.equal(index.inspect().diagnostics[0].path, '/resources/0/elements/3/properties/provided');
});

test('the inherited aggregation default does not satisfy the composite Port invariant', () => {
  const input = fixture();
  delete entry(input, 'service').properties.aggregation;
  assert.throws(() => new NativePortIndex(input).assertPorts(), hasCode('Port-port_aggregation'));
});

test('a Port with an Interface Type rejects a stored default', () => {
  const input = fixture();
  entry(input, 'service').properties.defaultValue = [{ ref: 'Fallback' }];
  input.resources[0].elements.push({ id: 'Fallback', metaclass: 'LiteralString', properties: { value: ['closed'] } });
  assert.throws(() => new NativePortIndex(input).assertPorts(), hasCode('Port-default_value'));
});

test('a missing Type permits standalone inspection until a derived query is requested', () => {
  const input = fixture();
  delete entry(input, 'service').properties.type;
  const index = new NativePortIndex(input);
  assert.equal(index.inspect().status, 'pass-facet');
  assert.throws(() => index.basicProvided(identity('service')), hasCode('Port-basicProvided-spec'));
});

test('query work exhaustion returns a source-local diagnostic instead of a partial set', () => {
  const index = new NativePortIndex(new NativeClassifierIndex(fixture()), { maxSteps: 1 });
  assert.throws(() => index.basicProvided(identity('service')), error => hasCode('port-work-budget-exhausted')(error) &&
    error.diagnostics[0].category === 'inconclusive' && error.diagnostics[0].elementId === 'service');
});
