import { readFile } from 'node:fs/promises';
import { renderSvg } from '@inkstick/core';

const examples = { state: 'state-regions.json', activity: 'activity-swimlanes.json' };
const name = process.argv[2] ?? 'state';
if (!Object.hasOwn(examples,name)) throw new Error('Choose state or activity.');
const input = JSON.parse(await readFile(new URL(examples[name],import.meta.url), 'utf8'));
process.stdout.write(await renderSvg({ ...input, layoutOptions: { engine: 'graphviz' } },
  { renderer: process.argv[3] ?? 'inkstick' }));
