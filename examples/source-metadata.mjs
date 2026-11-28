import { readFile, writeFile } from 'node:fs/promises';
import { extractSource, parseText, renderSvg, withSvgMetadata } from '@inkstick/core';

const source = await readFile(new URL('./sequence.ink', import.meta.url), 'utf8');
const model = parseText(source);
const svg = await renderSvg(model);
const attached = withSvgMetadata(svg, { version: 1, producer: 'inkstick', renderer: 'inkstick', model, source });
if (process.argv[2]) await writeFile(process.argv[2], attached);
process.stdout.write(extractSource(attached));
