import { GraphBuilder, SequenceBuilder, TimingBuilder } from '../builder.js';
import { iterateDocumentExports, planDocumentExports, type DocumentExportOptions } from './document-exports.js';
import { svgsToPdf, type PdfOptions } from './pdf.js';

/** A booklet composes selected document and page views in their planned order. */
export async function renderPdf(input: unknown, options: Omit<DocumentExportOptions, 'format'> & PdfOptions = {}): Promise<Buffer> {
  const maximum = options.maxPages ?? 256;
  if (!Number.isSafeInteger(maximum) || maximum < 1) throw new RangeError('PDF maxPages must be a positive safe integer.');
  const source = input instanceof GraphBuilder || input instanceof SequenceBuilder || input instanceof TimingBuilder ? input.build() : input;
  const selection = { ...options, format: 'pdf' as const };
  const plan = planDocumentExports(source, selection);
  if (options.page === undefined && plan.count > maximum)
    throw new RangeError(`PDF has ${plan.count} pages, above maxPages ${maximum}. Select one page/document or increase maxPages.`);
  async function* pages() {
    for await (const image of iterateDocumentExports(plan.documents, selection)) yield image.svg;
  }
  return svgsToPdf(pages(), options);
}
