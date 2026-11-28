import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { renderMappedPng } from '@inkstick/core';

const output = process.argv[2] ?? 'output/pickup-map';
await mkdir(output, { recursive: true });
const source = await readFile(new URL('./sequence-pickup-map.ink', import.meta.url), 'utf8');
const image = await renderMappedPng(source, { name: 'pickup_map' });
await writeFile(join(output, 'pickup.png'), image.png);
await writeFile(join(output, 'pickup.html'), `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<title>Parcel pickup</title>
<img src="pickup.png" width="${image.width}" height="${image.height}" usemap="#${image.name}" alt="Parcel pickup Sequence diagram">
${image.map}</html>\n`);
