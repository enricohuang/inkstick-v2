import assert from 'node:assert/strict';
import test from 'node:test';
import { assembleUml22Metamodel, getUml22SourceCatalog, mergeUml22EnumerationLiterals, SemanticDataError } from '@inkstick/core';

const code = expected => error => error instanceof SemanticDataError &&
  error.diagnostics.some(item => item.code === expected);

test('all five named UML 2.2 source levels assemble into bounded structural candidates', () => {
  for (const level of ['L0', 'L1', 'L2', 'L3', 'LM']) {
    const result = assembleUml22Metamodel(level);
    assert.equal(result.level, level);
    assert.equal(result.status, 'constructed-partial-assembly');
    assert.equal(result.topologyChecked, true);
    assert.equal(result.nativeModelAdmission, false);
    assert.ok(result.nodes.length > 0);
    assert.ok(result.pendingRequired.some(item => item.rule === 'GeneralC5'));
  }
});

test('source origin and reference proofs remain qualified and resolve accurately', () => {
  const catalog = getUml22SourceCatalog();
  const result = assembleUml22Metamodel('L1');
  const nodes = new Map(result.nodes.map(item => [item.id, item]));
  for (const binding of result.sourceToResult) {
    assert.ok(catalog.definition(binding.source));
    assert.ok(nodes.get(binding.result).origins.some(item =>
      item.source === binding.source.source && item.ref === binding.source.ref));
  }
  for (const node of result.nodes) {
    for (const reference of Object.values(node.references).flat()) {
      assert.ok('result' in reference ? nodes.has(reference.result) : catalog.definition(reference));
    }
  }
});

test('ordered Enumeration merges retain receiving order and validate shared order', () => {
  assert.deepEqual(mergeUml22EnumerationLiterals(['a', 'd'], ['a', 'b', 'c', 'd']), ['a', 'd', 'b', 'c']);
  assert.throws(() => mergeUml22EnumerationLiterals(['a', 'b'], ['b', 'a']), code('native22-enumeration-order'));
});

test('source type reconstructions retain their published specification, clause and hash', () => {
  const result = assembleUml22Metamodel('L1');
  const catalog = getUml22SourceCatalog();
  assert.ok(result.typeResolutions.length);
  assert.ok(result.sourceTypeReconstructions.length);
  for (const item of result.sourceTypeReconstructions) {
    assert.equal(catalog.definition(item.property).definition.kind, 'Property');
    assert.ok(catalog.definition(item.type));
    assert.match(item.sourceUrl, /^https:\/\/www\.omg\.org\/spec\/UML\/2\.2\//);
    assert.match(item.sourceSha256, /^[a-f0-9]{64}$/);
    assert.ok(item.clause);
  }
});

test('assembled identities remain deterministic and preserve catalog source snapshots', () => {
  const catalog = getUml22SourceCatalog();
  const before = structuredClone(catalog.dependencies);
  const result = assembleUml22Metamodel('L0');
  assert.deepEqual(assembleUml22Metamodel('L0'), result);
  assert.ok(Object.isFrozen(result.nodes));
  assert.deepEqual(catalog.dependencies, before);
  assert.equal(result.sourceSnapshotsRetained, true);
  assert.ok(result.nodes.every(item => item.kind !== 'PackageMerge'));
});

test('assembly budget and level refusals expose located diagnostics', () => {
  assert.throws(() => assembleUml22Metamodel('L0', { maxSteps: 1 }), code('native22-assembly-budget'));
  assert.throws(() => assembleUml22Metamodel('L4'), code('native22-assembly-level'));
  assert.throws(() => assembleUml22Metamodel('L0', { profile: 'other' }), code('native22-assembly-profile'));
});
