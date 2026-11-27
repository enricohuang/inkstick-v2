import { readFile } from 'node:fs/promises';
import { NativeBehaviorIndex, parseUmlModelJson } from '@inkstick/core';

const source = await readFile(new URL('./parcel-method.model.json', import.meta.url), 'utf8');
const model = parseUmlModelJson(source);
const method = { resource: model.resources[0].uri, ref: 'Routing' };
const behaviors = new NativeBehaviorIndex(model);
behaviors.assertMethods();
console.log(`Context ${behaviors.context(method).ref}`);
console.log(`Inputs ${behaviors.inputParameters(method).map(parameter => parameter.ref).join(', ')}`);
console.log(`Outputs ${behaviors.outputParameters(method).map(parameter => parameter.ref).join(', ')}`);
