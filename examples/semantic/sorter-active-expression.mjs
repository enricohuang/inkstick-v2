import { readFile } from 'node:fs/promises';
import { parseNativeOclExpression } from '@inkstick/core';

const source = await readFile(new URL('./sorter-active.ocl.json', import.meta.url), 'utf8');
const expression = parseNativeOclExpression(source);
console.log(`OCL ${expression.oclVersion} ${expression.expression.kind} expression`);
