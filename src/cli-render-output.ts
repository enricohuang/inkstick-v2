import { dirname, resolve } from 'node:path';
import type { LatexAsset } from './render/latex.js';

export async function writeRenderArtifact(
  artifact: { data: string | Uint8Array; assets?: readonly LatexAsset[] },
  path: string | undefined,
  write: (data: string | Uint8Array, path?: string) => Promise<void>,
): Promise<void> {
  if (artifact.assets?.length) {
    if (path === undefined) throw new Error('LaTeX with media assets needs -o PATH or --output-dir PATH.');
    // The encoder supplies only validated relative, content-addressed paths.
    // Place assets first so the TeX file appears only with its inputs present.
    for (const asset of artifact.assets) await write(asset.data, resolve(dirname(path), asset.path));
  }
  await write(artifact.data, path);
}
