import { readFile } from 'node:fs/promises';
import { ZipArchiveReader } from '@inkstick/core';

const bytes = await readFile(new URL('./archive-library/dispatch-zip64.zip', import.meta.url));
const archive = new ZipArchiveReader(bytes);
const utf8 = new TextDecoder();
for (const name of archive.names) {
  const source = utf8.decode(archive.read(name));
  console.log(name);
  console.log(source.trimEnd());
}
