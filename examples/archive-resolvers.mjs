import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { createFileLibraryResolver, createMemoryLibraryResolver, parseText } from '@inkstick/core';

const fixture = new URL('./archive-library/dispatch.zip', import.meta.url);
const filename = 'dispatch.zip';
const resolveLibrary = process.argv[2] === 'file'
  ? createFileLibraryResolver({ baseDirectory: fileURLToPath(new URL('./archive-library/', import.meta.url)) })
  : createMemoryLibraryResolver({ [filename]: await readFile(fixture) });
const library = resolveLibrary({ target: filename, location: { line: 1, column: 1 } });
if (!library) throw new Error('The dispatch source library is missing.');
const model = parseText('!include dispatch/route.ink', { include: library.include });
console.log(JSON.stringify(model, null, 2));
