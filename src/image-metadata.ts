import { deflateRawSync, deflateSync } from 'node:zlib';
import { z } from 'zod';
import { checkMetadataSize, decodeMetadataUtf8, ImageMetadataError, maxMetadataBytes } from './image-errors.js';
import { SourcePageSchema } from './model.js';
import { pngChunk, pngSignature, readPngChunks, type PngChunk } from './png-chunks.js';
import { RenderFingerprintSchema } from './render-fingerprint.js';
import { decodePlantUmlSource, encodePlantUmlSource, inflateMetadata } from './source-codecs.js';
import { maxSceneElements } from './render/excalidraw-file.js';

export const maxImageBytes = 128_000_000;

const recordSchema = z.strictObject({
  version: z.literal(1),
  producer: z.enum(['inkstick', 'plantuml']),
  model: z.unknown().optional(),
  source: z.string().optional(),
  expandedSource: z.string().optional(),
  renderer: z.enum(['inkstick', 'excalidraw']).optional(),
  renderFingerprint: RenderFingerprintSchema.optional(),
  document: z.strictObject({
    id: z.string(), number: z.number().int().positive(), count: z.number().int().positive(),
    sourceId: z.string().optional(), outputName: z.string().optional(), sourcePage: SourcePageSchema.optional(),
  }).optional(),
});

/** The recovered model is passive JSON. Validate it before rendering. */
export type DiagramMetadata = z.infer<typeof recordSchema>;

function malformed(message: string): never {
  throw new ImageMetadataError('metadata-malformed', message, 'Use an intact SVG, PNG, or Excalidraw scene exported with source metadata.');
}

function unsupported(message: string): never {
  throw new ImageMetadataError('metadata-unsupported', message, 'Use version-1 Inkstick metadata, version-2 Excalidraw files, or PlantUML image source.');
}

function checkRecordVersion(record: unknown, subject: string): void {
  if (record && typeof record === 'object' && 'version' in record && record.version !== 1)
    unsupported(`${subject} version ${String(record.version)} is not implemented.`);
}

function parseRecord(text: string): DiagramMetadata {
  checkMetadataSize(Buffer.byteLength(text), maxMetadataBytes, 'Metadata');
  let value: unknown;
  try { value = JSON.parse(text); } catch { return malformed('Inkstick metadata is not valid JSON.'); }
  checkRecordVersion(value, 'Inkstick metadata');
  if (value && typeof value === 'object' && 'renderFingerprint' in value)
    checkRecordVersion(value.renderFingerprint, 'Render fingerprint');
  const parsed = recordSchema.safeParse(value);
  if (!parsed.success) return malformed('Inkstick metadata does not match the version-1 record.');
  const { model, source, expandedSource } = parsed.data;
  if (model === undefined && source === undefined && expandedSource === undefined)
    return malformed('Source metadata has no model or source.');
  return parsed.data;
}

function serializeRecord(metadata: DiagramMetadata): string {
  const text = JSON.stringify(metadata);
  parseRecord(text);
  return text;
}

function wrapNativeSource(source: string): string {
  if (/^\s*@startuml(?:\b|\()/m.test(source)) return source;
  return '@startuml\n' + source.replace(/\n?$/, '\n') + '@enduml\n';
}

/** PlantUML server metadata can carry original and then expanded source.
 * Scan marker lines once so a missing end marker cannot rescan the suffix.
 * https://plantuml.com/server#metadata */
function nativeRecord(text: string): DiagramMetadata {
  const blocks: string[] = [];
  let start: number | undefined;
  for (const marker of text.matchAll(/^[^\S\r\n]*(?:(@startuml)[^\r\n]*[\r\n]+|(@enduml)[^\r\n]*(?:\r\n|\n|\r|$))/gm)) {
    if (start === undefined) {
      if (marker[1]) start = marker.index! + marker[0].indexOf('@startuml');
    } else if (marker[2]) {
      blocks.push(text.slice(start, marker.index! + marker[0].length));
      if (blocks.length > 2) malformed('Native PNG contains more than two source envelopes.');
      start = undefined;
    }
  }
  const [first, expandedSource] = blocks;
  return { version: 1, producer: 'plantuml', source: first ?? wrapNativeSource(text),
    ...(expandedSource === undefined ? {} : { expandedSource }) };
}

const svgStart = /^\s*(?:<\?xml[^?]*\?>\s*)?<svg\b/;
const svgEnd = /<\/svg\s*>\s*$/;
const svgEmpty = /<svg\b[^>]*\/\s*>\s*$/;
const metadataElement = /<metadata\b([^>]*)>([\s\S]*?)<\/metadata\s*>/g;
const sourcePi = /<\?plantuml-src\s+([^?]*?)\s*\?>/g;
const sourceComment = /<!--\s*SRC=\[([^\]]*)\]\s*-->/g;
const sourceId = /(?:^|\s)id\s*=\s*(["'])inkstick-source\1/;
const deflateEncoding = /(?:^|\s)data-encoding\s*=\s*(["'])deflate-base64\1/;

function single<T>(values: readonly T[], subject: string): T | undefined {
  if (values.length > 1) return malformed(`Image contains ambiguous duplicate ${subject}.`);
  return values[0];
}

function strictBase64(text: string): Buffer {
  checkMetadataSize(text.length, maxMetadataBytes * 2, 'Encoded metadata');
  if (text.length % 4 !== 0 || !/^[A-Za-z0-9+/]*={0,2}$/.test(text))
    return malformed('Source metadata contains invalid Base64.');
  const buffer = Buffer.from(text, 'base64');
  if (buffer.toString('base64') !== text)
    return malformed('Source metadata contains noncanonical Base64.');
  return buffer;
}

function extractSvg(svg: string): DiagramMetadata | undefined {
  if (!svgStart.test(svg) || !(svgEnd.test(svg) || svgEmpty.test(svg))) return malformed('Input is not a complete SVG document.');
  const own = Array.from(svg.matchAll(metadataElement)).filter(match => sourceId.test(match[1]!));
  const record = single(own, 'Inkstick metadata records');
  if (record) {
    if (!deflateEncoding.test(record[1]!)) return unsupported('SVG source metadata encoding is not implemented.');
    return parseRecord(decodeMetadataUtf8(inflateMetadata(strictBase64(record[2]!.trim()), false)));
  }
  if (/<metadata\b[^>]*\sid\s*=\s*(["'])inkstick-source\1/.test(svg)) return malformed('SVG Inkstick metadata is truncated.');
  const found = [...svg.matchAll(sourcePi), ...svg.matchAll(sourceComment)];
  if (!found.length && (svg.includes('<?plantuml-src') || /<!--\s*SRC=\[/.test(svg)))
    return malformed('SVG PlantUML source marker is truncated.');
  const token = single(found, 'PlantUML source markers')?.[1];
  return token === undefined ? undefined : nativeRecord(decodePlantUmlSource(token.trim()));
}

function pngKeyword(chunk: PngChunk): string | undefined {
  if (chunk.type !== 'iTXt' && chunk.type !== 'tEXt' && chunk.type !== 'zTXt') return undefined;
  const separator = chunk.data.indexOf(0);
  return separator >= 1 && separator <= 79 ? chunk.data.toString('latin1', 0, separator) : undefined;
}

/** PNG Third Edition §§11.3.3.2–11.3.3.4. Only iTXt carries UTF-8.
 * https://www.w3.org/TR/png-3/#11iTXt */
function pngText({ data, type }: PngChunk): string {
  let offset = data.indexOf(0) + 1;
  if (type === 'tEXt') {
    checkMetadataSize(data.length - offset, maxMetadataBytes, 'Metadata');
    return data.toString('latin1', offset);
  }
  if (type === 'zTXt') {
    if (offset >= data.length) return malformed('Compressed PNG text is truncated.');
    if (data[offset] !== 0) return unsupported('PNG zTXt compression method is not implemented.');
    return inflateMetadata(data.subarray(offset + 1), true).toString('latin1');
  }
  if (data.length - offset < 2) return malformed('International PNG text is truncated.');
  const flag = data[offset++]!, method = data[offset++]!;
  if (flag !== 0 && flag !== 1) return malformed('PNG iTXt compression flag must be 0 or 1.');
  if (flag === 1 && method !== 0) return unsupported('PNG iTXt compression method is not implemented.');
  for (let field = 0; field < 2; field++) {
    const delimiter = data.indexOf(0, offset);
    if (delimiter < 0) return malformed('PNG iTXt language or translated keyword is truncated.');
    offset = delimiter + 1;
  }
  const payload = flag === 1 ? inflateMetadata(data.subarray(offset), true) : data.subarray(offset);
  checkMetadataSize(payload.length, maxMetadataBytes, 'Metadata');
  if (payload.includes(0)) return malformed('PNG international text contains a null byte.');
  return decodeMetadataUtf8(payload);
}

function extractPng(bytes: Buffer): DiagramMetadata | undefined {
  const records = new Map<string, string>();
  for (const chunk of readPngChunks(bytes)) {
    const key = pngKeyword(chunk);
    if (key !== 'inkstick' && key !== 'plantuml') continue;
    if (records.has(key)) return malformed('PNG contains duplicate source metadata chunks.');
    records.set(key, pngText(chunk));
  }
  const own = records.get('inkstick'), native = records.get('plantuml');
  return own !== undefined ? parseRecord(own) : native === undefined ? undefined : nativeRecord(native);
}

/** Excalidraw JSON Schema v2 exposes elements and their customData.
 * Only a live Inkstick document carrier can supply the passive record.
 * The editor may move the carrier or change ordinary scene elements.
 * https://plus.excalidraw.com/docs/sdk/codebase/json-schema */
function extractScene(text: string): DiagramMetadata | undefined {
  let scene: unknown;
  try { scene = JSON.parse(text); } catch { return malformed('Excalidraw scene is not valid JSON.'); }
  if (!scene || typeof scene !== 'object' || !('type' in scene) || scene.type !== 'excalidraw')
    return malformed('JSON input is not an Excalidraw scene.');
  if (!('version' in scene) || scene.version !== 2) return unsupported('Excalidraw file version must be 2.');
  if (!('elements' in scene) || !Array.isArray(scene.elements)) return malformed('Excalidraw scene has no element array.');
  if (scene.elements.length > maxSceneElements)
    throw new ImageMetadataError('metadata-limit', 'Excalidraw scene exceeds 100000 elements.', 'Export a smaller scene or individual pages.');
  const records: DiagramMetadata[] = [];
  for (const element of scene.elements) {
    const carrier: unknown = element?.customData?.inkstick;
    if (element?.isDeleted === true || !carrier || typeof carrier !== 'object' || !('kind' in carrier) || carrier.kind !== 'document')
      continue;
    if (!('version' in carrier) || carrier.version !== 1) return unsupported('Inkstick scene sidecar version must be 1.');
    if ('metadata' in carrier && carrier.metadata !== undefined) {
      let record: string;
      try { record = JSON.stringify(carrier.metadata); }
      catch {
        throw new ImageMetadataError('metadata-limit', 'Scene metadata exceeds the supported JSON nesting.', 'Use a smaller metadata record.');
      }
      records.push(parseRecord(record));
      if (records.length > 1) return malformed('Image contains ambiguous duplicate Inkstick scene metadata records.');
    }
  }
  return records[0];
}

function extractText(text: string): DiagramMetadata | undefined {
  return /^\s*\{/.test(text) ? extractScene(text.trimStart()) : extractSvg(text);
}

/** Inspect supplied image data without evaluating the XML or recovered source. */
export function extractDiagramMetadata(image: string | Uint8Array): DiagramMetadata | undefined {
  checkMetadataSize(typeof image === 'string' ? Buffer.byteLength(image) : image.byteLength, maxImageBytes, 'Image');
  if (typeof image === 'string') return extractText(image);
  const bytes = Buffer.from(image.buffer, image.byteOffset, image.byteLength);
  return bytes.subarray(0, pngSignature.length).equals(pngSignature)
    ? extractPng(bytes)
    : extractText(decodeMetadataUtf8(bytes));
}

export function extractSource(image: string | Uint8Array, { expanded = false } = {}): string {
  return metadataSource(extractDiagramMetadata(image), expanded);
}

export function metadataSource(record: DiagramMetadata | undefined, expanded: boolean): string {
  const source = expanded ? record?.expandedSource ?? record?.source : record?.source ?? record?.expandedSource;
  if (source === undefined) throw new ImageMetadataError('metadata-missing', 'Image has no recoverable text source.',
    'Export text with metadata enabled, or recover the canonical model from an Inkstick metadata record.');
  return source;
}

/** SVG 2 §5.8 uses the metadata element for nondisplayed records.
 * https://www.w3.org/TR/SVG2/struct.html#MetadataElement */
export function withSvgMetadata(svg: string, metadata: DiagramMetadata): string {
  const json = serializeRecord(metadata);
  if (!svgStart.test(svg) || !svgEnd.test(svg)) return malformed('Metadata requires a complete SVG document.');
  const clean = svg.replace(metadataElement, (element, attributes: string) => sourceId.test(attributes) ? '' : element)
    .replace(sourcePi, '').replace(sourceComment, '');
  const payload = deflateRawSync(Buffer.from(json)).toString('base64');
  const source = metadata.expandedSource ?? metadata.source;
  const compatible = source === undefined ? '' : `<?plantuml-src ${encodePlantUmlSource(wrapNativeSource(source))}?>`;
  return clean.replace(svgEnd, `<metadata id="inkstick-source" data-encoding="deflate-base64">${payload}</metadata>${compatible}</svg>`);
}

function internationalText(key: string, text: string): Buffer {
  // Compression flag 1, method 0, and empty language and translated keyword.
  return pngChunk('iTXt', Buffer.concat([Buffer.from(key + '\0\x01\0\0\0', 'latin1'), deflateSync(Buffer.from(text))]));
}

export function withPngMetadata(png: Buffer, metadata: DiagramMetadata): Buffer {
  const own = internationalText('inkstick', serializeRecord(metadata));
  const source = metadata.expandedSource ?? metadata.source;
  // iTXt forbids NUL. JSON escapes that byte in the authoritative record.
  const native = source === undefined || source.includes('\0') ? undefined : internationalText('plantuml', wrapNativeSource(source));
  const parts: Buffer[] = [pngSignature];
  let inserted = false;
  for (const chunk of readPngChunks(png)) {
    if (!inserted && chunk.type === 'IDAT') {
      parts.push(own);
      if (native) parts.push(native);
      inserted = true;
    }
    const key = pngKeyword(chunk);
    if (key !== 'inkstick' && key !== 'plantuml') parts.push(chunk.bytes);
  }
  return Buffer.concat(parts);
}
