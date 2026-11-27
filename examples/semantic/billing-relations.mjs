import { readFile } from 'node:fs/promises';
import { NativeReferenceRelations, parseUmlModelJson } from '@inkstick/core';

const source = await readFile(new URL('./billing.model.json', import.meta.url), 'utf8');
const relations = new NativeReferenceRelations(parseUmlModelJson(source));
const account = { resource: 'urn:example:billing', ref: 'account' };
console.log(JSON.stringify(relations.referenceSet(account, 'namespace'), null, 2));
