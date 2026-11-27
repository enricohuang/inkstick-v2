import { readFile } from 'node:fs/promises';
import { NativePortIndex, parseUmlModelJson } from '@inkstick/core';

const input = await readFile(new URL('./dispatch-ports.model.json', import.meta.url), 'utf8');
const model = parseUmlModelJson(input);
const [resource] = model.resources;
const port = ref => ({ resource: resource.uri, ref });
const ports = new NativePortIndex(model);
ports.assertPorts();
console.log(`service provides ${ports.provided(port('service')).map(type => type.ref).join(', ')}`);
console.log(`subscriber requires ${ports.required(port('subscriber')).map(type => type.ref).join(', ')}`);
