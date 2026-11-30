import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createFileSourceCatalog, parseText } from '@inkstick/core';

const root = await mkdtemp(join(tmpdir(), 'inkstick-catalog-'));
try {
  const library = join(root, 'catalogs', 'Dispatch');
  await mkdir(library, { recursive: true });
  await writeFile(join(library, 'record.iuml'), 'class "Pickup receipt" as Receipt');
  const catalog = createFileSourceCatalog({ baseDirectory: root, standardLibraryPaths: ['catalogs'] });
  const model = parseText('!include <dispatch/record>\nclass Parcel\nParcel --> Receipt', { include: catalog.include });
  process.stdout.write(JSON.stringify(model, null, 2) + '\n');
} finally {
  await rm(root, { recursive: true, force: true });
}
