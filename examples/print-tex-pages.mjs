import { readFile } from 'node:fs/promises';
import { iterateLatexDocuments } from '@inkstick/core';

const input = await readFile(new URL('./visio-documents.ink', import.meta.url), 'utf8');
const page = Number(process.argv[2] ?? '2');
for await (const drawing of iterateLatexDocuments(input, { document: 'handoff', page, renderer: 'excalidraw', metadata: true })) {
  if (drawing.assets.length) throw new Error('Write the returned PNG files beside the selected drawing.');
  process.stdout.write(drawing.tex);
}
