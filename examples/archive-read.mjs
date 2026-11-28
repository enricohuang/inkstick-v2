import { readFile } from 'node:fs/promises';
import { createArchiveLibrary, parseText } from '@inkstick/core';

const bytes = await readFile(new URL('./archive-library/dispatch.zip', import.meta.url));
const library = createArchiveLibrary(bytes, { id: 'dispatch.zip' });
const model = parseText('!include dispatch/route.ink', { include: library.include });
console.log(JSON.stringify(model, null, 2));
