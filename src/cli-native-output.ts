import { lstat, mkdir, mkdtemp, rename, rm, writeFile } from 'node:fs/promises';
import { basename, dirname, join, resolve } from 'node:path';

interface NativeOutputFiles {
  readonly files: readonly {
    readonly fileName: string;
    readonly content: string;
    readonly encoding: 'utf8' | 'base64';
  }[];
}

export async function publishNativeArtifactBundle(bundle: NativeOutputFiles, directory: string): Promise<string> {
  const target = resolve(directory);
  const parent = dirname(target);
  const assertUnused = async () => {
    try {
      await lstat(target);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return;
      throw error;
    }
    throw new Error(`Native output directory already exists: ${directory}. Choose a new output directory.`);
  };
  await assertUnused();
  for (const { fileName } of bundle.files) {
    if (fileName !== basename(fileName) || ['', '.', '..'].includes(fileName) || fileName.includes('\0')) {
      throw new Error('Native artifact filenames must be local basenames.');
    }
  }

  await mkdir(parent, { recursive: true });
  // Stage in the same filesystem so the complete artifact set appears together.
  const temporary = await mkdtemp(join(parent, '.inkstick-native-'));
  try {
    for (const { fileName, content, encoding } of bundle.files) {
      await writeFile(join(temporary, fileName), content, { encoding, flag: 'wx' });
    }
    await assertUnused();
    await rename(temporary, target);
    return target;
  } catch (error) {
    await rm(temporary, { recursive: true, force: true });
    throw error;
  }
}
