import { readFile } from 'node:fs/promises';
import { parseDiagram } from '@inkstick/core';

const source = await readFile(new URL('./class.json', import.meta.url), 'utf8');
console.log(JSON.stringify(parseDiagram(JSON.parse(source)), null, 2));
