import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { NativePropertyIndex, NativeReferenceRelations, SemanticDataError } from '@inkstick/core';

const [model, subsets] = await Promise.all(['inventory-ends', 'collection-subsets'].map(name => readFile(new URL(`../examples/semantic/${name}.model.json`, import.meta.url), 'utf8')));
const fixture = () => JSON.parse(model);
const element = (input, id) => input.resources[0].elements.find(item => item.id === id);
const identity = ref => ({ ref, resource: 'urn:example:inventory-ends' });
const refs = (...names) => names.map(ref => ({ ref }));
const codes = report => report.diagnostics.map(issue => issue.code);

test('exact opposite and classifier identity are exposed for a composite qualified association end', () => {
  for (const umlVersion of ['2.5', '2.5.1']) {
    const index = new NativePropertyIndex({ ...fixture(), umlVersion });
    assert.deepEqual(index.classifier(identity('stock')), identity('Shelf'));
    assert.deepEqual(index.opposite(identity('stock')), identity('location'));
    assert.equal(index.isComposite(identity('stock')), true);
    assert.equal(index.inspect().status, 'pass-facet');
    assert.equal(index.inspect().checkedCompositeAssociations, 1);
    assert.equal(Object.hasOwn(index.inspect(), 'subsetting'), false);
  }
});

test('composition checks the upper bound of the opposite and admits unbounded composite collections', () => {
  const input = fixture();
  element(input, 'location').properties.upperValue = refs('TooManyShelves');
  for (const value of [{ integer: '2' }, { integer: '9007199254740993' }, { unlimited: '*' }]) {
    const candidate = structuredClone(input);
    candidate.resources[0].elements.push({ id: 'TooManyShelves', metaclass: 'LiteralUnlimitedNatural', properties: { value: [value] } });
    const result = new NativePropertyIndex(candidate).inspect();
    assert.deepEqual(result.diagnostics.map(issue => [issue.code, issue.elementId]), [['Property-multiplicity_of_composite', 'stock']]);
  }
});

test('an incorrect explicit isComposite assertion names its canonical field', () => {
  const input = fixture();
  element(input, 'stock').properties.isComposite = [false];
  const index = new NativePropertyIndex(input);
  assert.throws(() => index.assertProperties(), error => error instanceof SemanticDataError &&
    error.diagnostics[0].code === 'Property-isComposite.1-spec' && error.diagnostics[0].path === '/resources/0/elements/3/properties/isComposite');
});

test('a qualified property needs association end membership', () => {
  const input = fixture();
  input.resources[0].elements = input.resources[0].elements.filter(row => row.id !== 'Storage');
  const result = new NativePropertyIndex(input).inspect();
  assert.deepEqual(codes(result), ['Property-qualified_is_association_end']);
});

test('a subtype of the owning classifier fails the exact opposite Type check', () => {
  const input = fixture();
  input.resources[0].elements.push(
    { id: 'ReserveShelf', metaclass: 'Class', properties: { generalization: refs('ReserveIsShelf') } },
    { id: 'ReserveIsShelf', metaclass: 'Generalization', properties: { general: refs('Shelf') } },
  );
  element(input, 'location').properties.type = refs('ReserveShelf');
  assert.deepEqual(codes(new NativePropertyIndex(input).inspect()), ['Property-type_of_opposite_end']);
});

test('derived union checks independently require derived and read-only flags', () => {
  const input = fixture();
  const props = element(input, 'stock').properties;
  props.isDerivedUnion = [true];
  assert.deepEqual(codes(new NativePropertyIndex(input).inspect()), ['Property-derived_union_is_read_only', 'Property-derived_union_is_derived']);
  props.isReadOnly = [true];
  props.isDerived = [true];
  assert.equal(new NativePropertyIndex(input).inspect().status, 'pass-facet');
});

test('Property reports include selected subsetting and carry shared budget exhaustion', () => {
  const input = JSON.parse(subsets);
  const relations = new NativeReferenceRelations(input);
  const accepted = new NativePropertyIndex(relations).inspect();
  assert.equal(accepted.subsetting.checkedSubsettings, 1);
  const partial = new NativePropertyIndex(relations, { maxSteps: 6 }).inspect();
  assert.equal(partial.status, 'inconclusive');
  assert.ok(codes(partial).includes('property-work-budget-exhausted'));
});
