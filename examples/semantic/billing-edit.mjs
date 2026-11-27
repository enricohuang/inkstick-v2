import { readFile } from 'node:fs/promises';
import { parseUmlModelJson, SemanticResourceRepository, serializeUmlModelJson } from '@inkstick/core';

const source = await readFile(new URL('./billing.model.json', import.meta.url), 'utf8');
const repository = new SemanticResourceRepository(parseUmlModelJson(source));
const before = repository.snapshot();
const edit = repository.beginTransaction();
edit.renameElement('urn:example:billing', 'account', 'Customer Account');
const after = edit.commit();
if (before.resources[0].elements[1].properties.name[0] !== 'Account') {
  throw new Error('The prior revision changed.');
}
console.log(serializeUmlModelJson(after));
