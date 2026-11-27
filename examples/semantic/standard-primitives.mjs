import { NativePrimitiveTypeIndex, nativePrimitiveTypesLibrary, parseUmlModelJson } from '@inkstick/core';

const library = nativePrimitiveTypesLibrary('2.5.1');
const document = parseUmlModelJson({ format: 'inkstick.uml-model', version: 1, umlVersion: '2.5.1', resources: [library.resource] });
const index = new NativePrimitiveTypeIndex(document);
const binding = index.lookup(library.types.UnlimitedNatural);
console.log(`${binding.type.ref} uses the ${binding.kind} domain from ${binding.source.url}`);
