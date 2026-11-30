import assert from 'node:assert/strict';
import test from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { diagramImageUses, exportXmi, legacyXmiUmlNamespace, xmiDialects, xmiIdentity } from '@inkstick/core';

test('drawing XMI preserves ordered member addresses across Class and Object carriers', () => {
  const rows = [
    { kind: 'operation', member: { name: 'audit', type: 'Receipt' } },
    { kind: 'literal', member: 'Manual review' },
    { kind: 'attribute', member: { name: 'code', static: true } },
  ];
  for (const type of ['class', 'object']) {
    const model = { type, nodes: [{ id: 'Record', kind: type, memberCompartments: [{ separator: 'none', rows }] }], edges: [] };
    for (const dialect of xmiDialects) {
      const xml = exportXmi(model, { dialect }).xml;
      const parser = new DOMParser({ onError: (_level, message) => assert.fail(message) });
      const doc = parser.parseFromString(xml, 'application/xml');
      const compartment = doc.getElementsByTagNameNS(legacyXmiUmlNamespace, 'Classifier.feature').item(0);
      const features = Array.from(compartment.childNodes).filter(node => node.nodeType === 1);
      assert.deepEqual(features.map(node => node.localName), type === 'class'
        ? ['Operation', 'Attribute', 'Attribute'] : ['Attribute', 'Attribute', 'Attribute']);
      assert.deepEqual(features.map(node => node.getAttribute('name')), [
        type === 'class' ? 'audit(): Receipt' : 'audit: Receipt', 'Manual review', 'code',
      ]);
      assert.deepEqual(features.map(node => node.getAttribute('xmi.id')),
        rows.map((_, index) => xmiIdentity('member', `Record\0memberCompartments.0.rows.${index}`)));
      assert.equal(features[2].getAttribute('isStatic'), 'true');
    }
  }
});

test('asset discovery visits compartment titles and displayed member types', () => {
  const image = name => `<img:${name}.svg>`;
  const input = {
    type: image('semantic-type'),
    textFormat: 'creole',
    nodes: [{ id: image('id'), memberCompartments: [{
      title: image('title'), rows: [
        { kind: 'literal', member: 'Manual review' },
        { kind: 'attribute', member: { name: 'receipt', type: image('type') } },
      ],
    }] }],
  };
  assert.deepEqual(diagramImageUses(input, { richOnly: true }).map(({ path, reference }) => [path, reference.source]), [
    ['nodes.0.memberCompartments.0.title', 'title.svg'],
    ['nodes.0.memberCompartments.0.rows.1.member.type', 'type.svg'],
  ]);
});
