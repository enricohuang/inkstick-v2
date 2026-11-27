import { readFile } from 'node:fs/promises';
import { NativeClassifierIndex, parseUmlModelJson } from '@inkstick/core';

const source = await readFile(new URL('./sorter-classifier.model.json', import.meta.url), 'utf8');
const model = parseUmlModelJson(source);
const classifiers = new NativeClassifierIndex(model);
const sorter = { ref: 'SmartSorter', resource: model.resources[0].uri };
const names = results => results.map(result => result.ref).sort().join(', ');
console.log(`Features: ${names(classifiers.allFeatures(sorter))}`);
console.log(`Slottable properties: ${names(classifiers.allSlottableFeatures(sorter))}`);
console.log(`Realized interfaces: ${names(classifiers.allRealizedInterfaces(sorter))}`);
console.log(`Used interfaces: ${names(classifiers.directlyUsedInterfaces(sorter))}`);
