import { readFile } from 'node:fs/promises';
import { NativeOwnershipIndex, parseUmlModelJson } from '@inkstick/core';

const source = await readFile(new URL('./billing.model.json', import.meta.url), 'utf8');
const index = new NativeOwnershipIndex(parseUmlModelJson(source));
console.log(JSON.stringify(index.allOwnedElements({ resource: 'urn:example:billing', ref: 'billing' }), null, 2));
