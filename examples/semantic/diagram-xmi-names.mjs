import { UmlDiagramXmiBindingIndex } from '@inkstick/core';

const bindings = new UmlDiagramXmiBindingIndex();
const shape = bindings.classifierName('UMLShape');
const bounds = bindings.features('UMLShape').find(({ localName }) => localName === 'bounds');
const names = bindings.inspect().collisions.find(({ classifier }) => classifier.ref === 'UMLClassDiagram');

console.log(`${shape.qname} uses ${shape.namespace}`);
console.log(`${bounds.localName} maps to ${bounds.valueKind}`);
console.log(`The default XML name "${names.name}" has ${names.properties.length} declaring properties`);
