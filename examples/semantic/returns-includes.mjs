import { readFile } from 'node:fs/promises';
import { NativeUseCaseIndex, parseUmlModelJson } from '@inkstick/core';

const source = await readFile(new URL('./returns-includes.model.json', import.meta.url), 'utf8');
const model = parseUmlModelJson(source);
const index = new NativeUseCaseIndex(model);
const root = { ref: 'ReturnItem', resource: model.resources[0].uri };
console.log(index.allIncludedUseCases(root).map(target => target.ref).join(', '));
