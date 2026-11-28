import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

const source = process.argv[2];
if (!source) throw new Error('Provide the Unicode 17.0.0 EastAsianWidth.txt path.');
const bytes = readFileSync(source);
const sha256 = createHash('sha256').update(bytes).digest('hex');
if (sha256 !== 'ea7ce50f3444a050333448dffef1cadd9325af55cbb764b4a2280faf52170a33') {
  throw new Error('Unexpected EastAsianWidth.txt SHA-256.');
}

const ranges = [];
for (const line of bytes.toString('utf8').split('\n')) {
  const [code, property] = line.split('#', 1)[0].split(';').map(part => part.trim());
  if (property !== 'W' && property !== 'F') continue;
  const [start, end = start] = code.split('..').map(value => Number.parseInt(value, 16));
  const previous = ranges.at(-1);
  if (previous && start <= previous[1] + 1) previous[1] = Math.max(previous[1], end);
  else ranges.push([start, end]);
}
console.log('// Unicode 17.0.0 East Asian Width W/F. See third_party/unicode/PROVENANCE.md.');
console.log('export const wideCodePoints: readonly (readonly [number, number])[] = [');
for (const range of ranges) console.log('  [' + range.map(value => '0x' + value.toString(16)).join(', ') + '],');
console.log('];');
