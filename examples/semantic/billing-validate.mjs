import { readFile } from 'node:fs/promises';
import { NativeStoredPropertyIndex, parseUmlModelJson } from '@inkstick/core';

const source = await readFile(new URL('./billing.model.json', import.meta.url), 'utf8');
const properties = new NativeStoredPropertyIndex(parseUmlModelJson(source));
const report = properties.inspect();
console.log(JSON.stringify(report, null, 2));
if (report.status !== 'pass-facet') process.exitCode = 1;
