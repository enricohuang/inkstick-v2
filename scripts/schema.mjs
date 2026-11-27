import { mkdir, writeFile } from 'node:fs/promises';
import { z } from 'zod';
import { DiagramSchema } from '../dist/index.js';

const directory = new URL('../schema/', import.meta.url);
const schema = z.toJSONSchema(DiagramSchema, { target: 'draft-2020-12', io: 'input' });
schema.$id = 'https://inkstick.local/schema/diagram-v1.json';
schema.title = 'Inkstick diagram v1';
await mkdir(directory, { recursive: true });
await writeFile(new URL('diagram-v1.json', directory), JSON.stringify(schema, null, 2) + '\n');
