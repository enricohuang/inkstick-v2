import { readFile } from 'node:fs/promises';
import { NativeInstanceIndex, parseUmlModelJson } from '@inkstick/core';

const input = await readFile(new URL('./shelf-instances.model.json', import.meta.url), 'utf8');
const instances = new NativeInstanceIndex(parseUmlModelJson(input));
instances.assertInstances();
const report = instances.inspect();
console.log(`${report.instances} instances, ${report.slots} slots, ${report.instanceValues} classified instance values`);
