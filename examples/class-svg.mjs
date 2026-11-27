import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { renderSvg } from '@inkstick/core';

const input = JSON.parse(await readFile(new URL('./class.json', import.meta.url), 'utf8'));
const directory = new URL('../output/', import.meta.url);
const output = new URL('class.svg', directory);
await mkdir(directory, { recursive: true });
await writeFile(output, await renderSvg(input));
console.log(fileURLToPath(output));
