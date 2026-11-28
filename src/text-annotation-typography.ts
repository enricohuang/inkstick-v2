import type { TextStyle } from './model.js';

/** PlantUML “Style (or CSS like style)”, FontStyle. A role value names
 * one emphasis or weight. An unknown value resets to plain, and a
 * signed integer is constrained to the range of available weights.
 * https://plantuml.com/style-evolution */
export function annotationFontStyle(value: string): { text: TextStyle; warning?: string } {
  const word = (/^"[^"]*"$/.test(value) ? value.slice(1, -1) : value).toLowerCase();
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
