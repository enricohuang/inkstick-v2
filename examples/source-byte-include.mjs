import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createFileIncludeResolver, createSourceDecoder, parseText } from '@inkstick/core';

const directory = await mkdtemp(join(tmpdir(), 'inkstick-source-charset-'));
try {
  await writeFile(join(directory, 'caption.ink'), Buffer.from('title Colis reçu', 'latin1'));
  const model = parseText('!include caption.ink\nclass Dispatch', {
    sourceName: join(directory, 'dispatch.ink'),
    include: createFileIncludeResolver({ decode: createSourceDecoder('ISO-8859-1') }),
  });
  process.stdout.write(model.title + '\n');
} finally {
  await rm(directory, { recursive: true, force: true });
}
