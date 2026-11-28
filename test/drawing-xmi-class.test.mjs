import assert from 'node:assert/strict';
import test from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import {
  diagram, DiagramError, exportXmi, inkstickXmiNamespace, legacyXmiUmlNamespace,
  parseText, supportedUmlVersions, xmiDialects, xmiIdentity,
} from '@inkstick/core';
import { borrowingDrawing, catalogueDrawing } from '../examples/drawing-xmi.mjs';

const parse = xml => new DOMParser({
  onError: (_level, message) => { throw new Error(message); },
}).parseFromString(xml, 'application/xml');
const elements = (doc, name) => Array.from(doc.getElementsByTagNameNS(legacyXmiUmlNamespace, name));
const definition = (doc, name, id) => elements(doc, name).find(element => element.getAttribute('xmi.id') === id);

function checkReferences(doc) {
  assert.equal(doc.documentElement.nodeName, 'XMI');
  const elements = Array.from(doc.getElementsByTagName('*'));
  const ids = elements.filter(element => element.hasAttribute('xmi.id')).map(element => element.getAttribute('xmi.id'));
  assert.equal(new Set(ids).size, ids.length);
  for (const element of elements) {
    for (const field of ['xmi.idref', 'association', 'child', 'parent', 'namespace', 'participant']) {
      if (element.hasAttribute(field)) assert.ok(ids.includes(element.getAttribute(field)), element.nodeName + '.' + field);
    }
    if (element.localName === 'AssociationEnd' && element.hasAttribute('type'))
      assert.ok(ids.includes(element.getAttribute('type')));
  }
}

test('four Class carriers preserve deterministic classifier and feature identities', () => {
  const canonical = catalogueDrawing().build();
  for (const dialect of xmiDialects) {
    const result = exportXmi(canonical, { dialect });
    const doc = parse(result.xml);
    checkReferences(doc);
    assert.equal(result.family, 'class');
    assert.equal(result.classifierCount, 3);
    assert.equal(result.relationshipCount, dialect === 'standard' ? 0 : 2);
    assert.equal(result.xml, exportXmi(catalogueDrawing(), { dialect }).xml);
    assert.equal(elements(doc, 'Package').length, ['argo', 'script'].includes(dialect) ? 1 : 0);
    assert.equal(definition(doc, 'Class', xmiIdentity('node', 'Book')).getAttribute('name'), 'Book & edition');
    assert.equal(definition(doc, 'Attribute', xmiIdentity('member', 'Book\0attributes.0')).getAttribute('name'), 'isbn: String');
    assert.equal(definition(doc, 'Operation', xmiIdentity('member', 'Book\0operations.0')).getAttribute('name'), 'lookup(code: String): Book');
  }
});

test('relationship roles and aggregation survive dialect-specific identity syntax', () => {
  for (const dialect of ['star', 'argo', 'script']) {
    const doc = parse(exportXmi(catalogueDrawing(), { dialect }).xml);
    const [whole, part] = elements(doc, 'AssociationEnd');
    const participant = dialect === 'script' ? 'participant' : 'type';
    assert.equal(whole.getAttribute('aggregation'), 'composite');
    assert.equal(whole.getAttribute(participant), xmiIdentity('node', 'Catalogue'));
    assert.equal(whole.getAttribute('multiplicity'), '1');
    assert.equal(part.getAttribute(participant), xmiIdentity('node', 'Book'));
    assert.equal(part.getAttribute('name'), 'books');
    assert.equal(part.getAttribute('multiplicity'), '0..*');
    assert.equal(elements(doc, 'Abstraction').length, 1);
  }
  const standard = exportXmi(catalogueDrawing(), { dialect: 'standard' });
  assert.ok(standard.diagnostics.some(item => item.code === 'xmi-relations-omitted'));
});

test('Object carriers keep display slots and links as passive model facts', () => {
  const result = exportXmi(borrowingDrawing(), { metadata: true });
  const doc = parse(result.xml);
  assert.equal(result.family, 'object');
  assert.equal(result.objectCount, 2);
  assert.equal(result.relationshipCount, 1);
  assert.equal(result.model.edges[0].kind, 'link');
  assert.deepEqual(elements(doc, 'Attribute').map(element => element.getAttribute('name')), ['state = ready', 'read()']);
  assert.equal(elements(doc, 'Operation').length, 0);
  const metadata = doc.getElementsByTagNameNS(inkstickXmiNamespace, 'metadata').item(0);
  assert.deepEqual(JSON.parse(metadata.getAttribute('model')), result.model);
  assert.ok(result.diagnostics.some(item => item.code === 'xmi-object-carrier' && item.hint));
  checkReferences(doc);
});

test('canonical text exports retain source edition and optionally carry exact source', () => {
  for (const edition of supportedUmlVersions) {
    const source = `uml ${edition}\nclass Shelf\nclass Parcel\nShelf -- Parcel\n`;
    const result = exportXmi(source, { metadata: true });
    const doc = parse(result.xml);
    assert.deepEqual(result.model, parseText(source));
    assert.equal(result.model.umlVersion, edition);
    assert.deepEqual(result.serialization, { xmiVersion: '1.1', umlVersion: '1.4' });
    assert.equal(doc.getElementsByTagNameNS(inkstickXmiNamespace, 'metadata').item(0).getAttribute('source'), source);
    assert.equal(result.diagnostics.find(item => item.code === 'xmi-legacy-projection').location.line, 1);
  }
});

test('classifier and relationship identity stay stable across placement and captions', () => {
  const model = catalogueDrawing().build();
  const variant = structuredClone(model);
  variant.direction = 'left';
  variant.seed = 103;
  delete variant.edges[0].layout;
  assert.equal(exportXmi(variant).xml, exportXmi(model).xml);
  variant.nodes[2].label = 'New caption';
  const node = definition(parse(exportXmi(variant).xml), 'Class', xmiIdentity('node', 'Book'));
  assert.equal(node.getAttribute('name'), 'New caption');

  const inherited = diagram('class').class('A').class('B').inherit('B','A');
  const row = elements(parse(exportXmi(inherited, { dialect: 'star' }).xml), 'Generalization')[0];
  assert.equal(row.getAttribute('child'), xmiIdentity('node', 'B'));
  assert.equal(row.getAttribute('parent'), xmiIdentity('node', 'A'));
});

test('invalid XML text reports its original authoring position before producing an artifact', () => {
  assert.throws(() => exportXmi('  class "Invalid\u0001caption" as Record'), error => {
    assert.ok(error instanceof DiagramError);
    const diagnostic = error.diagnostics.find(item => item.code === 'xmi-xml-character');
    assert.equal(diagnostic.path, 'nodes.0');
    assert.deepEqual(diagnostic.location, { line: 1, column: 3 });
    assert.ok(diagnostic.hint);
    return true;
  });
  assert.throws(() => exportXmi(catalogueDrawing(), { dialect: 'unknown' }), /dialect/);
  assert.throws(() => exportXmi(borrowingDrawing(), { metadata: 'yes' }), /boolean/);
});
