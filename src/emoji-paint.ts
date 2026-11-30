import { DOMParser, XMLSerializer } from '@xmldom/xmldom';
import { Hsluv } from 'hsluv';
import { colorHex } from './colors.js';
import type { EmojiReference } from './emoji.js';
import type { SvgSprite } from './svg-sprites.js';

const implicitlyFilled = new Set(['path', 'circle', 'ellipse']);
const paintAttributes = ['fill', 'stroke', 'stop-color'] as const;

function channels(hex: string): [number, number, number] {
  return [Number.parseInt(hex.slice(1, 3), 16), Number.parseInt(hex.slice(3, 5), 16), Number.parseInt(hex.slice(5, 7), 16)];
}

function gray(hex: string): string {
  const [red, green, blue] = channels(hex);
  const luma = Math.floor((299 * red + 587 * green + 114 * blue) / 1000);
  return luma.toString(16).padStart(2, '0').repeat(3);
}

function hsluv(hex: string): Hsluv {
  const conversion = new Hsluv();
  const [red, green, blue] = channels(hex);
  conversion.rgb_r = red / 256;
  conversion.rgb_g = green / 256;
  conversion.rgb_b = blue / 256;
  conversion.rgbToHsluv();
  return conversion;
}

function tinted(hex: string, target: Hsluv, minimum: number): string {
  const paint = hsluv(hex);
  paint.hsluv_h = target.hsluv_h;
  paint.hsluv_s = target.hsluv_s;
  // Anchor the darkest source paint at the requested lightness.
  // Preserve relative lightness so the details of the art remain legible.
  paint.hsluv_l = Math.min(99.9, target.hsluv_l + (paint.hsluv_l - minimum) * (100 - target.hsluv_l) / 100);
  paint.hsluvToRgb();
  return [paint.rgb_r, paint.rgb_g, paint.rgb_b].map(channel =>
    Math.max(0, Math.min(255, Math.floor(channel * 256))).toString(16).padStart(2, '0')).join('');
}

/** HSLuv provides perceptually ordered lightness and separate chroma.
 * Apply that projection to the generated copy. The pinned SVG bytes
 * and source opacity remain available to other renderer invocations.
 * https://www.hsluv.org/ */
export function paintEmoji(asset: Readonly<SvgSprite>, reference: EmojiReference): Readonly<SvgSprite> {
  if (!reference.color && !reference.grayscale) return asset;
  const root = new DOMParser().parseFromString(asset.svg, 'image/svg+xml').documentElement!;
  const elements = [root, ...Array.from(root.getElementsByTagName('*'))];
  // SVG 2 §13.4 defines black as the initial fill and inherits explicit
  // paint from the containing group. Materialize black for defaulted art.
  // https://www.w3.org/TR/SVG2/painting.html#FillProperties
  for (const element of elements) {
    if (!implicitlyFilled.has(element.localName ?? '')) continue;
    let owner: typeof element | undefined = element;
    while (owner && !owner.hasAttribute('fill')) {
      const parent: (typeof element)['parentNode'] = owner.parentNode;
      owner = parent?.nodeType === 1 ? parent as typeof element : undefined;
    }
    if (!owner) element.setAttribute('fill', '#000000');
  }
  const paints = elements.flatMap(element => paintAttributes.flatMap(attribute => {
    const value = element.getAttribute(attribute);
    const hex = value && colorHex(value);
    return hex ? [{ element, attribute, hex }] : [];
  }));
  const target = reference.color ? hsluv(reference.color) : undefined;
  const minimum = target ? Math.min(...paints.map(paint => hsluv(paint.hex).hsluv_l)) : 0;
  for (const { element, attribute, hex } of paints) {
    const projected = target ? tinted(hex, target, minimum) : gray(hex);
    element.setAttribute(attribute, '#' + projected + hex.slice(7));
  }
  return { ...asset, svg: new XMLSerializer().serializeToString(root) };
}
