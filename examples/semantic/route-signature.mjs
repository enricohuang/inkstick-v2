import { readFile } from 'node:fs/promises';
import { NativeOperationIndex, parseUmlModelJson } from '@inkstick/core';

const input = await readFile(new URL('./parcel-method.model.json', import.meta.url), 'utf8');
const model = parseUmlModelJson(input);
const operations = new NativeOperationIndex(model);
operations.assertOperations();
const route = operations.signature({ resource: model.resources[0].uri, ref: 'Route' });
console.log(`Route takes ${route.inputParameters.map(parameter => parameter.ref).join(', ')}`);
console.log(`Route returns ${route.returnParameters.map(parameter => parameter.ref).join(', ')} (${route.lower}..${route.upper})`);
