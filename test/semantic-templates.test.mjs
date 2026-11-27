import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { NativeClassifierIndex, NativeTemplateIndex, NativeValueSpecificationIndex, SemanticDataError, nativePrimitiveTypesLibrary } from '@inkstick/core';

const source = await readFile(new URL('../examples/semantic/batch-size-template.model.json', import.meta.url), 'utf8');
function fixture(umlVersion = '2.5.1') {
  const data = JSON.parse(source);
  const library = nativePrimitiveTypesLibrary(umlVersion);
  data.umlVersion = umlVersion;
  for (const element of data.resources[0].elements) {
    if (element.metaclass === 'LiteralInteger') element.properties.type = [library.types.Integer];
  }
  data.resources.push(library.resource);
  return data;
}
const get = (input, id) => input.resources[0].elements.find(element => element.id === id);
const identity = ref => ({ ref, resource: 'urn:example:batch-size-template' });
const refs = (...names) => names.map(ref => ({ ref }));
const hasCode = code => error => error instanceof SemanticDataError && error.diagnostics.some(issue => issue.code === code);
const binding = identity('ArchiveBinding');

test('a typed value formal obtains its default literal without an authored substitution', () => {
  for (const umlVersion of ['2.5', '2.5.1']) {
    const input = fixture(umlVersion);
    const templates = new NativeTemplateIndex(input);
    assert.doesNotThrow(() => templates.assertTemplates());
    const result = templates.binding(binding);
    assert.deepEqual(result, { binding, signature: identity('Signature'), formalOrder: 'owned-only', complete: true,
      parameters: [{ formal: identity('BatchSize'), parameteredElement: identity('FormalSize'), actual: identity('DefaultSize'), origin: 'default' }],
    });
    assert.equal(new NativeValueSpecificationIndex(input).integerValue(result.parameters[0].actual), '64');
    assert.equal(Object.hasOwn(get(input, 'ArchiveBinding').properties, 'parameterSubstitution'), false);
  }
});

test('explicit substitution takes precedence and identifies the actual occurrence', () => {
  const input = fixture();
  const library = nativePrimitiveTypesLibrary();
  get(input, 'ArchiveBinding').properties.parameterSubstitution = refs('Override');
  input.resources[0].elements.push(
    { id: 'Override', metaclass: 'TemplateParameterSubstitution', properties: { formal: refs('BatchSize'), ownedActual: refs('RequestedSize') } },
    { id: 'RequestedSize', metaclass: 'LiteralInteger', properties: { type: [library.types.Integer], value: [{ integer: '32' }] } },
  );
  const templates = new NativeTemplateIndex(input);
  assert.deepEqual(templates.binding(binding).parameters[0], {
    formal: identity('BatchSize'), parameteredElement: identity('FormalSize'), actual: identity('RequestedSize'), origin: 'explicit',
  });
});

test('omitted default leaves a binding incomplete and preserves native template status', () => {
  const input = fixture();
  delete get(input, 'BatchSize').properties.ownedDefault;
  input.resources[0].elements = input.resources[0].elements.filter(element => element.id !== 'DefaultSize');
  const templates = new NativeTemplateIndex(input);
  assert.equal(templates.isTemplate(identity('Job')), true);
  assert.equal(templates.isTemplateParameter(identity('FormalSize')), true);
  assert.deepEqual(templates.parameterSet(identity('Signature')), [identity('BatchSize')]);
  const partial = templates.status(identity('ArchiveJob'));
  assert.equal(partial.bindingStatus, 'partial');
  assert.equal(partial.bindings[0].parameters[0].origin, 'unbound');
  assert.equal(Object.hasOwn(partial.bindings[0].parameters[0], 'actual'), false);
});

test('typed default requires compatible Type and metaclass', () => {
  const input = fixture();
  get(input, 'DefaultSize').properties.type = [nativePrimitiveTypesLibrary().types.Real];
  assert.throws(() => new NativeTemplateIndex(input).binding(binding), hasCode('TemplateParameter-must_be_compatible'));
  const other = fixture();
  const defaultValue = get(other, 'DefaultSize');
  defaultValue.metaclass = 'LiteralString';
  defaultValue.properties = { type: [nativePrimitiveTypesLibrary().types.String], value: ['64'] };
  assert.throws(() => new NativeTemplateIndex(other).binding(binding), hasCode('TemplateParameter-must_be_compatible'));
});

test('a missing declared Type has the native value compatibility diagnostic', () => {
  const input = fixture();
  delete get(input, 'DefaultSize').properties.type;
  assert.throws(() => new NativeTemplateIndex(input).binding(binding), hasCode('ValueSpecification-isCompatibleWith-spec'));
});

test('declared formals retain order and distinct reference defaults', () => {
  const input = fixture();
  get(input, 'Signature').properties.ownedParameter.unshift({ ref: 'ItemType' });
  get(input, 'Jobs').properties.packagedElement.push({ ref: 'ActualItem' });
  input.resources[0].elements.push(
    { id: 'ItemType', metaclass: 'ClassifierTemplateParameter', properties: { allowSubstitutable: [false], ownedParameteredElement: refs('Item'), default: refs('ActualItem') } },
    { id: 'Item', metaclass: 'Class', properties: {} },
    { id: 'ActualItem', metaclass: 'Class', properties: {} },
  );
  const templates = new NativeTemplateIndex(input);
  const result = templates.binding(binding);
  assert.deepEqual(result.parameters.map(parameter => parameter.formal.ref), ['ItemType', 'BatchSize']);
  assert.deepEqual(result.parameters.map(parameter => parameter.actual.ref), ['ActualItem', 'DefaultSize']);
});

test('finite template analysis aborts without returning a partial binding', () => {
  const native = new NativeClassifierIndex(fixture());
  const index = new NativeTemplateIndex(native, { maxSteps: 1 });
  assert.throws(() => index.binding(binding), hasCode('template-work-budget-exhausted'));
});
