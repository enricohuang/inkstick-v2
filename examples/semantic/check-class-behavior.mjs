import { readFile } from 'node:fs/promises';
import { NativeOclIndex, parseUmlModelJson } from '@inkstick/core';

const input = JSON.parse(await readFile(new URL('./parcel-method.model.json', import.meta.url), 'utf8'));
const sorter = input.resources[0].elements.find(element => element.id === 'Sorter');
sorter.properties.isActive = [true];
sorter.properties.classifierBehavior = [{ ref: 'Routing' }];
const report = new NativeOclIndex(parseUmlModelJson(input)).inspectClassBehaviors();
console.log(report.status, report.diagnostics.map(issue => issue.code));
