import type PDFKit from 'pdfkit';
import { decimalNumber } from './decimal-number.js';

/** ISO 32000-1:2008 §8.4.3.6 allows zero dash lengths. PDFKit accepts
 * positive entries through dash(), so emit a validated zero-containing
 * array for this document. A completely empty stroke pattern is solid.
 * https://opensource.adobe.com/dc-acrobat-sdk-docs/standards/pdfstandards/pdf/PDF32000_2008.pdf */
export function enablePdfDashPatterns(document: PDFKit.PDFDocument): void {
  const dash = document.dash.bind(document);
  document.dash = (length: number | number[], options: { phase?: number; space?: number } = {}) => {
    if (!Array.isArray(length) || !length.includes(0)) return dash(length as number, options);
    if (length.some(value => !Number.isFinite(value) || value < 0))
      throw new RangeError('PDF stroke patterns require finite nonnegative lengths.');
    if (length.every(value => value === 0)) return document.undash();
    return document.addContent(`[${length.map(decimalNumber).join(' ')}] ${decimalNumber(options.phase ?? 0)} d`);
  };
}
