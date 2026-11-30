import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { Resvg } from '@resvg/resvg-js';
import { spriteDrawingXml, type SvgSprite } from '../svg-sprites.js';
import { escapeXml, excalifontPath, fontPath, monoFontPath, monoTextMetrics, type TextMetrics } from './text.js';

const bundledSpriteFonts = [fontPath, excalifontPath, monoFontPath].map(path => fileURLToPath(path));

/** SVG 2 §2.3 treats an SVG image as a separate resource. Outline its
 * text with the selected bundled face and put the normalized vector in
 * an image so its internal IDs and CSS have a separate document scope.
 * https://www.w3.org/TR/SVG2/conform.html#processing-modes-for-svg-sub-resource-documents
 * https://github.com/thx/resvg-js */
export function svgSpriteUri(asset: SvgSprite, ink: string, tint: string | undefined, text: TextMetrics): string {
  const source = spriteDrawingXml(asset, ink, tint, { proportional: text.family, monospaced: monoTextMetrics().family });
  const normalized = new Resvg(source, {
    font: { fontFiles: bundledSpriteFonts, loadSystemFonts: false, defaultFontFamily: text.family },
  }).toString();
  return 'data:image/svg+xml;base64,' + Buffer.from(normalized).toString('base64');
}

export function svgSpriteDefinition(name: string, asset: SvgSprite, ink: string, tint: string | undefined, text: TextMetrics) {
  const identity = createHash('sha256').update(JSON.stringify([name, asset, ink, tint])).digest('hex');
  const id = 'inkstick-sprite-' + identity;
  const uri = svgSpriteUri(asset, ink, tint, text);
  return { id, svg: `<image id="${id}" data-sprite-definition="${escapeXml(name)}" data-sprite-kind="svg" width="${asset.width}" height="${asset.height}" href="${uri}"/>` };
}
