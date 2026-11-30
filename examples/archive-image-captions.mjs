import { readFile } from 'node:fs/promises';
import { compileText, compileTextAsync, createMemoryLibraryResolver, DiagramError, render } from '@inkstick/core';

// The pack contains dispatch/checkpoint.ink and its neighbouring dock-mark.svg.
const bytes = await readFile(new URL('./image-assets/dispatch-caption-pack.zip', import.meta.url));
const library = createMemoryLibraryResolver({ 'dispatch.zip': bytes });
const source = '!import dispatch.zip\n!include dispatch/checkpoint.ink\nclass Dispatch\nCheckpoint --> Dispatch';
const compiled = process.argv.includes('--async')
  ? await compileTextAsync(source, { library: async request => library(request) })
  : compileText(source, { library });
if (!compiled.ok) throw new DiagramError(compiled.diagnostics, compiled.logs);
console.log((await render(compiled.input)).svg);
