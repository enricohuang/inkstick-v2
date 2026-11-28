import { readFile } from 'node:fs/promises';
import { exportScxml } from '@inkstick/core';

const source = await readFile(new URL('state.ink', import.meta.url), 'utf8');
const result = exportScxml(source, { metadata: process.argv.includes('--metadata') });
if (process.argv.includes('--diagnostics')) {
  console.log(JSON.stringify(result.diagnostics, null, 2));
} else {
  process.stdout.write(result.xml);
}
