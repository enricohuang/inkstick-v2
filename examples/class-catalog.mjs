import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { exportHtml } from '@inkstick/core';

const directory = resolve(process.argv[2] ?? 'output/class-catalog');
const source = await readFile(new URL('./class-catalog.ink', import.meta.url), 'utf8');
const catalog = await exportHtml(source, { renderer: 'excalidraw', metadata: true });
await mkdir(directory, { recursive: true });
for (const file of catalog.files) await writeFile(resolve(directory, file.fileName), file.text);
console.log(resolve(directory, 'index.html'));
