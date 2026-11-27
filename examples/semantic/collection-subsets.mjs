import { readFile } from 'node:fs/promises';
import { NativePropertySubsettingIndex, parseUmlModelJson } from '@inkstick/core';

const source = await readFile(new URL('./collection-subsets.model.json', import.meta.url), 'utf8');
const model = parseUmlModelJson(source);
const index = new NativePropertySubsettingIndex(model);
index.assertSubsettings();
for (const item of index.inspect().decisions) {
  console.log(`${item.property.ref} subsets ${item.target.ref} in context ${item.sourceContext.map(type => type.ref).join(', ')}`);
}
