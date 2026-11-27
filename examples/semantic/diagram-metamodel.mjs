import { getUmlDiagramInterchangeCatalog } from '@inkstick/core';

const catalog = getUmlDiagramInterchangeCatalog();
const bounds = catalog.property('UMLShape', 'bounds');
const endpoint = catalog.property('UMLEdge', 'source');
console.log(`UMLShape.bounds comes from ${bounds.identity.source}#${bounds.identity.ref}.`);
console.log(`Its type is ${bounds.type.source}#${bounds.type.ref} with multiplicity ${bounds.lower}..${bounds.upper}.`);
console.log(`UMLEdge.source redefines ${endpoint.redefines[0].source}#${endpoint.redefines[0].ref}.`);
