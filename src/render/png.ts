import { extractDiagramMetadata, withPngMetadata } from '../image-metadata.js';
import { fileURLToPath } from 'node:url';
import { Resvg } from '@resvg/resvg-js';
import { excalifontPath, fontPath } from './text.js';
import { withPngDensity } from './png-density.js';
import { materializeSvgDimensions, svgPhysicalViewport } from './svg-viewport.js';
import { cjkFontNotice, cjkFontPaths, svgHasCjkFontNotice } from './cjk-fonts.js';
import { withRegisteredFontFiles } from './font-resources.js';
import { staticSvgAppearance } from './svg-appearance.js';
import { emojiArtifactNotice, svgHasEmojiLicense } from '../emoji-license.js';
import { mathArtifactNotice, svgHasMathLicense } from '../math-license.js';
import { withPngInternationalText } from '../png-chunks.js';
import { svgWithSubdiagramPixels } from './subdiagram-pixels.js';

export function svgToPng(svg: string, options: { scale?: number } = {}): Buffer {
  const scale = options.scale ?? 1;
  if (!Number.isFinite(scale) || scale <= 0 || scale > 8) {
    throw new RangeError('PNG scale must be greater than 0 and at most 8.');
  }
  svg = staticSvgAppearance(svg);
  const { width, height } = svgPhysicalViewport(svg);
  // Bound the allocation before handing off to the rasterizer.
  const pixels = Math.ceil(width * scale) * Math.ceil(height * scale);
  if (!(width > 0 && height > 0 && pixels <= 64_000_000)) {
    throw new RangeError('PNG export is limited to 64 million pixels. Use SVG or a smaller scale.');
  }
  const rasterSource = svgWithSubdiagramPixels(svg, scale);
  const bytes = withRegisteredFontFiles(svg, files => Buffer.from(new Resvg(materializeSvgDimensions(rasterSource), {
    // SVG uses the same font bytes in its embedded face. Disable fallback to
    // system fonts so headless machines produce the same measured glyphs.
    font: { fontFiles: [fileURLToPath(fontPath), fileURLToPath(excalifontPath), ...cjkFontPaths(svg), ...files],
      loadSystemFonts:false, defaultFontFamily:'Kalam' },
    fitTo: { mode: 'zoom', value: scale },
  }).render().asPng()));
  const dpi = svg.match(/<svg\b[^>]*\sdata-export-dpi="([\d.eE+-]+)"/)?.[1];
  const sized = dpi === undefined ? bytes : withPngDensity(bytes, Number(dpi) * scale);
  const notices: [string, string][] = [];
  if (svgHasCjkFontNotice(svg)) notices.push(['CJK font notice', cjkFontNotice()]);
  if (svgHasEmojiLicense(svg)) notices.push(['Copyright', emojiArtifactNotice]);
  if (svgHasMathLicense(svg)) notices.push(['Math font notice', mathArtifactNotice]);
  const licensed = withPngInternationalText(sized, notices);
  const metadata = svg.includes('inkstick-source') || svg.includes('<?plantuml-src') || /<!--\s*SRC=\[/.test(svg)
    ? extractDiagramMetadata(svg) : undefined;
  return metadata ? withPngMetadata(licensed, metadata) : licensed;
}
