import { readFile } from 'node:fs/promises';
import { exportScxml } from '@inkstick/core';

const profile = process.argv.includes('--statechart') ? 'statechart' : 'diagram';
const source = await readFile(new URL(profile === 'statechart' ? 'statechart.json' : 'state.ink', import.meta.url), 'utf8');
const input = profile === 'statechart' ? JSON.parse(source) : source;
const result = exportScxml(input, { profile, metadata: process.argv.includes('--metadata') });
if (process.argv.includes('--diagnostics')) {
  console.log(JSON.stringify(result.diagnostics, null, 2));
} else {
  process.stdout.write(result.xml);
}
