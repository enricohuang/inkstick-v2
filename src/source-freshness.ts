import { graphvizProcessIdentity, type GraphvizProcessOptions } from './render/graphviz-process.js';
import type { GraphLayoutEngine } from './layout-engines.js';
import { smetanaIdentity, type SmetanaOptions } from './render/smetana-runtime.js';
import type { Diagram } from './model.js';
import { authoringMetadata, authoringScope } from './authoring-context.js';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { GraphBuilder, SequenceBuilder, TimingBuilder } from './builder.js';
import { extractDiagramMetadata, withSvgMetadata, type DiagramMetadata } from './image-metadata.js';
import { ImageMetadataError } from './image-errors.js';
import { pngSignature } from './png-chunks.js';
import { parseDiagram } from './compile.js';
import { RenderFingerprintSchema, type RenderFingerprint } from './render-fingerprint.js';
import { hasGraphvizDiagnosticView } from './render/graphviz-diagnostic-view.js';
import type { PreprocessOptions } from './preprocess/types.js';
import type { SourceDocumentIdentity } from './render/document-exports.js';
import type { RendererName } from './render/backend.js';
import { resolvePngPresentation, type PngPresentation } from './render/png-presentation.js';

const hash = (text: string) => createHash('sha256').update(text).digest('hex');
const sourceHash = (text: string) => hash(text.replace(/^\uFEFF/, '').replace(/\r\n|\r/g, '\n').replace(/^\n+|\n+$/g, ''));
const dependencies = ['roughjs', 'elkjs', 'fontkit', '@resvg/resvg-js', '@xmldom/xmldom', '@viz-js/viz'];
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
  readonly smetana?: SmetanaOptions;
  readonly graphviz?: GraphvizProcessOptions;
  readonly format?: 'svg' | 'png';
  readonly pngPresentation?: PngPresentation;
  readonly scale?: number;
  readonly page?: number;
  readonly document?: SourceDocumentIdentity;
  readonly preprocess?: PreprocessOptions;
}

function usesEngine(model: Diagram, engine: GraphLayoutEngine): boolean {
  return 'nodes' in model && model.layoutOptions?.engine === engine ||
    Object.values(model.subdiagrams ?? {}).some(child => usesEngine(child.diagram, engine));
}

export function createRenderFingerprint(input: unknown, options: FreshnessOptions = {}): RenderFingerprint {
  const source = input instanceof GraphBuilder || input instanceof SequenceBuilder || input instanceof TimingBuilder
    ? input.build()
    : input;
  const model = parseDiagram(source, options.preprocess);
  const context = authoringMetadata(model);
  const scopedSource = authoringScope(model) ?? context.source;
  const document = options.document ?? context.document;
  const identity = document && (document.sourceId !== undefined ? 'id:' + document.sourceId
    : document.outputName !== undefined ? 'name:' + document.outputName : 'document:' + document.id);
  const format = options.format ?? 'svg';
  const braille = resolvePngPresentation(options.pngPresentation) === 'braille';
  // A matching receipt records the request only. Computing it never
  // probes the installation or fails because a configured tool is gone.
  const live = hasGraphvizDiagnosticView(model);
  const identities = live ? [] : [
    ...(options.smetana && usesEngine(model,'smetana') ? [smetanaIdentity(options.smetana)] : []),
    ...(options.graphviz && usesEngine(model,'graphviz') ? [graphvizProcessIdentity(options.graphviz)] : []),
  ];
  return RenderFingerprintSchema.parse({
    version: 1,
    ...(live && { cachePolicy: 'live' as const }),
    // The receipt stores a hash; native paths and runtime details stay private.
    engine: identities.length ? hash(stable([engineIdentity(), ...identities])) : engineIdentity(),
    model: hash(stable(model)),
    // A fixed-dot receipt follows the measured backend. Keep the absent
    // value for ordinary PNGs so existing version-1 receipts still match.
    renderer: braille ? 'inkstick' : options.renderer ?? 'inkstick',
    ...(braille && { pngPresentation: 'braille' }),
    format,
    scale: format === 'svg' ? 1 : options.scale ?? 1,
    ...(options.page !== undefined && { page: options.page }),
    ...(identity !== undefined && { document: identity }),
    ...(scopedSource !== undefined && { source: sourceHash(scopedSource) }),
    ...(context.expandedSource !== undefined && { expandedSource: sourceHash(context.expandedSource) }),
  });
}

export interface FreshnessResult {
  fresh: boolean;
  reason: 'fresh' | 'metadata-missing' | 'metadata-invalid' | 'render-unverified' | 'model-changed' |
    'source-changed' | 'render-options-changed' | 'engine-changed' | 'live-view';
  sourceMatches?: boolean;
  diagnostic?: { code: string; message: string; hint: string };
}

function invalidMetadata(error: ImageMetadataError): FreshnessResult {
  return { fresh: false, reason: 'metadata-invalid',
    diagnostic: { code: error.code, message: error.message, hint: error.hint } };
}

/** Read the carried metadata as data. No layout, source evaluation or file IO. */
export function checkRenderFingerprint(image: string | Uint8Array, current: RenderFingerprint): FreshnessResult {
  RenderFingerprintSchema.parse(current);
  let metadata: DiagramMetadata | undefined;
  try {
    metadata = extractDiagramMetadata(image);
  } catch (error) {
    if (!(error instanceof ImageMetadataError)) throw error;
    return invalidMetadata(error);
  }
  if (!metadata) return { fresh: false, reason: 'metadata-missing' };
  const png = typeof image !== 'string' &&
    Buffer.from(image.buffer, image.byteOffset, Math.min(image.byteLength, pngSignature.length)).equals(pngSignature);
  const carriedFormat = png ? 'png' : 'svg';
  if (carriedFormat !== current.format) return { fresh: false, reason: 'render-options-changed' };

  const previous = metadata.renderFingerprint;
  let modelHash: string | undefined;
  try {
    if (metadata.model !== undefined) modelHash = hash(stable(metadata.model));
  } catch (error) {
    if (!(error instanceof RangeError)) throw error;
    return invalidMetadata(new ImageMetadataError('metadata-limit',
      'Carried model nesting exceeds the safe JSON comparison limit.', 'Regenerate the image from the current authored source/model.'));
  }
  const modelMatches = modelHash === current.model;
  if (!previous) return { fresh: false, reason: 'render-unverified',
    ...(modelHash !== undefined && { sourceMatches: modelMatches }) };

  // A receipt must describe the same canonical model and renderer it travels with.
  if (modelHash === undefined || modelHash !== previous.model || metadata.renderer !== previous.renderer)
    return { fresh: false, reason: 'metadata-invalid' };
  if (!modelMatches) return { fresh: false, reason: 'model-changed', sourceMatches: false };
  if ((current.source !== undefined && current.source !== previous.source) ||
      (current.expandedSource !== undefined && current.expandedSource !== previous.expandedSource))
    return { fresh: false, reason: 'source-changed', sourceMatches: false };

  const checked = (reason: FreshnessResult['reason']): FreshnessResult => ({ fresh: reason === 'fresh', reason, sourceMatches: true });
  if (current.cachePolicy === 'live') return checked('live-view');
  if (previous.engine !== current.engine) return checked('engine-changed');
  if ((previous.pngPresentation ?? 'standard') !== (current.pngPresentation ?? 'standard') ||
      previous.renderer !== current.renderer || previous.format !== current.format ||
      previous.scale !== current.scale || previous.page !== current.page ||
      (current.document !== undefined && previous.document !== current.document))
    return checked('render-options-changed');
  return checked('fresh');
}

export function checkImageFreshness(image: string | Uint8Array, input: unknown, options: FreshnessOptions = {}): FreshnessResult {
  return checkRenderFingerprint(image, createRenderFingerprint(input, options));
}

export function withRenderFingerprint(svg: string, fingerprint: RenderFingerprint): string {
  RenderFingerprintSchema.parse(fingerprint);
  const metadata = extractDiagramMetadata(svg);
  if (metadata?.producer !== 'inkstick' || metadata.model === undefined || hash(stable(metadata.model)) !== fingerprint.model ||
      metadata.renderer !== fingerprint.renderer)
    throw new ImageMetadataError('metadata-malformed', 'A render fingerprint needs the matching Inkstick model and renderer snapshot.',
      'Render the current model with metadata: true before adding its fingerprint.');
  return withSvgMetadata(svg, { ...metadata, renderFingerprint: fingerprint });
}
