import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { generateUmlDiagramXmiSchemas, SemanticDataError, umlDiagramXmiProfile } from '@inkstick/core';

const xsd = 'http://www.w3.org/2001/XMLSchema';
const result = generateUmlDiagramXmiSchemas();
const files = result.files;
const trees = new Map(files.map(({ fileName, content }) => [
  fileName, new DOMParser().parseFromString(content, 'application/xml').documentElement,
]));
const children = (parent, type) => Array.from(parent.getElementsByTagNameNS(xsd, type));
const declarations = (file, type, classifier) => children(trees.get(file), type)
  .find(element => element.parentNode === trees.get(file) && element.getAttribute('name') === classifier);
const failure = code => error => error instanceof SemanticDataError && error.diagnostics[0].code === code;

test('offline schema files are immutable and deterministic with exact hashes', () => {
  assert.deepEqual(generateUmlDiagramXmiSchemas({ profile: umlDiagramXmiProfile }), result);
  assert.equal(files.length, 8);
  assert(Object.isFrozen(files));
  for (const file of files) {
    assert.equal(file.bytes, Buffer.byteLength(file.content));
    assert.equal(file.sha256, createHash('sha256').update(file.content).digest('hex'));
  }
});

test('all schema imports resolve to the generated local namespace files', () => {
  const names = new Set(files.map(file => file.fileName));
  assert.equal(result.namespaces.length, 7);
  assert.equal(new Set(result.namespaces.map(({ namespace }) => namespace)).size, 7);
  for (const xml of trees.values()) {
    assert.equal(xml.namespaceURI, xsd);
    for (const element of children(xml, 'import')) {
      const local = element.getAttribute('schemaLocation');
      assert(names.has(local), local);
      assert.equal(trees.get(local).getAttribute('targetNamespace'), element.getAttribute('namespace'));
    }
  }
});

test('the configured diagramName field stays distinct from inherited UML name', () => {
  const diagram = declarations('schema-0.xsd', 'complexType', 'UMLClassDiagram');
  const names = children(diagram, 'attribute').map(element => element.getAttribute('name'));
  assert(names.includes('diagramName'));
  assert(names.includes('name'));
  assert.equal(names.filter(name => name === 'name').length, 1);
});

test('the selected DC datatype schemas have fields and no XML object attributes', () => {
  const bounds = declarations('schema-2.xsd', 'complexType', 'Bounds');
  const attributes = children(bounds, 'attribute');
  for (const field of ['x', 'y', 'width', 'height']) {
    assert(attributes.some(element => element.getAttribute('name') === field && element.getAttribute('type') === 'xs:double'));
  }
  for (const name of ['Point', 'Color', 'Bounds', 'Dimension']) {
    const type = declarations('schema-2.xsd', 'complexType', name);
    const links = children(type, 'attribute').map(element => element.getAttribute('ref')).filter(Boolean);
    assert.deepEqual(links, ['xmi:type']);
    assert.equal(children(type, 'attributeGroup').length, 0);
  }
});

test('the XML framework checks declared roots and describes nested Any contents', () => {
  const envelope = declarations('schema-xmi.xsd', 'complexType', 'XMI');
  const any = declarations('schema-xmi.xsd', 'complexType', 'Any');
  assert.equal(children(envelope, 'any')[0].getAttribute('processContents'), 'strict');
  assert.equal(children(any, 'any')[0].getAttribute('processContents'), 'skip');
  const shape = declarations('schema-0.xsd', 'complexType', 'UMLShape');
  assert(children(shape, 'element').some(field => field.getAttribute('name') === 'bounds' &&
    field.getAttribute('type') === 'xmi:Any'));
  assert.equal(result.policy.enforceMinimumMultiplicity, false);
  assert.equal(result.fullDiagramInterchangeConformance, false);
});

test('schema metadata covers actual primitive and enumerated definitions', () => {
  const real = declarations('schema-6.xsd', 'simpleType', 'Real');
  assert.equal(children(real, 'restriction')[0].getAttribute('base'), 'xs:double');
  const visibility = declarations('schema-4.xsd', 'simpleType', 'VisibilityKind');
  const literals = children(visibility, 'enumeration').map(node => node.getAttribute('value'));
  assert.deepEqual(literals.sort(), ['package', 'private', 'protected', 'public']);
});

test('schema generation validates the configured profile and positive limits', () => {
  assert.throws(() => generateUmlDiagramXmiSchemas({ profile: 'native-model' }), failure('diagram-xmi-schema-profile'));
  assert.throws(() => generateUmlDiagramXmiSchemas({ maxSteps: 0 }), failure('invalid-diagram-xmi-schema-budget'));
  assert.throws(() => generateUmlDiagramXmiSchemas({ maxBytes: 0 }), failure('invalid-diagram-xmi-schema-budget'));
});

test('byte and work exhaustion never return a partial set', () => {
  for (const options of [{ maxBytes: 500 }, { maxSteps: 100 }]) {
    assert.throws(() => generateUmlDiagramXmiSchemas(options),
      error => error instanceof SemanticDataError && error.diagnostics[0].category === 'inconclusive');
  }
});
