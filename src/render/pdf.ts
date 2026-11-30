import { createHash } from 'node:crypto';
import { emojiArtifactNotice, svgHasEmojiLicense } from '../emoji-license.js';
import { mathArtifactNotice, svgHasMathLicense } from '../math-license.js';
import { fileURLToPath } from 'node:url';
import PDFDocument from 'pdfkit';
import svgToPdfKit from 'svg-to-pdfkit';
import { extractDiagramMetadata, maxImageBytes } from '../image-metadata.js';
import { svgBundledFontNotices, svgFontFamily } from './svg-fonts.js';
import { pdfScene } from './pdf-scene.js';
import { pdfImageSnapshot } from './pdf-media.js';
import { enablePdfDashPatterns } from './pdf-strokes.js';
import { PdfTextLayers } from './pdf-text.js';
import { svgPrintViewport } from './svg-print-viewport.js';
import { excalifontPath, fontPath, monoFontPath } from './text.js';
import { cjkFont, svgHasCjkFontNotice } from './cjk-fonts.js';
import { mergeRegisteredSvgFonts, type EmbeddedFace } from './font-resources.js';

export const maxPdfPagePoints = 14_400;
export interface PdfViewport {
  width: number;
  height: number;
  dpi: number;
  svgWidth: number;
  svgHeight: number;
  units: 'PDF points (1/72 inch)';
}
export interface PdfOptions { maxPages?: number }

export function svgPdfViewport(svg: string): PdfViewport {
  return { ...svgPrintViewport(svg, 'PDF', maxPdfPagePoints), units: 'PDF points (1/72 inch)' };
}

const bundled = new Map([['Kalam', fontPath], ['Inkstick Excalifont', excalifontPath], ['Inkstick Mono', monoFontPath]]);
const epoch = new Date(0);

// ISO 32000-1:2008 §12.5.6.5 defines Link annotations. Clip their
// PDF-space rectangles at the same page bounds as the visible SVG.
function cropLinks(document: PDFKit.PDFDocument): void {
  const original = document.ref.bind(document);
  document.ref = value => {
    const data = value as { Subtype?: string; Rect?: number[] };
    if (data?.Subtype === 'Link' && data.Rect !== undefined) {
      const [x0, y0, x1, y1] = data.Rect;
      if (data.Rect.length !== 4 || !data.Rect.every(Number.isFinite)) throw new Error('PDF link has invalid geometry.');
      const clamp = (point: number, extent: number) => Math.min(extent, Math.max(0, point));
      data.Rect = [clamp(Math.min(x0!, x1!), document.page.width), clamp(Math.min(y0!, y1!), document.page.height),
        clamp(Math.max(x0!, x1!), document.page.width), clamp(Math.max(y0!, y1!), document.page.height)];
    }
    return original(value);
  };
}

/** Compose ordered SVG viewports into PDF 1.7. The bundled font bytes and
 * fixed UTC dates keep the same source deterministic across machines.
 * https://pdfkit.org/docs/getting_started.html */
export async function svgsToPdf(svgs: Iterable<string> | AsyncIterable<string>, options: PdfOptions = {}): Promise<Buffer> {
  const maximum = options.maxPages ?? 256;
  if (!Number.isSafeInteger(maximum) || maximum < 1) throw new RangeError('PDF maxPages must be a positive safe integer.');
  const document = new PDFDocument({ autoFirstPage: false, font: fileURLToPath(fontPath), pdfVersion: '1.7', compress: true,
    info: { Producer: 'Inkstick', Creator: 'Inkstick', CreationDate: epoch, ModDate: epoch } });
  for (const [name, file] of bundled) document.registerFont(name, fileURLToPath(file));
  cropLinks(document);
  enablePdfDashPatterns(document);
  const textLayers = new PdfTextLayers(document);
  const chunks: Buffer[] = [];
  let bytes = 0;
  let streamError: Error | undefined;
  const finished = new Promise<Buffer>((resolve, reject) => {
    document.on('data', (chunk: Buffer) => {
      bytes += chunk.length;
      if (bytes > maxImageBytes) {
        streamError = new RangeError('PDF output exceeds 128 million bytes.');
        document.destroy(streamError);
      } else chunks.push(chunk);
    });
    document.once('error', (error: Error) => { streamError = error; reject(error); });
    document.once('end', () => resolve(Buffer.concat(chunks)));
  });
  void finished.catch(() => {});
  const recorded = new Set<string>();
  const registeredCjk = new Set<string>();
  const registered = new Map<string, EmbeddedFace>();
  const fontNotices = new Set<string>();
  let cjkUsed = false;
  let emojiUsed = false;
  let mathUsed = false;
  let pages = 0;
  try {
    for await (const svg of svgs) {
      if (streamError) throw streamError;
      if (++pages > maximum) throw new RangeError(`PDF exceeds maxPages ${maximum}. Select fewer pages/documents or increase maxPages.`);
      const viewport = svgPdfViewport(svg);
      const scene = pdfScene(svg, viewport, textLayers);
      cjkUsed ||= svgHasCjkFontNotice(svg);
      emojiUsed ||= svgHasEmojiLicense(svg);
      mathUsed ||= svgHasMathLicense(svg);
      const added = [...scene.fonts].filter(([name]) => !registered.has(name));
      mergeRegisteredSvgFonts(registered, scene.fonts);
      // ISO 32000-1:2008 §§9.7.6 and 9.9. PDFKit creates composite
      // fonts and subsets the exact OpenType bytes used for layout.
      // https://opensource.adobe.com/dc-acrobat-sdk-docs/standards/pdfstandards/pdf/PDF32000_2008.pdf
      for (const [name, face] of added) document.registerFont(name, face.bytes);
      for (const notice of scene.fontNotices) fontNotices.add(notice);
      if (pages === 1) {
        document.info.Title = scene.title ?? 'Inkstick diagram';
        if (scene.description) document.info.Subject = scene.description;
      }
      document.addPage({ size: [viewport.width, viewport.height], margin: 0 });
      document.save();
      svgToPdfKit(document, scene.svg, 0, 0, { assumePt: true, width: viewport.width, height: viewport.height,
        fontCallback: (family, bold, italic, flags) => {
          const face = svgFontFamily(family);
          const actual = textLayers.actualFamily(face);
          if (!bundled.has(actual) && !registeredCjk.has(actual) && !registered.has(actual)) {
            const resource = cjkFont(actual);
            if (!resource) throw new Error(`PDF font "${face}" is unavailable. Use a bundled font or an in-document font snapshot.`);
            document.registerFont(actual, resource.bytes);
            registeredCjk.add(actual);
          }
          flags.fauxBold = bold;
          flags.fauxItalic = italic;
          return face;
        },
        imageCallback: pdfImageSnapshot,
        documentCallback: () => { throw new Error('External SVG documents are disabled for PDF export.'); },
        warningCallback: warning => { throw new Error('PDF SVG conversion failed: ' + warning.slice(0, 300)); },
      });
      document.restore();
      const annotations = document.page.annotations as { data: { Subtype?: string; Rect?: number[] } }[];
      const visible = annotations.filter(({ data: { Subtype, Rect } }) =>
        Subtype !== 'Link' || (Rect && Rect[2]! > Rect[0]! && Rect[3]! > Rect[1]!));
      annotations.splice(0, annotations.length, ...visible);
      const metadata = /inkstick-source|<\?plantuml-src|<!--\s*SRC=\[/.test(svg) ? extractDiagramMetadata(svg) : undefined;
      if (metadata) {
        const json = JSON.stringify(metadata);
        const digest = createHash('sha256').update(json).digest('hex');
        if (!recorded.has(digest)) {
          recorded.add(digest);
          // Embedded files remain passive recovery data. ISO 32000-1:2008 §7.11.4.
          const attachment = { name: `inkstick-source-${recorded.size}.json`, type: 'application/json',
            relationship: 'Source', description: 'Passive Inkstick source and canonical JSON', creationDate: epoch, modifiedDate: epoch };
          document.file(Buffer.from(json), attachment);
        }
      }
    }
    if (!pages) throw new RangeError('PDF export needs at least one SVG page.');
    if (fontNotices.size) document.file(Buffer.from([...fontNotices].join('\n\n')), {
      name: 'inkstick-registered-font-notices.txt', type: 'text/plain',
      description: 'Supplied registered-font provenance and license notices', creationDate: epoch, modifiedDate: epoch,
    });
    document.file(Buffer.from(svgBundledFontNotices(cjkUsed || registeredCjk.size > 0)), { name: 'inkstick-font-licenses.txt', type: 'text/plain',
      description: 'Bundled font copyright and SIL Open Font License notices', creationDate: epoch, modifiedDate: epoch });
    if (emojiUsed) {
      // ISO 32000-1:2008 §7.11.4. One passive embedded license covers
      // all artwork pages in the same output document.
      Object.assign(document.info, { Copyright: 'Twemoji artwork · Twitter and contributors · CC-BY-4.0' });
      document.file(Buffer.from(emojiArtifactNotice), {
        name: 'inkstick-emoji-license.txt', type: 'text/plain',
        description: 'Twemoji artwork attribution, modifications and complete CC-BY-4.0 license',
        creationDate: epoch, modifiedDate: epoch,
      });
    }
    if (mathUsed) document.file(Buffer.from(mathArtifactNotice), {
      name: 'inkstick-math-font-license.txt', type: 'text/plain',
      description: 'Mathematical font copyright and SIL Open Font License',
      creationDate: epoch, modifiedDate: epoch,
    });
    document.end();
    return await finished;
  } catch (error) {
    document.destroy();
    throw error;
  }
}

export function svgToPdf(svg: string): Promise<Buffer> {
  return svgsToPdf([svg]);
}
