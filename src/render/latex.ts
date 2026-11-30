import { emojiArtifactNotice, svgHasEmojiLicense } from '../emoji-license.js';
import { mathArtifactNotice, svgHasMathLicense } from '../math-license.js';
import { extractDiagramMetadata, maxImageBytes } from '../image-metadata.js';
import { render, type RenderResult } from '../render.js';
import type { RenderOptions } from './backend.js';
import { decimalNumber } from './decimal-number.js';
import { svgBundledFontNotices } from './svg-fonts.js';
import { cjkFontPaths, svgHasCjkFontNotice } from './cjk-fonts.js';
import type { Segment } from './svg-path.js';
import { svgPrintViewport } from './svg-print-viewport.js';
import type { Box, Matrix, Point } from './svg-scene.js';
import { svgVectorScene, type SceneColor, type VectorPath } from './svg-vector-scene.js';

export const maxLatexPagePoints = 14_400;
export const latexMimeType = 'application/x-tex';

export interface LatexOptions {
  /** Emit only a tikzpicture when false. */
  preamble?: boolean;
  /** Directory relative to the host document's TeX compilation directory. */
  assetPrefix?: string;
  /** Density multiplier for embedded PNG appearance islands. */
  rasterScale?: number;
}
export interface LatexAsset { path: string; data: Buffer; mimeType: 'image/png' }
export interface LatexFallback { reason: string; bounds: Box; asset: string }
export interface LatexViewport {
  width: number;
  height: number;
  svgWidth: number;
  svgHeight: number;
  dpi: number;
  units: 'TeX big points (1/72 inch)';
}
export interface LatexResult {
  tex: string;
  assets: LatexAsset[];
  fallbacks: LatexFallback[];
  width: number;
  height: number;
  units: LatexViewport['units'];
  pathCount: number;
  glyphCount: number;
  linkCount: number;
}

export type LatexRenderResult = RenderResult & LatexResult;

export function svgLatexViewport(svg: string): LatexViewport {
  return { ...svgPrintViewport(svg, 'LaTeX', maxLatexPagePoints), units: 'TeX big points (1/72 inch)' };
}

const n = (value: number) => decimalNumber(Math.round(value * 1e8) / 1e8);
const dimension = (distance: number): string => {
  if (!Number.isFinite(distance) || Math.abs(distance) > 16000)
    throw new RangeError('LaTeX local coordinates exceed TeX dimensions. Export pages or reduce scene scale.');
  return n(distance) + 'bp';
};
const point = ([x, y]: Point) => `\\pgfpoint{${dimension(x)}}{${dimension(y)}}`;
const argument = (value: string) => '{' + value + '}';

// PGF/TikZ Manual §102. Current paths are built from finite geometry
// operands in big points. Captions are already bundled font outlines.
// https://tikz.dev/base-paths
function pathCode(path: readonly Segment[], coordinates: (position: Point) => Point): string {
  const at = (position: Point) => argument(point(coordinates(position)));
  return path.map(segment => {
    if (segment.kind === 'close') return '\\pgfpathclose';
    if (segment.kind === 'cubic') return '\\pgfpathcurveto' + at(segment.first) + at(segment.second) + at(segment.end);
    return (segment.kind === 'move' ? '\\pgfpathmoveto' : '\\pgfpathlineto') + at(segment.end);
  }).join('\n');
}

// PGF/TikZ Manual §108.4 distinguishes canvas transforms. Applying the
// matrix to the canvas carries the line weight, pen shape and dash phase
// along with the points through nonuniform scale or a reflected viewBox.
// https://tikz.dev/base-transformations#sec-108.4
function matrixCode([a, b, c, d, x, y]: Matrix, distanceUnit: number): string {
  return '\\pgftransformcm' + [a, b, c, d].map(value => argument(n(value))).join('') +
    argument(point([x * distanceUnit, y * distanceUnit]));
}

function canvas(matrix: Matrix, distanceUnit = 1): string {
  return '\\begin{pgflowlevelscope}' + argument(matrixCode(matrix, distanceUnit));
}

function record(name: string, value: string): string {
  const bytes = Buffer.from(value);
  const lines = bytes.toString('hex').match(/.{1,120}/g) ?? [];
  return `% Inkstick-${name}-UTF8-Hex: ${bytes.length} bytes\n` + lines.map(line => '% ' + line).join('\n') + '\n';
}

function paintColor(color: SceneColor, kind: 'fill' | 'stroke'): string {
  const rgb = [1, 3, 5].map(index => n(parseInt(color.hex.slice(index, index + 2), 16) / 255)).join(',');
  return `\\definecolor{inkstickpaint}{rgb}{${rgb}}\n\\pgfset${kind}color{inkstickpaint}\n\\pgfset${kind}opacity{${n(color.alpha)}}`;
}

function strokeParameters(paint: VectorPath['paint'], scale: number): string {
  const cap = paint.cap === 'square' ? 'rect' : paint.cap;
  const source = paint.dash;
  // PGF/TikZ Manual §104.2.3 requires an even length list. SVG 2 §13.5.6
  // repeats odd dash lists and treats an all-zero list as a solid pen.
  // https://tikz.dev/base-actions#sec-104.2.3
  const pattern = source.length % 2 ? [...source, ...source] : source;
  const dashed = pattern.some(length => length > 0);
  const dashes = dashed ? pattern.map(length => argument(dimension(length * scale))).join('') : '';
  return [
    `\\pgfsetlinewidth{${dimension(paint.width * scale)}}`,
    `\\pgfset${cap}cap`,
    `\\pgfset${paint.join}join`,
    `\\pgfsetmiterlimit{${n(paint.miterLimit)}}`,
    `\\pgfsetdash{${dashes}}{${dimension(dashed ? paint.dashOffset * scale : 0)}}`,
  ].join('\n');
}

const latexFallbackReason: Readonly<Record<string, string>> = {
  'resource paint or anisotropic pen': 'gradient or patterned paint',
  'group object-bounding clip': 'object bounding clip on a non-shape',
  'compound clip': 'compound or referenced clip',
  'complex clip': 'compound or referenced clip',
  'nested text layout': 'nested text or resource paint',
  'resource text paint': 'nested text or resource paint',
};

// Encode control characters and TeX delimiters before wrapping the URI in a
// macro argument. A target can only supply address data.
function texUrl(value: string): string {
  return Array.from(value, char => /^[A-Za-z0-9:/?@!$'()*+,;=._~%&#-]$/.test(char) ? char : encodeURIComponent(char))
    .join('').replace(/[%#&_$]/g, char => '\\' + char);
}

// Hyperref manual v7.01t §§4.3, 7.7. A box of empty ink still has a
// measurable annotation area in XeTeX. The dimensions are physical bp.
// https://tug.ctan.org/macros/latex/contrib/hyperref/doc/hyperref-doc.html
// PlantUML “Creating Links in LaTeX with the hyperref Package” defines the
// latex:// spelling for internal named destinations. https://plantuml.com/latex
function linkAnnotation(href: string, box: Box, view: LatexViewport): string {
  const scale = 72 / view.dpi;
  const destination = /^latex:\/\//i.test(href);
  const action = destination ? '\\hyperlink' + argument(texUrl(href.slice(8))) : '\\href' + argument(texUrl(href));
  const at = point([box.x * scale, view.height - (box.y + box.height) * scale]);
  const phantom = `\\XeTeXLinkBox{\\phantom{\\rule{${dimension(box.width * scale)}}{${dimension(box.height * scale)}}}}`;
  return `\\pgftext[left,bottom,at={${at}}]{\\hypersetup{hidelinks}\\setlength{\\XeTeXLinkMargin}{0pt}${action}{${phantom}}}`;
}

export function svgToLatex(svg: string, options: LatexOptions = {}): LatexResult {
  const prefix = options.assetPrefix ?? 'inkstick-assets', rasterScale = options.rasterScale ?? 2;
  if (prefix.length > 256 || !/^[A-Za-z0-9_-]+(?:\/[A-Za-z0-9_-]+)*$/.test(prefix))
    throw new RangeError('LaTeX assetPrefix needs relative ASCII directory segments using letters, digits, underscores or hyphens.');
  if (!Number.isFinite(rasterScale) || rasterScale <= 0 || rasterScale > 8)
    throw new RangeError('LaTeX rasterScale must be positive and at most eight.');
  if (options.preamble !== undefined && typeof options.preamble !== 'boolean') throw new TypeError('LaTeX preamble must be boolean.');
  const view = svgLatexViewport(svg);
  const scene = svgVectorScene(svg, { width: view.svgWidth, height: view.svgHeight }, { rasterScale, nativeGeometry: true, assetFiles: true, collectLinks: true });
  const metadata = extractDiagramMetadata(svg);
  const { root } = scene;
  const title = root.getElementsByTagName('title')[0]?.textContent ?? 'Inkstick diagram';
  const description = root.getElementsByTagName('desc')[0]?.textContent ?? '';
  // Keep authored strings in passive comments, even if they contain newlines
  // or TeX control characters. The body uses only generated numeric operands.
  const notices = [svgBundledFontNotices(svgHasCjkFontNotice(svg) || cjkFontPaths(svg).length > 0), ...scene.fontNotices];
  if (svgHasEmojiLicense(svg)) notices.push(emojiArtifactNotice);
  if (svgHasMathLicense(svg)) notices.push(mathArtifactNotice);
  const header = '% Inkstick LaTeX/TikZ 1; units: big points (1/72 inch)\n' +
    record('Title', title) + record('Description', description) + record('Notices', notices.join('\n\n')) +
    (metadata ? record('Metadata', JSON.stringify(metadata)) : '');

  // PlantUML “How to Use LaTeX Generation” defines standalone and nopreamble
  // output modes. https://plantuml.com/latex
  const standalone = options.preamble !== false;
  const preamble = standalone
    ? '\\documentclass[tikz,border=0bp]{standalone}\n\\usepackage{graphicx}\n\\usepackage{hyperref}\n\\begin{document}'
    : '% Requires \\usepackage{tikz}, \\usepackage{graphicx} and \\usepackage{hyperref}.';
  const assets = new Map<string, LatexAsset>();
  const fallbacks: LatexFallback[] = [];
  const output = [preamble];
  let outputBytes = Buffer.byteLength(header + preamble), pathCount = 0;
  const add = (...values: string[]) => {
    for (const value of values) outputBytes += Buffer.byteLength(value) + 1;
    if (outputBytes > maxImageBytes) throw new RangeError('LaTeX output exceeds 128 million bytes. Export pages or omit source metadata.');
    output.push(...values);
  };

  // PGF/TikZ Manual §§104.5–104.6. Fix and clip the physical viewport before
  // painting. Stroke outliers never change its size in a TeX document.
  // https://tikz.dev/base-actions
  const bounds = '\\pgfpathrectangle' + argument(point([0, 0])) + argument(point([view.width, view.height]));
  const scale = 72 / view.dpi;
  const unit = Math.min(1, 14_000 / Math.max(view.svgWidth, view.svgHeight));
  const local = ([x, y]: Point): Point => [x * unit, y * unit];
  add('\\begin{tikzpicture}', bounds, '\\pgfusepath{use as bounding box}',
    '\\begin{pgfinterruptboundingbox}', '\\begin{pgfscope}', bounds, '\\pgfusepath{clip}',
    canvas([scale / unit, 0, 0, -scale / unit, 0, view.height]));
  for (const operation of scene.operations) {
    if (operation.kind === 'image') {
      const { bounds: box, data, sha256, reason } = operation;
      if (!sha256) throw new Error('LaTeX appearance assets require a content hash.');
      const asset = `${prefix}/${sha256}.png`;
      if (!assets.has(asset)) assets.set(asset, { path: asset, data, mimeType: 'image/png' });
      fallbacks.push({ reason: latexFallbackReason[reason] ?? reason, bounds: box, asset });
      // PGF/TikZ Manual §110. A bitmap has its own bottom-up graphics
      // placement. Cancel the scene reflection before including the asset.
      // https://tikz.dev/base-images
      add('\\begin{pgfscope}', matrixCode([1, 0, 0, -1, box.x, box.y + box.height], unit),
        '\\pgflowlevelsynccm', `\\pgftext[left,bottom]{\\includegraphics[width=${dimension(box.width * unit)},height=${dimension(box.height * unit)}]{${asset}}}`,
        '\\end{pgfscope}');
      continue;
    }
    const { paint, path } = operation;
    const fill = paint.fill && 'hex' in paint.fill ? paint.fill : null;
    const ink = pathCode(path, local);
    const order = paint.strokeFirst ? ['stroke', 'fill'] as const : ['fill', 'stroke'] as const;
    add('\\begin{pgfscope}');
    for (const clip of operation.clips)
      add(clip.rule === 'evenodd' ? '\\pgfseteorule' : '\\pgfsetnonzerorule', pathCode(clip.path, local), '\\pgfusepath{clip}');
    add(canvas(operation.matrix, unit));
    for (const kind of order) {
      const color = kind === 'fill' ? fill : paint.stroke;
      if (!color?.alpha || (kind === 'stroke' && !paint.width)) continue;
      add(paintColor(color, kind), paint.fillRule === 'evenodd' ? '\\pgfseteorule' : '\\pgfsetnonzerorule');
      if (kind === 'stroke') add(strokeParameters(paint, unit));
      add(ink, `\\pgfusepath{${kind}}`);
      pathCount++;
    }
    add('\\end{pgflowlevelscope}', '\\end{pgfscope}');
  }
  add('\\end{pgflowlevelscope}', '\\end{pgfscope}');
  const emitted = new Set<string>();
  for (const link of scene.links) {
    const key = JSON.stringify(link);
    if (emitted.has(key)) continue;
    emitted.add(key);
    add(linkAnnotation(link.href, link.bounds, view));
  }
  add('\\end{pgfinterruptboundingbox}', '\\end{tikzpicture}');
  if (standalone) add('\\end{document}');
  const assetRecord = record('Assets', JSON.stringify([...assets.keys()]));
  if (outputBytes + Buffer.byteLength(assetRecord) > maxImageBytes)
    throw new RangeError('LaTeX output exceeds 128 million bytes. Export pages or omit source metadata.');
  return { tex: header + assetRecord + output.join('\n') + '\n', assets: [...assets.values()], fallbacks, width: view.width, height: view.height,
    units: view.units, pathCount, glyphCount: scene.textGlyphCount, linkCount: emitted.size };
}

/** Render one measured drawing with its passive TeX and relative media assets. */
export async function renderLatex(input: unknown, options: RenderOptions & LatexOptions = {}): Promise<LatexRenderResult> {
  const image = await render(input, options);
  return { ...image, ...svgToLatex(image.svg, options) };
}
