import { mkdir, writeFile } from 'node:fs/promises';
import { diagram, renderSvg } from '@inkstick/core';

const model = diagram('class').class('Account', 'Account', {
  attributes: [{ name: 'balance', type: 'Decimal', visibility: 'private' }],
  operations: [{
    name: 'credit', parameters: ['amount: Decimal'], type: 'void', visibility: 'public',
  }],
}).build();
const directory = new URL('../output/', import.meta.url);
await mkdir(directory, { recursive: true });
await writeFile(new URL('class-members.svg', directory), await renderSvg(model));
