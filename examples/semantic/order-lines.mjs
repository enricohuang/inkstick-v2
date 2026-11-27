import { NativeMultiplicityIndex, parseUmlModelJson } from '@inkstick/core';

const uri = 'urn:example:orders';
const model = parseUmlModelJson({
  format: 'inkstick.uml-model', version: 1, umlVersion: '2.5.1',
  resources: [{ uri, elements: [
    { id: 'Order', metaclass: 'Class', properties: { name: ['Order'], ownedAttribute: [{ ref: 'lines' }] } },
    { id: 'LineItem', metaclass: 'Class', properties: { name: ['LineItem'] } },
    { id: 'lines', metaclass: 'Property', properties: {
      name: ['lines'], type: [{ ref: 'LineItem' }], lowerValue: [{ ref: 'one' }], upperValue: [{ ref: 'many' }],
      isOrdered: [true], isUnique: [false],
    } },
    { id: 'one', metaclass: 'LiteralInteger', properties: { value: [{ integer: '1' }] } },
    { id: 'many', metaclass: 'LiteralUnlimitedNatural', properties: { value: [{ unlimited: '*' }] } },
  ] }],
});

const index = new NativeMultiplicityIndex(model);
const lines = { ref: 'lines', resource: uri };
const { lower, upper, collectionKind } = index.multiplicity(lines);
console.log(`Order lines: ${lower}..${upper} (${collectionKind})`);
console.log(`Allows an empty order: ${index.allowsCount(lines, '0')}`);
