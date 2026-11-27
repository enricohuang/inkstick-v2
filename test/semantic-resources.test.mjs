import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import {
  parseUmlModelJson, SemanticDataError, SemanticReferenceIndex, serializeUmlModelJson,
} from '@inkstick/core';

const text = await readFile(new URL('../examples/semantic/billing.model.json', import.meta.url), 'utf8');
const input = JSON.parse(text);
const resource = input.resources[0];
const model = parseUmlModelJson(text);

function refusal(fn, code) {
  let diagnostic;
  assert.throws(fn, error => {
    assert.ok(error instanceof SemanticDataError);
    diagnostic = error.diagnostics.find(entry => entry.code === code);
    return diagnostic !== undefined;
  });
  return diagnostic;
}

test('semantic resource JSON round trips exact numeric atoms and freezes the transport', () => {
  const altered = JSON.parse(text);
  altered.resources[0].elements[1].properties.precision = [
    { integer: '+0009007199254740993123456789' }, { real: '0.100000000000000000001' }, { unlimited: '*' },
  ];
  const parsed = parseUmlModelJson(altered);
  const values = parsed.resources[0].elements[1].properties.precision;
  assert.deepEqual(values, [
    { integer: '9007199254740993123456789' }, { real: '0.100000000000000000001' }, { unlimited: '*' },
  ]);
  assert.ok(Object.isFrozen(values[0]));
  assert.deepEqual(parseUmlModelJson(serializeUmlModelJson(parsed)), parsed);
});

test('reference lookup distinguishes local and explicit URI-scoped IDs', () => {
  const second = { ...resource, uri: 'urn:example:secondary' };
  second.elements = [{ id: 'account', metaclass: 'Class', properties: { name: ['Savings'] } }];
  const references = new SemanticReferenceIndex({ ...input, resources: [resource, second] });
  assert.equal(references.resolve({ ref: 'account' }, resource.uri).element.properties.name[0], 'Account');
  assert.equal(references.resolve({ ref: 'account', resource: second.uri }).element.properties.name[0], 'Savings');
  assert.equal(references.resolve({ ref: 'account' }).diagnostic.code, 'reference-context-required');
  assert.equal(references.resolve({ ref: 'account', resource: 'urn:missing' }).diagnostic.code, 'resource-unavailable');
  assert.equal(references.resolve({ ref: 'missing', resource: resource.uri }).diagnostic.code, 'element-unresolved');
});

test('pointer locations escape property tokens and unresolved references remain addressable', () => {
  const altered = JSON.parse(text);
  altered.resources[0].elements[0].properties['pending/~link'] = [{ ref: 'unknown' }];
  const index = new SemanticReferenceIndex(altered);
  assert.deepEqual(index.unresolved().map(({ code, path }) => [code, path]), [
    ['element-unresolved', '/resources/0/elements/0/properties/pending~1~0link/0'],
  ]);
});

test('prototype-like property names remain data and getters are refused without execution', () => {
  const altered = JSON.parse(text);
  const properties = Object.fromEntries([['__proto__', ['kept']], ['constructor', []]]);
  altered.resources[0].elements[1].properties = properties;
  const restored = parseUmlModelJson(serializeUmlModelJson(parseUmlModelJson(altered)));
  assert.deepEqual(Object.entries(restored.resources[0].elements[1].properties), Object.entries(properties));
  Object.defineProperty(properties, 'untrusted', {
    enumerable: true,
    get() { assert.fail('the getter must remain passive'); },
  });
  assert.equal(refusal(() => parseUmlModelJson(altered), 'resource-json-shape').path,
    '/resources/0/elements/1/properties/untrusted');
});

test('transport rejects repeated resource addresses and raw numeric atoms', () => {
  const collision = { ...model, resources: [...model.resources, ...model.resources] };
  assert.equal(refusal(() => parseUmlModelJson(collision), 'duplicate-resource').path, '/resources/1/uri');
  const altered = JSON.parse(text);
  altered.resources[0].elements[1].properties.raw = [3];
  assert.equal(refusal(() => parseUmlModelJson(altered), 'resource-json-shape').path,
    '/resources/0/elements/1/properties/raw/0');
});

test('malformed JSON carries physical diagnostics and exact release checks', () => {
  const invalid = refusal(() => parseUmlModelJson('{\n  "version": 1,\n}', { sourceName: 'model.json' }), 'json-syntax');
  assert.deepEqual([invalid.source.name, invalid.source.line, invalid.source.column], ['model.json', 3, 1]);
  assert.equal(refusal(() => parseUmlModelJson({ ...model, umlVersion: '9.0' }), 'unsupported-uml-release').path, '/umlVersion');
});
