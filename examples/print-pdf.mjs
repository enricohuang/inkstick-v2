import { readFile } from 'node:fs/promises';
import { render, svgsToPdf } from '@inkstick/core';

const source = await readFile(new URL('./class.ink', import.meta.url), 'utf8');
const pages = [];
for (const renderer of ['inkstick', 'excalidraw']) {
  const drawing = await render(source, { renderer });
  pages.push(drawing.svg);
}
process.stdout.write(await svgsToPdf(pages));
