import { readFile } from 'node:fs/promises';
import { NativePropertyIndex, parseUmlModelJson } from '@inkstick/core';

const input = await readFile(new URL('./inventory-ends.model.json', import.meta.url), 'utf8');
const model = parseUmlModelJson(input);
const index = new NativePropertyIndex(model);
index.assertProperties();
const stock = { ref: 'stock', resource: model.resources[0].uri };
console.log(`${index.classifier(stock).ref}.${stock.ref} has composite opposite ${index.opposite(stock).ref}`);
