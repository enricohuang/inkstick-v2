import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { generateUmlDiagramXmiSchemas } from '@inkstick/core';

const schemas = generateUmlDiagramXmiSchemas();
const destination = process.argv[2];
if (destination) {
  await mkdir(destination);
  for (const file of schemas.files) {
    await writeFile(join(destination, file.fileName), file.content, { flag: 'wx' });
  }
}
for (const file of schemas.files) {
  console.log(`${file.fileName} ${file.bytes} bytes ${file.sha256}`);
}
