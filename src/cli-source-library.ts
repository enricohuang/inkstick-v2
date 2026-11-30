import { lstat, mkdir } from 'node:fs/promises';
import { isAbsolute, join, relative, resolve, sep } from 'node:path';
import type { SourceCatalog } from './preprocess/catalog.js';

async function destinationInfo(path: string) {
  try {
    return await lstat(path);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
  }
}

/** PlantUML Standard Library, “List of Standard Library” describes
 * -extractstdlib. Inkstick exports the immutable installed snapshots,
 * keeping namespace/member paths and source text, including notices.
 * https://plantuml.com/stdlib */
export async function extractLibrarySources(
  catalog: SourceCatalog, destination: string, write: (source: string, file: string) => Promise<void>,
): Promise<{ files: number; directory: string }> {
  const directory = resolve(destination);
  await mkdir(directory, { recursive: true });
  let files = 0;
  for (const name of Object.keys(catalog.standardLibraries).sort()) {
    const modules = catalog.standardLibraryModules?.[name];
    if (!modules) throw new Error(`Library ${name} does not provide exportable source snapshots.`);
    for (const [member, { source }] of Object.entries(modules).sort(([a], [b]) => a.localeCompare(b, 'en'))) {
      const target = resolve(directory, name, member);
      const local = relative(directory, target);
      if (!local || local === '..' || local.startsWith('..' + sep) || isAbsolute(local) || isAbsolute(member))
        throw new Error('Library source paths must stay inside the extraction directory.');
      let path = directory;
      const parts = local.split(sep);
      for (const [index, part] of parts.entries()) {
        path = join(path, part);
        const info = await destinationInfo(path);
        if (info?.isSymbolicLink()) throw new Error('Library extraction does not follow destination symlinks.');
        if (index + 1 < parts.length) {
          if (info && !info.isDirectory()) throw new Error('Library extraction needs directory parents.');
          if (!info) await mkdir(path, { recursive: true });
        }
      }
      await write(source, target);
      files++;
    }
  }
  return { files, directory };
}
