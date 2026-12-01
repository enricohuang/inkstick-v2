import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { renderPng } from '@inkstick/core';

const source = await readFile(new URL('braille-parcel.ink', import.meta.url), 'utf8');
const output = process.argv[2] ?? 'output/braille-png.png';
const png = await renderPng(source, { pngPresentation: 'braille', metadata: true });
await mkdir(dirname(output), { recursive: true });
await writeFile(output, png);
console.log(output);
