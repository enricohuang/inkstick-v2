import { mkdir, writeFile } from 'node:fs/promises';
import { z } from 'zod';
import { DiagramSchema, nativeProfileEditRequestSchema } from '../dist/index.js';

const directory = new URL('../schema/', import.meta.url);
const schema = z.toJSONSchema(DiagramSchema, { target: 'draft-2020-12', io: 'input' });
schema.$id = 'https://inkstick.local/schema/diagram-v1.json';
schema.title = 'Inkstick diagram v1';
await mkdir(directory, { recursive: true });
await writeFile(new URL('diagram-v1.json', directory), JSON.stringify(schema, null, 2) + '\n');

const profileEdit = z.toJSONSchema(nativeProfileEditRequestSchema, { target: 'draft-2020-12', io: 'input' });
profileEdit.$id = 'https://inkstick.local/schema/profile-edit-v1.json';
profileEdit.title = 'Inkstick native profile edit v1';
await writeFile(new URL('profile-edit-v1.json', directory), JSON.stringify(profileEdit, null, 2) + '\n');
