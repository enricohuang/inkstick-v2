import { readFile } from 'node:fs/promises';
import { parseUmlModelJson, SemanticReferenceIndex } from '@inkstick/core';

const source = await readFile(new URL('./billing.model.json', import.meta.url), 'utf8');
const model = parseUmlModelJson(source);
const index = new SemanticReferenceIndex(model);
const reference = index.references()[0];
const resolution = index.resolve(reference.reference, reference.resourceUri);
if (!resolution.ok) throw new Error(resolution.diagnostic.message);
console.log(JSON.stringify({ path: reference.path, target: resolution.target, element: resolution.element }, null, 2));
