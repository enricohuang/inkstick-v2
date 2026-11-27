import { readFile } from 'node:fs/promises';
import { NativeCallActionIndex, parseUmlModelJson } from '@inkstick/core';

const source = await readFile(new URL('./register-parcel.model.json', import.meta.url), 'utf8');
const model = parseUmlModelJson(source);
const calls = new NativeCallActionIndex(model);
calls.assertCalls();
const signature = calls.signature({ resource: model.resources[0].uri, ref: 'CheckIn' });
console.log(`${signature.call.ref} invokes ${signature.callee.ref} with ${signature.argumentPins.length} argument and ${signature.resultPins.length} result`);
