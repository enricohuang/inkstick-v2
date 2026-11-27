import { readFile } from 'node:fs/promises';
import { NativeOclIndex, parseUmlModelJson } from '@inkstick/core';

const [modelSource, expression] = await Promise.all([
  readFile(new URL('./parcel-method.model.json', import.meta.url), 'utf8'),
  readFile(new URL('./sorter-active.ocl.json', import.meta.url), 'utf8'),
]);
const model = parseUmlModelJson(modelSource);
const sorter = { ref: 'Sorter', resource: model.resources[0].uri };
const result = new NativeOclIndex(model).evaluate(expression, sorter);
console.log(result.value);
