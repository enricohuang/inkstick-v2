import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  eclipseUml2XmiProfile, exportEclipseUml2Xmi, getEclipseUml2XmiCapabilities,
  importEclipseUml2Xmi, prepareEclipseUml2XmiExportArtifacts, prepareEclipseUml2XmiImportArtifacts,
  SemanticDataError,
} from '@inkstick/core';

const library = new URL('../examples/semantic/eclipse-uml2-library.model.json', import.meta.url);
const fixture = () => JSON.parse(readFileSync(library, 'utf8'));
const primary = ({ profile, resources }) => ({ profile, resources: structuredClone(resources) });
const encode = () => exportEclipseUml2Xmi(fixture());
const withToolAnnotations = xml => xml.replace(
  '<xmi:XMI ',
  '<xmi:XMI xmi:version="20131001" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" ' +
    'xsi:schemaLocation="http://www.omg.org/spec/UML/20131001 http://www.eclipse.org/uml2/5.0.0/UML" ',
);
const failsWith = (code, check = () => {}) => error => {
  assert(error instanceof SemanticDataError);
  const issue = error.diagnostics.find(item => item.code === code);
  assert(issue, JSON.stringify(error.diagnostics));
  check(issue);
  return true;
};

test('the Eclipse adapter projects native 2.5.1 to the selected UML 2.5 wire encoding', () => {
  const capabilities = getEclipseUml2XmiCapabilities();
  const result = encode();
  assert.equal(result.profile, eclipseUml2XmiProfile);
  assert.equal(capabilities.version, '5.6.0.v20260216-0916');
  assert.equal(capabilities.factory, 'XMI2UMLResource.Factory.INSTANCE');
  assert.equal(result.report.sourceUmlVersion, '2.5.1');
  assert.equal(result.report.targetUmlVersion, '2.5');
  assert.match(result.resources[0].xml, /xmlns:uml="http:\/\/www\.omg\.org\/spec\/UML\/20131001"/);
  assert.deepEqual(importEclipseUml2Xmi(result).model, fixture());
});

test('primary tool XML normalizes only recorded metadata and preserves physical origins', () => {
  const input = primary(encode());
  const resource = input.resources[0];
  resource.xml = withToolAnnotations(resource.xml).replace('<ownedAttribute', '\n      <ownedAttribute');
  resource.sourceName = 'library.uml';
  const result = importEclipseUml2Xmi(input);
  assert.deepEqual(result.report.removedTransportAnnotations.map(({ name }) => name), ['version', 'schemaLocation']);
  assert.equal(result.model.umlVersion, '2.5.1');
  const title = result.model.resources[0].elements.find(({ id }) => id === 'Title');
  assert.deepEqual(title.properties.type, [{ ref: 'Book' }]);
  const origin = result.origins.find(({ elementId }) => elementId === 'Title');
  assert.equal(origin.source.name, 'library.uml');
  assert.equal(origin.source.offset, resource.xml.indexOf('<ownedAttribute'));
});

test('unrecognized tool metadata and changed preservation are diagnosed independently', () => {
  const input = primary(encode());
  input.resources[0].xml = withToolAnnotations(input.resources[0].xml).replace('xmi:version="20131001"', 'xmi:version="20000101"');
  assert.throws(() => importEclipseUml2Xmi(input), failsWith('eclipse-cell-transport-version'));
  const preserved = structuredClone(encode());
  preserved.resources[0].xml = withToolAnnotations(preserved.resources[0].xml);
  assert.throws(() => importEclipseUml2Xmi(preserved), failsWith('eclipse-cell-preservation-transport'));
});

test('unsupported fact refuses even when the caller permits conversion losses', () => {
  const model = fixture();
  model.resources[0].elements.find(({ id }) => id === 'Copy').properties.isAbstract = [true];
  assert.throws(() => exportEclipseUml2Xmi(model, { lossMode: 'allow' }), failsWith('eclipse-cell-property', rule => {
    assert.equal(rule.elementId, 'Copy');
    assert(rule.path.endsWith('/properties/isAbstract'));
  }));
});

test('resource count and explicit XML IDs are enforced', () => {
  const aliases = fixture();
  aliases.resources[0].elements[1].id = 'Not an XML name';
  assert.throws(() => exportEclipseUml2Xmi(aliases), failsWith('eclipse-cell-identity'));
  const multiple = fixture();
  multiple.resources.push({ uri: 'urn:example:second-library', elements: [] });
  assert.throws(() => exportEclipseUml2Xmi(multiple), failsWith('eclipse-cell-resource-scope'));
});

test('an unrelated codec option and a passive-model accessor are rejected before evaluation', () => {
  assert.throws(() => importEclipseUml2Xmi(primary(encode()), { expandedProfiles: true }), failsWith('eclipse-cell-option-scope'));
  const model = fixture();
  Object.defineProperty(model, 'resources', {
    enumerable: true,
    get() { assert.fail('Model reads must use passive descriptors'); },
  });
  assert.throws(() => exportEclipseUml2Xmi(model), failsWith('diagram-executable-descriptor'));
});

test('the adapter rejects the model edition outside its declared source scope', () => {
  const model = { ...fixture(), umlVersion: '2.5' };
  assert.throws(() => exportEclipseUml2Xmi(model), failsWith('eclipse-cell-model-version'));
});

test('adapter reports and exact XML bytes are included in hashed SDK artifact directories', () => {
  const prepared = prepareEclipseUml2XmiExportArtifacts(fixture());
  const restored = prepareEclipseUml2XmiImportArtifacts(prepared.bundle);
  assert.deepEqual(restored.imported.model, fixture());
  for (const { manifest, files } of [prepared, restored]) {
    assert.equal(manifest.format, 'inkstick.eclipse-uml2-xmi-artifacts');
    for (const { fileName, bytes, sha256 } of manifest.files) {
      const { content } = files.find(file => file.fileName === fileName);
      assert.equal(bytes, Buffer.byteLength(content));
      assert.equal(sha256, createHash('sha256').update(content).digest('hex'));
    }
    assert(files.some(file => file.fileName === 'adapter-report.json'));
  }
});
