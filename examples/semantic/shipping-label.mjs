import { readFile } from 'node:fs/promises';
import { NativeValueSpecificationIndex, parseUmlModelJson } from '@inkstick/core';

const source = await readFile(new URL('./shipping-label.model.json', import.meta.url), 'utf8');
const model = parseUmlModelJson(source);
const resource = model.resources[0].uri;
const values = new NativeValueSpecificationIndex(model);
const [label, sequence] = values.queryMany([
  { value: { resource, ref: 'Label' }, query: 'stringValue' },
  { value: { resource, ref: 'Sequence' }, query: 'integerValue' },
]);
console.log(label.value.value, sequence.value.value);
