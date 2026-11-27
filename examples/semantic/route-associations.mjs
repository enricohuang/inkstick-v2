import { readFile } from 'node:fs/promises';
import { NativeAssociationIndex, parseUmlModelJson } from '@inkstick/core';

const source = await readFile(new URL('./route-associations.model.json', import.meta.url), 'utf8');
const model = parseUmlModelJson(source);
const associations = new NativeAssociationIndex(model);
associations.assertAssociations();
const specialization = { ref: 'TrackedRoute', resource: model.resources[0].uri };
console.log(`Tracked route end types: ${associations.endTypes(specialization).map(type => type.ref).sort().join(', ')}`);
console.log(`Checked direct specializations: ${associations.inspect().checkedSpecializations}`);
