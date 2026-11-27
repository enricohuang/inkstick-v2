import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { parseNativeOclExpression, SemanticDataError } from '@inkstick/core';

const fixture = await readFile(new URL('../examples/semantic/sorter-active.ocl.json', import.meta.url), 'utf8');
const document = expression => ({ format: 'inkstick.ocl-expression', version: 1, oclVersion: '2.3.1', expression });
const issue = (code, category, path) => error => error instanceof SemanticDataError &&
  error.diagnostics.some(item => item.code === code && item.category === category && (path === undefined || item.path === path));

test('JSON inputs agree with plain records and produce immutable trees', () => {
  const parsed = parseNativeOclExpression(fixture);
  assert.deepEqual(parsed, JSON.parse(fixture));
  assert.deepEqual(parsed, parseNativeOclExpression(JSON.parse(fixture)));
  assert.throws(() => { parsed.expression.condition.property = 'other'; }, TypeError);
});

test('integer literals normalize exact signed decimals beyond safe JS numbers', () => {
  const parsed = parseNativeOclExpression(document({ kind: 'literal', value: { kind: 'integer', value: '-00090071992547409939' } }));
  assert.equal(parsed.expression.value.value, '-90071992547409939');
});

test('the expression contract checks version and unknown operator fields before interpretation', () => {
  assert.throws(() => parseNativeOclExpression({ ...JSON.parse(fixture), oclVersion: '2.4' }),
    issue('unsupported-ocl-version', 'unsupported-capability', '/oclVersion'));
  assert.throws(() => parseNativeOclExpression(document({ kind: 'self', extra: 'field' })),
    issue('invalid-ocl-expression', 'malformed-transport', '/expression'));
});

test('passive transport rejects accessors without invoking them', () => {
  let reads = 0;
  const node = { kind: 'self', get value() { reads++; return 1; } };
  assert.throws(() => parseNativeOclExpression(document(node)), issue('non-passive-ocl-expression', 'malformed-transport', '/expression/value'));
  assert.equal(reads, 0);
});

test('recursive object references are distinguished from shared passive subtrees', () => {
  const shared = { kind: 'self' };
  const both = { kind: 'collection', collectionKind: 'Sequence', items: [shared, shared] };
  assert.equal(parseNativeOclExpression(document(both)).expression.items.length, 2);
  both.items.push(both);
  assert.throws(() => parseNativeOclExpression(document(both)), issue('cyclic-ocl-expression', 'malformed-transport', '/expression/items/2'));
});

test('depth, node count and host work accounting have independent boundaries', () => {
  assert.throws(() => parseNativeOclExpression(fixture, { maxDepth: 1 }), issue('ocl-expression-depth-budget-exhausted', 'inconclusive'));
  assert.throws(() => parseNativeOclExpression(fixture, { maxNodes: 1 }), issue('ocl-expression-node-budget-exhausted', 'inconclusive'));
  let work = 0;
  parseNativeOclExpression(fixture, { consumeWork: () => { work++; } });
  assert.ok(work > 1);
});
