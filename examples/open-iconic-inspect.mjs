import { getOpenIconic, openIconicNames } from '@inkstick/core';

const name = process.argv[2] ?? 'check';
const icon = getOpenIconic(name);
if (!icon) throw new RangeError(`Unknown icon ${name}. Example names: ${openIconicNames.slice(0, 5).join(', ')}.`);
console.log(JSON.stringify({ name, available: openIconicNames.length, icon }, null, 2));
