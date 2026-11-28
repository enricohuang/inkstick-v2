import { readFile } from 'node:fs/promises';
import { iterateVdxDocuments } from '@inkstick/core';

const source = await readFile(new URL('./visio-documents.ink', import.meta.url), 'utf8');
const page = Number(process.argv[2] ?? '2');
for await (const drawing of iterateVdxDocuments(source, { document: 'handoff', page, renderer: 'excalidraw', metadata: true }))
  process.stdout.write(drawing.xml);
