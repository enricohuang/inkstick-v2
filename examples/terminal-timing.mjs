import { readFile } from 'node:fs/promises';
import { renderText } from '@inkstick/core';

const model = JSON.parse(await readFile(new URL('./timing-exact-captions.json', import.meta.url), 'utf8'));
process.stdout.write((await renderText(model)).text);
