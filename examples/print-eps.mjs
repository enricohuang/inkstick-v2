import { readFile } from 'node:fs/promises';
import { render, svgToEps } from '@inkstick/core';

const source = await readFile(new URL('./class.ink', import.meta.url), 'utf8');
const image = await render(source, { renderer: process.argv[2] ?? 'inkstick' });
const text = process.argv[3] ?? 'outlines';
process.stdout.write(svgToEps(image.svg, { text }));
