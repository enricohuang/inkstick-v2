import { exportFontFace, fontExportName } from '../font-export.js';
import { decodeFontSnapshot, type FontFace, type FontFamily, type Fonts } from '../fonts.js';
import type { RichStyle } from '../rich-text.js';
import { requestedFontWeight } from '../text-appearance.js';
import { fontMetrics, type TextMetrics } from './text.js';

/** CSS Fonts 4 §§5 and 5.2 (Working Draft 12 Nov 2026). Match the
 * style first. For weights from 400 through 500, exhaust the range
 * above the target through 500 before trying lighter faces.
 * https://www.w3.org/TR/2026/WD-css-fonts-4-20261112/#font-matching-algorithm */
function selectFace({ faces }: FontFamily, weight: number, italic: boolean): FontFace {
  const matchingStyle = faces.filter(face => face.italic === italic);
  const candidates = matchingStyle.length ? matchingStyle : faces;
  const rank = (candidate: number): readonly [number, number] => {
    if (weight < 400) return candidate <= weight ? [0, weight - candidate] : [1, candidate - weight];
    if (weight > 500) return candidate >= weight ? [0, candidate - weight] : [1, weight - candidate];
    if (candidate >= weight && candidate <= 500) return [0, candidate - weight];
    return candidate < weight ? [1, weight - candidate] : [2, candidate - 500];
  };
  return [...candidates].sort((left, right) => {
    const a = rank(left.weight), b = rank(right.weight);
    return a[0] - b[0] || a[1] - b[1];
  })[0]!;
}

export function registeredFontResolver(fonts: Readonly<Fonts>): (style: RichStyle) => TextMetrics | undefined {
  const byName = new Map(Object.entries(fonts).map(([name, family]) => [name.toLowerCase(), { name, family }]));
  const measured = new Map<string, Map<FontFace, TextMetrics>>();
  return style => {
    if (!style.font) return;
    const selected = byName.get(style.font.toLowerCase());
    if (!selected) return;
    const { name, family } = selected;
    const face = selectFace(family, requestedFontWeight(style), Boolean(style.italic));
    let cached = measured.get(name);
    if (!cached) measured.set(name, cached = new Map());
    const existing = cached.get(face);
    if (existing) return existing;
    const exportedName = fontExportName(face);
    const { bytes, kind } = exportFontFace(face, exportedName);
    const { font, notices } = decodeFontSnapshot(face.data);
    const retained = [...new Set([family.license, ...notices])].filter((value): value is string => Boolean(value));
    const { ascent, descent, unitsPerEm, lineGap } = font;
    const metrics = {
      ...fontMetrics(font, bytes, exportedName, size => ascent * size / unitsPerEm),
      lineHeight: (size: number) => (ascent - descent + Math.max(0, lineGap)) * size / unitsPerEm,
      registered: { weight: face.weight, italic: face.italic, kind, name, source: family.source, notices: retained },
    };
    cached.set(face, metrics);
    return metrics;
  };
}
