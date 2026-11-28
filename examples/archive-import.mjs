import { readFile } from 'node:fs/promises';
import { createMemoryLibraryResolver, parseText } from '@inkstick/core';

const fixture = new URL('./archive-library/dispatch.zip', import.meta.url);
const library = createMemoryLibraryResolver({ 'dispatch.zip': await readFile(fixture) });
const source = `!$library = "dispatch.zip"
!import $library
!include dispatch/route.ink`;
const model = parseText(source, { library });
console.log(JSON.stringify(model, null, 2));
