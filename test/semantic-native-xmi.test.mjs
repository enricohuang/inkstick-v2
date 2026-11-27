import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  exportNativeXmi,
  importNativeXmi,
  native25XmiProfile,
  nativeXmiProfile,
  nativeXmiProfileInfo,
  parseUmlModelJson,
  SemanticDataError,
} from '../dist/index.js';

const example = new URL('../examples/semantic/xmi-collection.model.json', import.meta.url);
const fixture = () => JSON.parse(readFileSync(example, 'utf8'));
const encode = (model = fixture(), options = {}) => exportNativeXmi(model, { profile: nativeXmiProfile, ...options });
const primary = ({ profile, resources }) => ({ profile, resources: structuredClone(resources) });
const failsWith = (code, source) => (error) => {
  assert(error instanceof SemanticDataError);
  const diagnostic = error.diagnostics.find((item) => item.code === code);
  assert(diagnostic, JSON.stringify(error.diagnostics));
  if (source) {
    assert.equal(diagnostic.source?.name, source);
    assert(diagnostic.source.line > 0);
    assert(diagnostic.source.column > 0);
  }
  return true;
};
const { xmiNamespace: xmi, umlNamespace: uml } = nativeXmiProfileInfo;
const fromXml = (contents) => ({
  profile: nativeXmiProfile,
  resources: [{
    uri: 'urn:example:xmi-direct',
    documentUri: 'file:///direct/model.xmi',
    sourceName: 'model.xmi',
    xml: `<x:XMI xmlns:x="${xmi}" xmlns:u="${uml}">${contents}</x:XMI>`,
  }],
});
const identities = { version: 1, reconcileUuids: true };

test('native XMI bundles preserve the canonical cross-resource model deterministically', () => {
  const model = fixture();
  const bundle = encode(model);
  assert.deepEqual(encode(model), bundle);
  assert.deepEqual(importNativeXmi(bundle).model, parseUmlModelJson(model));
  assert(Object.isFrozen(bundle));
  assert(Object.isFrozen(importNativeXmi(bundle).model));
});

test('primary XML supplies ownership, reference identity and escaped text without a manifest', () => {
  const bundle = encode();
  const result = importNativeXmi(primary(bundle));
  const [shelfResource, books] = result.model.resources;
  const shelf = shelfResource.elements.find((element) => element.metaclass === 'Class');
  const volume = shelfResource.elements.find((element) => element.metaclass === 'Property');
  assert.deepEqual(shelf.properties.name, ['Main\tShelf']);
  assert.deepEqual(shelf.properties.ownedAttribute, [{ ref: volume.id }]);
  assert.deepEqual(volume.properties.type, [{ resource: books.uri, ref: 'Volume' }]);
  assert(result.origins.some(({ elementId, path }) => elementId === volume.id && path.endsWith('/properties/type/0')));
});

test('UML 2.5 uses the selected namespace and requires its exact transport profile', () => {
  const model = { ...fixture(), umlVersion: '2.5' };
  const bundle = encode(model, { profile: native25XmiProfile });
  assert(bundle.resources[0].xml.includes('xmlns:uml="http://www.omg.org/spec/UML/20131001"'));
  assert.deepEqual(importNativeXmi(bundle).model, parseUmlModelJson(model));
  assert.throws(() => encode(model), failsWith('native-xmi-version'));
});

test('the preservation manifest refuses changed XML while primary XML can be imported again', () => {
  const bundle = structuredClone(encode());
  bundle.resources[0].xml = bundle.resources[0].xml.replace('Collection &amp; loans', 'Other &amp; loans');
  assert.throws(() => importNativeXmi(bundle), failsWith('preservation-source-changed'));
  assert.deepEqual(importNativeXmi(primary(bundle)).model.resources[0].elements[0].properties.name, ['Other & loans']);
});

test('an unresolved supplied-document link reports a physical source location', () => {
  const input = primary(encode());
  input.resources[0].sourceName = 'collection.xmi';
  input.resources[0].xml = input.resources[0].xml.replace('resource-1.xmi#Volume', 'unknown.xmi#Volume');
  assert.throws(() => importNativeXmi(input), (error) => {
    assert(error instanceof SemanticDataError);
    const diagnostic = error.diagnostics.find((item) => item.category === 'unresolved-resource');
    assert(diagnostic, JSON.stringify(error.diagnostics));
    assert.equal(diagnostic.source.name, 'collection.xmi');
    assert(diagnostic.source.line > 1);
    return true;
  });
});

test('approximate Real conversion requires an explicit loss decision', () => {
  const model = fixture();
  model.resources[0].elements.find(({ id }) => id === 'fee').properties.value = [{ real: '0.1' }];
  assert.throws(() => encode(model), failsWith('real-binary64-loss'));
  const bundle = encode(model, { lossMode: 'allow' });
  assert(bundle.diagnostics.some(({ code }) => code === 'real-binary64-approximation'));
  assert.deepEqual(importNativeXmi(bundle).model, parseUmlModelJson(model));
  const real = importNativeXmi(primary(bundle)).model.resources[0].elements.find(({ metaclass }) => metaclass === 'LiteralReal');
  assert.notEqual(real.properties.value[0].real, '0.1');
});

test('a passive vendor extension needs a preservation decision when the native graph changes', () => {
  const input = fromXml('<u:Package x:id="p"/><x:Extension extender="Library"><v:Hint xmlns:v="urn:example:vendor"/></x:Extension>');
  const result = importNativeXmi(input);
  assert.equal(result.extensions.length, 1);
  const edited = structuredClone(result.model);
  edited.resources[0].elements[0].properties.name = ['Library'];
  assert.throws(() => encode(edited, { extensions: result.extensions }), failsWith('opaque-anchor-changed'));
  const preserved = encode(edited, { extensions: result.extensions, extensionDecision: 'preserve' });
  assert(preserved.diagnostics.some(({ code }) => code === 'opaque-anchor-preserved'));
  assert.match(preserved.resources[0].xml, /urn:example:vendor/);
});

test('XML document declarations remain outside the supported resource transport', () => {
  const input = fromXml('<u:Package x:id="p"/>');
  input.resources[0].xml = '<!DOCTYPE XMI>' + input.resources[0].xml;
  assert.throws(() => importNativeXmi(input), failsWith('xml-declaration-forbidden', 'model.xmi'));
});

test('UUID definitions retain the canonical XML ID and record the supplied UUID', () => {
  const input = fromXml('<u:Package x:id="p" x:uuid="urn:uuid:da1624b2-1715-4102-8239-1e1b457dd20a"/>');
  const { identities: report, model } = importNativeXmi(input, { identities });
  assert.equal(model.resources[0].elements[0].id, 'p');
  assert.equal(report.definitions[0].kind, 'xml-id');
  assert.equal(report.definitions[0].uuid, 'urn:uuid:da1624b2-1715-4102-8239-1e1b457dd20a');
  assert.equal(report.fullAspectReconciliation, false);
});

test('anonymous contained definitions need an explicit opt-in and get stable provenance', () => {
  const input = fromXml('<u:Package x:id="p"><packagedElement x:type="u:Class" name="Anonymous"/></u:Package>');
  assert.throws(() => importNativeXmi(input), failsWith('anonymous-xmi-definition-unavailable', 'model.xmi'));
  const options = { identities: { ...identities, anonymousContained: true } };
  const result = importNativeXmi(input, options);
  const child = result.identities.definitions.find(({ kind }) => kind === 'synthetic');
  assert.equal(child.parent.ref, 'p');
  assert.equal(child.property, 'Package-packagedElement');
  assert.deepEqual(importNativeXmi(input, options), result);
});
