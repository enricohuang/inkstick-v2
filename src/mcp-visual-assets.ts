import type { LatexAsset } from './render/latex.js';

export function visualArtifactBytes(output: { data: Buffer | string; assets?: readonly LatexAsset[] }): number {
  return Buffer.byteLength(output.data) + (output.assets ?? []).reduce((total, asset) => total + asset.data.length, 0);
}

export function visualAssetResources(uri: string, assets: readonly LatexAsset[] = []) {
  const directory = uri.slice(0, uri.lastIndexOf('/') + 1);
  return assets.map(asset => ({
    type: 'resource' as const,
    resource: { uri: directory + asset.path, mimeType: asset.mimeType, blob: asset.data.toString('base64') },
  }));
}
