import { readFile } from 'node:fs/promises';
import { NativeRedefinitionIndex, parseUmlModelJson } from '@inkstick/core';

const source = await readFile(new URL('./reading-room-redefinition.model.json', import.meta.url), 'utf8');
const model = parseUmlModelJson(source);
const definitions = new NativeRedefinitionIndex(model);
definitions.assertRedefinitions();
for (const decision of definitions.inspect().decisions) {
  console.log(`${decision.redefining.ref} redefines ${decision.redefined.ref} using ${decision.consistencyQuery}`);
}
