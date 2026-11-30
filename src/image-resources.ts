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

export interface ImageRequest { source: string; from?: string; location?: SourceLocation }
export type ImageData = Uint8Array | string | InlineImage;
export type ImageResolver = (request: ImageRequest) => ImageData | undefined;
export type AsyncImageResolver = (request: ImageRequest) => ImageData | undefined | Promise<ImageData | undefined>;
export type AsyncAuthoringOptions = Omit<AsyncPreprocessOptions, 'image'> & { image?: AsyncImageResolver };

type ImageOriginOptions = Pick<PreprocessOptions, 'sourceName' | 'configurations'>;
type ImageAnswer = { data: ImageData; id?: string };

// Authoring sessions retain loader capabilities in memory. Canonical
// snapshots carry only image bytes and the portable resource keys.
const imageLibraries = new WeakMap<object, LibrarySession>();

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
  options?: Pick<PreprocessOptions, 'image' | 'images' | 'sourceName' | 'configurations'>,
  libraries?: LibrarySession,
  deferArchiveImages = false,
): TextCompilation {
  if (!compilation.ok) return compilation;
  const { input, sourceMap, preprocessed } = compilation;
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
      const text = preprocessed?.sources[file] ?? (file === root ? sourceText : undefined);
      diagnostics.push(imageDiagnostic(error, use, request.location, text));
    }
  }
  if (diagnostics.length) return {
    ok: false, sourceMap, diagnostics: [...compilation.diagnostics, ...diagnostics],
    ...(preprocessed?.logs.length && { logs: preprocessed.logs }),
  };
  const rewritten = rewriteCapturedImageUses(input, rewrites, sourceMap);
  if (captured) rewritten.images = captured;
  if (available) imageLibraries.set(rewritten, available);
  transferAuthoring(input, rewritten);
  compilation.input = rewritten;
  return compilation;
}

/** Capture resources for a prepared model without replaying its source.
 * Keeping the authoring context on the copied model lets an SVG still
 * carry editable source after the author has resolved its images. */
export async function resolveDiagramImages<T extends { textFormat?: string; images?: Images }>(
  input: T, resolver: AsyncImageResolver,
  options: ImageOriginOptions & { sourceMap?: SourceMap; sources?: Readonly<Record<string, string>> } = {},
): Promise<T> {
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
  if (!Object.keys(images).length) return input;
  const resolved = rewriteCapturedImageUses({ ...input, images: captured ?? ImagesSchema.parse(images) },
    rewrites, options.sourceMap ?? {});
  if (library) imageLibraries.set(resolved, library);
  transferAuthoring(input, resolved);
  return resolved;
}
