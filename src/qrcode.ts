import type { SvgSprite } from './svg-sprites.js';
import { qrcodegen } from './vendor/qrcodegen.js';

export const maxQrCodeCharacters = 7089;
export const maxQrCodeDimension = 8192;

export interface QrCodeReference {
  source: string;
  scale: number;
}

export interface QrCodeVector extends SvgSprite {
  readonly version: number;
  readonly modules: readonly string[];
  readonly quietZone: 4;
}

export class QrCodeError extends Error {
  constructor(message: string, readonly hint: string, readonly unsupported = false) {
    super(message);
  }
}

/** The inline form is observed in PlantUML 1.2026.8. The space
 * separator and leading horizontal space are consumed before encoding;
 * all-space payloads keep one byte. Trailing space remains payload.
 * https://github.com/plantuml/plantuml/releases/tag/v1.2026.8 */
export function qrCodeReference(body: string): QrCodeReference | undefined {
  if (!/^qrcode[:\s]/.test(body)) return;
  let start = 'qrcode:'.length;
  while (start < body.length - 1 && (body[start] === ' ' || body[start] === '\t')) start++;
  let source = body.slice(start);
  let scale = 3;
  const brace = source.indexOf('{');
  if (brace !== -1) {
    const option = /^\{scale=([\d.]+)\}$/.exec(source.slice(brace));
    if (!option) return;
    const decimal = option[1]!;
    if (!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(decimal))
      throw new QrCodeError('Malformed QR module scale.', 'Use a positive decimal number with at most one decimal point.');
    scale = Number(decimal);
    source = source.slice(0, brace);
  }
  if (!source) return;
  if (!Number.isFinite(scale) || scale <= 0)
    throw new QrCodeError('QR module scale must be finite and greater than zero.',
      'Use <qrcode:PAYLOAD{scale=3}> with a positive module scale.');
  return { source, scale };
}

const quietZone = 4;
const cache = new Map<string, Readonly<QrCodeVector>>();

function darkModulePaths(modules: readonly string[]): string {
  const paths: string[] = [];
  for (const [y, row] of modules.entries()) {
    const runs = row.matchAll(/1+/g);
    for (const run of runs) {
      const left = run.index + quietZone, top = y + quietZone, width = run[0].length;
      paths.push(`M${left} ${top}h${width}v1h-${width}z`);
    }
  }
  return paths.join('');
}

/** ISO/IEC 18004:2024 specifies QR code symbol formats and data encoding.
 * Choose the smallest Model 2 symbol that fits at level L. An explicit
 * ECI 26 identifies UTF-8 byte sequences without relying on a reader's
 * default character encoding. The encoder is Project Nayuki's MIT library.
 * https://www.iso.org/standard/83389.html
 * https://www.nayuki.io/page/qr-code-generator-library */
export function compileQrCode(source: string): Readonly<QrCodeVector> {
  if (typeof source !== 'string' || !source)
    throw new QrCodeError('QR payload cannot be empty.', 'Supply text or a URL to encode.');
  if (source.length > maxQrCodeCharacters)
    throw new QrCodeError('QR payload exceeds the character budget.',
      'Use at most 7089 characters; byte and alphanumeric capacities are smaller.', true);
  if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\uD800-\uDFFF]/u.test(source))
    throw new QrCodeError('QR payload contains an invalid control character or Unicode surrogate.',
      'Use well-formed Unicode text without non-display control characters.');
  const previous = cache.get(source);
  if (previous) return previous;

  const { QrCode, QrSegment } = qrcodegen;
  const segments = QrSegment.makeSegments(source);
  if (/[^\x00-\x7f]/.test(source)) segments.unshift(QrSegment.makeEci(26));
  let symbol: qrcodegen.QrCode;
  try {
    symbol = QrCode.encodeSegments(segments, QrCode.Ecc.LOW, 1, 40, -1, false);
  } catch {
    throw new QrCodeError('QR payload does not fit any supported Model 2 symbol.',
      'Shorten the payload. Numeric capacity is 7089 digits, alphanumeric 4296 characters, and byte-mode capacity at most 2953 bytes (less with UTF-8 ECI).', true);
  }
  const modules = Array.from({ length: symbol.size }, (_, row) =>
    Array.from({ length: symbol.size }, (_, column) => symbol.getModule(column, row) ? '1' : '0').join(''));
  // DENSO WAVE's QR code area guidance reserves an unprinted margin of
  // four modules on each edge. A white rectangle preserves it on dark pages.
  // https://www.qrcode.com/en/howto/code.html
  const width = symbol.size + 2 * quietZone;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${width}" viewBox="0 0 ${width} ${width}">` +
    `<rect width="${width}" height="${width}" fill="#ffffff"/><path d="${darkModulePaths(modules)}" fill="#000000"/></svg>`;
  const result = Object.freeze({
    kind: 'svg' as const, width, height: width, svg, version: symbol.version,
    quietZone, modules: Object.freeze(modules),
  });
  if (cache.size >= 128) cache.delete(cache.keys().next().value!);
  cache.set(source, result);
  return result;
}

export function qrCodeFootprint(reference: QrCodeReference): { width: number; height: number } {
  if (!Number.isFinite(reference.scale) || reference.scale <= 0)
    throw new QrCodeError('QR module scale must be finite and greater than zero.', 'Use a positive module scale.');
  const { width } = compileQrCode(reference.source);
  const size = Math.round(width * reference.scale);
  if (size < 1)
    throw new QrCodeError('QR scale produces an empty display square.', 'Increase scale to produce at least one logical pixel.');
  if (!Number.isFinite(size) || size > maxQrCodeDimension)
    throw new QrCodeError('QR footprint exceeds 8192 logical pixels.', 'Reduce QR module scale.', true);
  return { width: size, height: size };
}
