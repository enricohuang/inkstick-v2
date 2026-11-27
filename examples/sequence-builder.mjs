import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { diagram, parseModel } from '@inkstick/core';

const model = diagram('sequence')
  .participant('Reader')
  .participant('Library')
  .message('Reader', 'Library', 'lookup')
  .message('Library', 'Reader', 'found', { kind: 'reply' })
  .build();
const json = JSON.parse(await readFile(new URL('./sequence.json', import.meta.url), 'utf8'));
assert.deepEqual(model, parseModel(json));
console.log(JSON.stringify(model, null, 2));
