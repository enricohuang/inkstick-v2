import { access, readdir, unlink } from 'node:fs/promises';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const emitted = /(?:\.js|\.d\.ts)(?:\.map)?$/;

export async function pruneBuild(root = process.cwd()) {
  const destination = resolve(root, 'dist');
  let entries;
  try {
    entries = await readdir(destination, { withFileTypes: true, recursive: true });
  } catch (error) {
    if (error.code === 'ENOENT') return;
    throw error;
  }

  for (const entry of entries) {
    if (!entry.isFile() || !emitted.test(entry.name)) continue;
    const path = join(entry.parentPath, entry.name);
    const source = resolve(root, 'src', relative(destination, path).replace(emitted, '.ts'));
    try {
      await access(source);
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
      // TypeScript leaves these files behind after a source rename or deletion.
      // Remove only compiler-shaped files with an absent source counterpart.
      await unlink(path);
    }
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await pruneBuild();
}
