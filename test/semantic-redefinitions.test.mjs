import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { NativeRedefinitionIndex, NativeReferenceRelations, SemanticDataError, getUmlMetamodelCatalog, redefinitionContextValid } from '@inkstick/core';

const input = await readFile(new URL('../examples/semantic/reading-room-redefinition.model.json', import.meta.url), 'utf8');
const fixture = () => JSON.parse(input);
const entry = (model, id) => model.resources[0].elements.find(element => element.id === id);
const identity = ref => ({ resource: 'urn:example:reading-room-redefinition', ref });
const refs = (...ids) => ids.map(ref => ({ ref }));
const hasCode = code => error => error instanceof SemanticDataError && error.diagnostics.some(issue => issue.code === code);

test('a redefined Property uses contextual Classifier identity and native consistency in both releases', () => {
  for (const umlVersion of ['2.5', '2.5.1']) {
    const definitions = new NativeRedefinitionIndex({ ...fixture(), umlVersion });
    const report = definitions.inspect();
    assert.equal(report.status, 'pass-facet');
    assert.deepEqual(definitions.redefinitionContexts(identity('readingCopy')), [identity('ReadingRoom')]);
    assert.deepEqual(report.decisions[0], {
      redefining: identity('readingCopy'), redefined: identity('book'), nonLeaf: true,
      contextValid: true, consistent: true, consistencyQuery: 'Property-isConsistentWith', consistencyOwner: 'Property',
      consistencySourcePath: getUmlMetamodelCatalog(umlVersion).definition('Property-isConsistentWith').sourcePath,
    });
    assert.equal(report, definitions.inspect());
  }
});

test('a single context must specialize every redefined context', () => {
  const graph = { spend() {}, ancestors: id => ({ left: ['a'], right: ['b'], both: ['a', 'b'] })[id] ?? [] };
  assert.equal(redefinitionContextValid(['left', 'right'], ['a', 'b'], graph), false);
  assert.equal(redefinitionContextValid(['left', 'both'], ['a', 'b'], graph), true);
  assert.equal(redefinitionContextValid([], [], graph), false);
});

test('leaf and unrelated context have distinct native diagnostics', () => {
  const model = fixture();
  entry(model, 'book').properties.isLeaf = [true];
  const leaf = new NativeRedefinitionIndex(model);
  assert.throws(() => leaf.assertRedefinitions(), hasCode('RedefinableElement-non_leaf_redefinition'));
  entry(model, 'RoomIsLibrary').properties.general = refs('Book');
  const report = new NativeRedefinitionIndex(model).inspect();
  assert.ok(report.diagnostics.some(issue => issue.code === 'RedefinableElement-redefinition_context_valid'));
});

test('the published Property consistency body compares lower bounds in both guards', () => {
  const model = fixture();
  const props = entry(model, 'readingCopy').properties;
  props.upperValue = refs('Unbounded');
  model.resources[0].elements.push({ id: 'Unbounded', metaclass: 'LiteralUnlimitedNatural', properties: { value: [{ unlimited: '*' }] } });
  assert.equal(new NativeRedefinitionIndex(model).isConsistentWith(identity('book'), identity('readingCopy')), true);
  props.lowerValue = refs('AtLeastTwo');
  model.resources[0].elements.push({ id: 'AtLeastTwo', metaclass: 'LiteralInteger', properties: { value: [{ integer: '2' }] } });
  assert.equal(new NativeRedefinitionIndex(model).isConsistentWith(identity('book'), identity('readingCopy')), false);
});

test('missing types stay invalid for consistency and retain the related identity', () => {
  const model = fixture();
  delete entry(model, 'readingCopy').properties.type;
  const index = new NativeRedefinitionIndex(model);
  assert.throws(() => index.isConsistentWith(identity('book'), identity('readingCopy')), hasCode('redefinition-null-type'));
});

test('native containment queries follow StateMachine Regions and Activity ownership', () => {
  const model = fixture();
  model.resources[0].elements.push(
    { id: 'Gate', metaclass: 'StateMachine', properties: { region: refs('Modes') } },
    { id: 'Modes', metaclass: 'Region', properties: { subvertex: refs('Closed') } },
    { id: 'Closed', metaclass: 'State', properties: {} },
    { id: 'Loan', metaclass: 'Activity', properties: { node: refs('Record') } },
    { id: 'Record', metaclass: 'OpaqueAction', properties: {} },
  );
  const index = new NativeRedefinitionIndex(model);
  assert.deepEqual(index.containingStateMachine(identity('Closed')), identity('Gate'));
  assert.deepEqual(index.redefinitionContexts(identity('Closed')), [identity('Gate')]);
  assert.deepEqual(index.containingActivity(identity('Record')), identity('Loan'));
});

test('selected redefinition reports and exhausted work do not replace the full snapshot', () => {
  const relations = new NativeReferenceRelations(fixture());
  const definitions = new NativeRedefinitionIndex(relations);
  const before = definitions.inspect();
  assert.equal(definitions.inspectReferences([identity('readingCopy')]).elements, 1);
  assert.equal(definitions.inspect(), before);
  const exhausted = new NativeRedefinitionIndex(relations, { maxSteps: 1 }).inspect();
  assert.equal(exhausted.status, 'inconclusive');
  assert.equal(exhausted.diagnostics[0].code, 'redefinition-work-budget-exhausted');
});
