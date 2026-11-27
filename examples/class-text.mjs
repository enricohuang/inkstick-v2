import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { parseDiagram } from '@inkstick/core';

const json = JSON.parse(await readFile(new URL('./class.json', import.meta.url), 'utf8'));
const text = await readFile(new URL('./class.ink', import.meta.url), 'utf8');
const model = parseDiagram(text);
assert.deepEqual(model, parseDiagram(json));
console.log(JSON.stringify(model, null, 2));
