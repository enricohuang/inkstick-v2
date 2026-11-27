import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { GraphBuilder, SequenceBuilder, TimingBuilder } from './builder.js';
import { parseDiagram } from './compile.js';
import { RenderFingerprintSchema, type RenderFingerprint } from './render-fingerprint.js';
import type { RendererName } from './render/backend.js';

const hash = (text: string) => createHash('sha256').update(text).digest('hex');
const dependencies = ['roughjs', 'elkjs', 'fontkit', '@resvg/resvg-js', '@xmldom/xmldom'];
const require = createRequire(import.meta.url);
let engine: string | undefined;

function stable(value: unknown): string {
  return JSON.stringify(value, (_key, item) =>
    item && typeof item === 'object' && !Array.isArray(item)
      ? Object.fromEntries(Object.keys(item).sort().map(key => [key, item[key]]))
      : item);
}

function packageDigest(name: string): string {
  let directory = dirname(require.resolve(name));
  for (;;) {
    try {
      const bytes = readFileSync(join(directory, 'package.json'), 'utf8');
      if (JSON.parse(bytes).name === name) return hash(bytes);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    }
    const parent = dirname(directory);
    if (parent === directory) throw new Error(`Cannot identify rendering dependency ${name}.`);
    directory = parent;
  }
}

function engineIdentity(): string {
  if (engine !== undefined) return engine;
  const build = JSON.parse(readFileSync(new URL('../dist/render-build.json', import.meta.url), 'utf8'));
  if (build.version !== 1 || !/^[a-f0-9]{64}$/.test(build.digest)) {
    throw new Error('Inkstick render build identity is malformed. Rebuild or reinstall the package.');
  }
  // Package manifests identify resolved engines without exposing where the
  // checkout or the cache lives. ICU also affects Unicode line segmentation.
  engine = hash(stable({
    build: build.digest, node: process.versions.node, icu: process.versions.icu, platform: process.platform,
    architecture: process.arch, dependencies: Object.fromEntries(dependencies.map(name => [name, packageDigest(name)])),
  }));
  return engine;
}

export interface FreshnessOptions {
  readonly renderer?: RendererName;
  readonly format?: 'svg' | 'png';
  readonly scale?: number;
}

export function createRenderFingerprint(input: unknown, options: FreshnessOptions = {}): RenderFingerprint {
  const source = input instanceof GraphBuilder || input instanceof SequenceBuilder || input instanceof TimingBuilder
    ? input.build()
    : input;
  const model = parseDiagram(source);
  const format = options.format ?? 'svg';
  return RenderFingerprintSchema.parse({
    version: 1,
    engine: engineIdentity(),
    model: hash(stable(model)),
    renderer: options.renderer ?? 'inkstick',
    format,
    scale: format === 'svg' ? 1 : options.scale ?? 1,
  });
}
