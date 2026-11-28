import type { TextStyle } from './model.js';

/** PlantUML “Style (or CSS like style)”, FontStyle. A role value names
 * one emphasis or weight. An unknown value resets to plain, and a
 * signed integer is constrained to the range of available weights.
 * https://plantuml.com/style-evolution */
export function annotationFontStyle(value: string, dialect: 'css' | 'skin'): { text: TextStyle; warning?: string } {
  const word = (dialect === 'css' && /^"[^"]*"$/.test(value) ? value.slice(1, -1) : value).toLowerCase();
  if (word === 'bold' || word === 'italic' || word === 'plain' || word === 'normal') {
    return { text: { bold: word === 'bold', italic: word === 'italic' } };
  }
  const number = /^[+-]?\d+$/.test(word) ? Number(word) : NaN;
  if (number >= -2147483648 && number <= 2147483647) {
    const weight = Math.max(100, Math.min(900, number));
    return { text: { weight, italic: false },
      ...(weight !== number && { warning: 'This FontStyle weight clamps to the range 100 through 900.' }) };
  }
  return { text: { bold: false, italic: false },
    warning: 'This FontStyle uses the native plain fallback. Use bold, italic, plain or an integer weight from 100 through 900.' };
}

/** PlantUML “Style (or CSS like style)”, FontSize. Compact role values
 * retain their ASCII digits. A canonical size remains a numeric value.
 * https://plantuml.com/style-evolution */
export function annotationFontSize(value: string): { text: TextStyle; warning?: string; overflow?: boolean } {
  const digits = value.replace(/\D/g, '');
  if (!digits) return { text: { size: 14 }, warning: 'FontSize uses the native 14-pixel fallback because its value contains no ASCII digits.' };
  const size = Number(digits);
  if (size > 2147483647) return { text: { size: 14 }, overflow: true };
  return digits === value ? { text: { size } } : {
    text: { size }, warning: 'FontSize concatenates ASCII digits. Use an unsigned integer to express the resulting size directly.',
  };
}

/** PlantUML “Style (or CSS like style)” defines MaximumWidth and
 * HorizontalAlignment. Normalize source values before measuring the
 * selected font. Canonical alignment applies to the rows of the box.
 * https://plantuml.com/style-evolution */
export function annotationWidth(value: string): { width: number; warning?: string } {
  const integer = value.replace(/^"(.*)"$/, '$1');
  const number = /^[+-]?\d+$/.test(integer) ? Number(integer) : NaN;
  if (!Number.isFinite(number)) return { width: 0,
    warning: 'This MaximumWidth selects the native zero fallback. Use an integer width or zero.' };
  return { width: Math.abs(number), ...(integer !== value || number < 0 ? {
    warning: 'This MaximumWidth uses native quote or sign normalization. Use a nonnegative integer width directly.',
  } : {}) };
}

export function annotationAlignment(value: string): { text: TextStyle; warning?: string } {
  const alignment = value.replace(/^"(.*)"$/, '$1').toLowerCase();
  if (alignment === 'left' || alignment === 'center' || alignment === 'right') return { text: { alignment } };
  return { text: { alignment: 'left' }, warning: 'This HorizontalAlignment uses the native left fallback. Use left, center or right.' };
}
