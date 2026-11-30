import { DiagramError, type Diagnostic, type SourceLocation, withSourceContext } from './diagnostics.js';
import { transferAuthoring } from './authoring-context.js';
import { ArchiveError } from './archive.js';
import { diagramImageUses, locateDisplayColumn, type ImageUse } from './display-text.js';
import { archiveImageKey, rewriteCapturedImageUses, type CapturedImageUse } from './image-reference-rewrite.js';
import { inlineImage, InlineImageError, InlineImageSchema, ImagesSchema, maxInlineImages, type Images, type InlineImage } from './images.js';
import { sourceResourceBase } from './preprocess/configurations.js';
import type { LibrarySession } from './preprocess/library-session.js';
import type { AsyncPreprocessOptions, PreprocessOptions } from './preprocess/types.js';
import { sourceLines, sourceLocation, type SourceMap, type TextCompilation } from './text-source.js';
import type { SubdiagramsInput } from './model.js';
import { subdiagramDiagnosticAt, subdiagramTreeDiagnostic } from './subdiagrams.js';

export interface ImageRequest { source: string; from?: string; location?: SourceLocation }
export type ImageData = Uint8Array | string | InlineImage;
export type ImageResolver = (request: ImageRequest) => ImageData | undefined;
export type AsyncImageResolver = (request: ImageRequest) => ImageData | undefined | Promise<ImageData | undefined>;
export type AsyncAuthoringOptions = Omit<AsyncPreprocessOptions, 'image'> & { image?: AsyncImageResolver };

type ImageOriginOptions = Pick<PreprocessOptions, 'sourceName' | 'configurations'>;
type ImageAnswer = { data: ImageData; id?: string };
interface ImageModel { textFormat?: string; images?: Images; subdiagrams?: SubdiagramsInput }
type CaptureOptions = Pick<PreprocessOptions, 'image' | 'images' | 'sourceName' | 'configurations'>;
type AsyncOrigins = ImageOriginOptions & { sourceMap?: SourceMap; sources?: Readonly<Record<string, string>> };

// Authoring sessions retain loader capabilities in memory. Canonical
// snapshots carry only image bytes and the portable resource keys.
const imageLibraries = new WeakMap<object, LibrarySession>();

/** Asset names are local to a diagram. Translate only the model paths,
 * leaving physical include-file coordinates available to the resolver. */
function childImageLocations(id: string, parent?: SourceMap) {
  const prefix = `subdiagrams.${id}.diagram`;
  const sourceMap: SourceMap = {};
  for (const [path, at] of Object.entries(parent ?? {})) {
    if (path === prefix) sourceMap.$ = at;
    else if (path.startsWith(prefix + '.')) sourceMap[path.slice(prefix.length + 1)] = at;
  }
  return { sourceMap, store() {
    if (parent) for (const [path, at] of Object.entries(sourceMap))
      parent[path === '$' ? prefix : `${prefix}.${path}`] = at;
  } };
}

function imageRequest(use: ImageUse, map?: SourceMap, options?: ImageOriginOptions): ImageRequest {
  const { line, column } = use.textLocation;
  const row = map?.[`${use.path}.$display.${line - 1}`];
  const location = row ? locateDisplayColumn(row, column) : map && sourceLocation(map, use.path);
  return { source: use.reference.source, from: sourceResourceBase(location?.file, options), location };
}

function captureImage(data: ImageData): InlineImage {
  return typeof data === 'string' || data instanceof Uint8Array
    ? inlineImage(data) : InlineImageSchema.parse(data);
}

function captureInto(
  images: Images, request: ImageRequest, data: ImageData, sourceMap?: SourceMap,
): Images {
  if (Object.keys(images).length >= maxInlineImages)
    throw new InlineImageError('A diagram is limited to 256 inline images.', true);
  const { source, location } = request;
  images[source] = captureImage(data);
  const checked = ImagesSchema.safeParse(images);
  if (!checked.success) {
    delete images[source];
    throw new InlineImageError(checked.error.issues.map(issue => issue.message).join('; '), true);
  }
  if (sourceMap) sourceMap[`images.${source}`] = location ?? { line: 1, column: 1 };
  return checked.data;
}

function imageDiagnostic(error: unknown, use: ImageUse, location: SourceLocation | undefined, text?: string): Diagnostic {
  const code = error instanceof InlineImageError ? error.unsupported ? 'text-unsupported' : 'image-decode'
    : error instanceof ArchiveError && error.unsupported ? 'text-unsupported' : 'image-load';
  const diagnostic: Diagnostic = {
    severity: 'error', code, path: use.path, textLocation: use.textLocation, location,
    message: error instanceof Error ? error.message : String(error),
    hint: error instanceof ArchiveError ? error.hint
      : 'Supply a complete PNG, JPEG, GIF or static SVG within the image resource budget; use an explicit resolver for files/URLs.',
  };
  return text === undefined ? diagnostic : withSourceContext(diagnostic, sourceLines(text));
}

/** Resolve after display origins have been mapped to the author's source.
 * The canonical model owns only resources used in Creole captions, and
 * its drawing and exports can replay without calling the resolver.
 * RFC 2397 §2 defines the self-contained data URL handled by inlineImage.
 * https://www.rfc-editor.org/rfc/rfc2397#section-2 */
export function captureSourceImages(
  compilation: TextCompilation, sourceText: string,
  options?: CaptureOptions,
  libraries?: LibrarySession,
  deferArchiveImages = false,
): TextCompilation {
  if (!compilation.ok) return compilation;
  const { sourceMap, preprocessed } = compilation;
  const outcome = captureImageTree(compilation.input, sourceMap, {
    sourceText, options, libraries, deferArchiveImages, sources: preprocessed?.sources,
  });
  if (outcome.diagnostics.length) return {
    ok: false, sourceMap, diagnostics: [...compilation.diagnostics, ...outcome.diagnostics],
    ...(preprocessed?.logs.length && { logs: preprocessed.logs }),
  };
  return { ...compilation, input: outcome.input };
}

interface ImageCapture {
  sourceText: string; options?: CaptureOptions; libraries?: LibrarySession;
  deferArchiveImages: boolean; sources?: Readonly<Record<string, string>>;
}

function captureImageTree<T extends ImageModel>(input: T, sourceMap: SourceMap, context: ImageCapture): {
  input: T; diagnostics: Diagnostic[];
} {
  const { sourceText, options, libraries, deferArchiveImages, sources } = context;
  const children: SubdiagramsInput = Object.create(null);
  for (const [id, entry] of Object.entries(input.subdiagrams ?? {})) {
    const scope = childImageLocations(id, sourceMap);
    const child = captureImageTree(entry.diagram, scope.sourceMap, context);
    if (child.diagnostics.length)
      return { input, diagnostics: child.diagnostics.map(issue => subdiagramDiagnosticAt(id, issue)) };
    children[id] = { ...entry, diagram: child.input };
    scope.store();
  }
  const images: Images = Object.assign(Object.create(null), input.images ?? {});
  const provided = new Set(Object.keys(images));
  const seen = new Set<string>();
  const available = libraries?.hasLibraries ? libraries : undefined;
  const library = deferArchiveImages ? undefined : available;
  const choices = new Map<string, ImageAnswer | undefined>();
  const external = new Map<string, ImageData | undefined>();
  const rewrites: CapturedImageUse[] = [];
  const diagnostics: Diagnostic[] = [];
  let captured: Images | undefined;
  for (const use of diagramImageUses(input, { richOnly: true })) {
    const { source } = use.reference;
    if (provided.has(source) || !library && seen.has(source)) continue;
    if (!library) seen.add(source);
    const request = imageRequest(use, sourceMap, options);
    try {
      let key = source;
      let data: ImageData | undefined = options?.images && Object.hasOwn(options.images, source) ? options.images[source]
        : source.startsWith('data:') ? source : undefined;
      if (data === undefined && library) {
        // One written source can name different members depending on
        // which physical library file supplied an expanded caption.
        const lookup = JSON.stringify([source, request.from]);
        if (!choices.has(lookup)) {
          let answer: ImageAnswer | undefined = library.ownedImage(request);
          if (!answer) {
            if (!external.has(source)) external.set(source, options?.image?.(request));
            const supplied = external.get(source);
            answer = supplied === undefined ? library.importedImage(request) : { data: supplied };
          }
          choices.set(lookup, answer);
        }
        const answer = choices.get(lookup);
        data = answer?.data;
        if (answer?.id !== undefined) {
          key = archiveImageKey(answer.id);
          rewrites.push({ ...use, key });
        }
      } else if (data === undefined) data = options?.image?.(request);
      if (data !== undefined && !Object.hasOwn(images, key))
        captured = captureInto(images, { ...request, source: key }, data, sourceMap);
    } catch (error) {
      const root = options?.sourceName ?? '<input>';
      const file = request.location?.file ?? root;
      const text = sources?.[file] ?? (file === root ? sourceText : undefined);
      diagnostics.push(imageDiagnostic(error, use, request.location, text));
    }
  }
  if (diagnostics.length) return { input, diagnostics };
  const rewritten = rewriteCapturedImageUses(input, rewrites, sourceMap);
  if (captured) rewritten.images = captured;
  if (input.subdiagrams) rewritten.subdiagrams = children;
  if (available) imageLibraries.set(rewritten, available);
  transferAuthoring(input, rewritten);
  return { input: rewritten, diagnostics };
}

/** Capture resources for a prepared model without replaying its source.
 * Keeping the authoring context on the copied model lets an SVG still
 * carry editable source after the author has resolved its images. */
export async function resolveDiagramImages<T extends ImageModel>(input: T, resolver: AsyncImageResolver, options: AsyncOrigins = {}): Promise<T> {
  const issue = subdiagramTreeDiagnostic(input);
  if (issue) throw new DiagramError([issue]);
  return resolveImageTree(input, resolver, options);
}

async function resolveImageTree<T extends ImageModel>(
  input: T, resolver: AsyncImageResolver,
  options: AsyncOrigins,
): Promise<T> {
  const children: SubdiagramsInput = Object.create(null);
  for (const [id, entry] of Object.entries(input.subdiagrams ?? {})) {
    const scope = childImageLocations(id, options.sourceMap);
    try {
      children[id] = { ...entry, diagram: await resolveImageTree(entry.diagram, resolver, { ...options, sourceMap: scope.sourceMap }) };
      scope.store();
    } catch (error) {
      if (!(error instanceof DiagramError)) throw error;
      throw new DiagramError(error.diagnostics.map(issue => subdiagramDiagnosticAt(id, issue)));
    }
  }
  const images: Images = Object.assign(Object.create(null), input.images ?? {});
  const provided = new Set(Object.keys(images));
  const seen = new Set<string>();
  const library = imageLibraries.get(input);
  const choices = new Map<string, ImageAnswer | undefined>();
  const external = new Map<string, ImageData | undefined>();
  const rewrites: CapturedImageUse[] = [];
  let captured: Images | undefined;
  for (const use of diagramImageUses(input, { richOnly: true })) {
    const { source } = use.reference;
    if (provided.has(source) || !library && seen.has(source)) continue;
    if (!library) seen.add(source);
    const request = imageRequest(use, options.sourceMap, options);
    try {
      let key = source;
      let data: ImageData | undefined = source.startsWith('data:') ? source : undefined;
      if (data === undefined && library) {
        const lookup = JSON.stringify([source, request.from]);
        if (!choices.has(lookup)) {
          let answer: ImageAnswer | undefined = library.ownedImage(request);
          if (!answer) {
            if (!external.has(source)) external.set(source, await resolver(request));
            const supplied = external.get(source);
            answer = supplied === undefined ? library.importedImage(request) : { data: supplied };
          }
          choices.set(lookup, answer);
        }
        const answer = choices.get(lookup);
        data = answer?.data;
        if (answer?.id !== undefined) {
          key = archiveImageKey(answer.id);
          rewrites.push({ ...use, key });
        }
      } else if (data === undefined) data = await resolver(request);
      if (data !== undefined && !Object.hasOwn(images, key))
        captured = captureInto(images, { ...request, source: key }, data, options.sourceMap);
    } catch (error) {
      const file = request.location?.file ?? options.sourceName ?? '<input>';
      const diagnostic = imageDiagnostic(error, use, request.location, options.sources?.[file]);
      throw new DiagramError([diagnostic]);
    }
  }
  const hasImages = Object.keys(images).length > 0;
  if (!hasImages && !input.subdiagrams) return input;
  const resolved = rewriteCapturedImageUses({ ...input,
    ...(hasImages && { images: captured ?? ImagesSchema.parse(images) }),
  }, rewrites, options.sourceMap ?? {});
  if (input.subdiagrams) resolved.subdiagrams = children;
  if (library) imageLibraries.set(resolved, library);
  transferAuthoring(input, resolved);
  return resolved;
}
