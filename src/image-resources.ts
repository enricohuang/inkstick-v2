import { DiagramError, type Diagnostic, type SourceLocation, withSourceContext } from './diagnostics.js';
import { transferAuthoring } from './authoring-context.js';
import { diagramImageUses, locateDisplayColumn, type ImageUse } from './display-text.js';
import { inlineImage, InlineImageError, InlineImageSchema, ImagesSchema, maxInlineImages, type Images, type InlineImage } from './images.js';
import { sourceResourceBase } from './preprocess/configurations.js';
import type { AsyncPreprocessOptions, PreprocessOptions } from './preprocess/types.js';
import { sourceLines, sourceLocation, type SourceMap, type TextCompilation } from './text-source.js';

export interface ImageRequest { source: string; from?: string; location?: SourceLocation }
export type ImageData = Uint8Array | string | InlineImage;
export type ImageResolver = (request: ImageRequest) => ImageData | undefined;
export type AsyncImageResolver = (request: ImageRequest) => ImageData | undefined | Promise<ImageData | undefined>;
export type AsyncAuthoringOptions = Omit<AsyncPreprocessOptions, 'image'> & { image?: AsyncImageResolver };

type ImageOriginOptions = Pick<PreprocessOptions, 'sourceName' | 'configurations'>;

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
  const code = error instanceof InlineImageError ? error.unsupported ? 'text-unsupported' : 'image-decode' : 'image-load';
  const diagnostic: Diagnostic = {
    severity: 'error', code, path: use.path, textLocation: use.textLocation, location,
    message: error instanceof Error ? error.message : String(error),
    hint: 'Supply a complete PNG, JPEG, GIF or static SVG within the image resource budget; use an explicit resolver for files/URLs.',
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
): TextCompilation {
  if (!compilation.ok) return compilation;
  const { input, sourceMap, preprocessed } = compilation;
  const images: Images = Object.assign(Object.create(null), input.images ?? {});
  const seen = new Set(Object.keys(images));
  const diagnostics: Diagnostic[] = [];
  let captured: Images | undefined;
  for (const use of diagramImageUses(input, { richOnly: true })) {
    const { source } = use.reference;
    if (seen.has(source)) continue;
    seen.add(source);
    const request = imageRequest(use, sourceMap, options);
    try {
      const data = options?.images && Object.hasOwn(options.images, source) ? options.images[source]
        : source.startsWith('data:') ? source : options?.image?.(request);
      if (data !== undefined) captured = captureInto(images, request, data, sourceMap);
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
  if (captured) input.images = captured;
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
  const seen = new Set(Object.keys(images));
  let captured: Images | undefined;
  for (const use of diagramImageUses(input, { richOnly: true })) {
    const { source } = use.reference;
    if (seen.has(source)) continue;
    seen.add(source);
    const request = imageRequest(use, options.sourceMap, options);
    try {
      const data = source.startsWith('data:') ? source : await resolver(request);
      if (data !== undefined) captured = captureInto(images, request, data, options.sourceMap);
    } catch (error) {
      const file = request.location?.file ?? options.sourceName ?? '<input>';
      const diagnostic = imageDiagnostic(error, use, request.location, options.sources?.[file]);
      throw new DiagramError([diagnostic]);
    }
  }
  if (!Object.keys(images).length) return input;
  const resolved = { ...input, images: captured ?? ImagesSchema.parse(images) };
  transferAuthoring(input, resolved);
  return resolved;
}
