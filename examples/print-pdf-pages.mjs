import { readFile } from 'node:fs/promises';
import { renderPdf } from '@inkstick/core';

const source = await readFile(new URL('./sequence-page-breaks.ink', import.meta.url), 'utf8');
process.stdout.write(await renderPdf(source, { renderer: 'excalidraw' }));
