import { GraphBuilder } from '../builder.js';
import {
  planDocumentExports, type DocumentArtifact, type DocumentExportOptions, type DocumentExportPlan, type SourceDocumentIdentity,
} from '../render/document-exports.js';
import { exportHtml, maxHtmlBytes, type HtmlOptions, type HtmlResult } from './html.js';

export type HtmlDocumentOptions = Omit<DocumentExportOptions, 'format' | 'pages'> & HtmlOptions & {
  pages?: 'auto' | 'whole';
  maxTotalBytes?: number;
};
export type HtmlDocumentResult = HtmlResult & { sourceDocument: SourceDocumentIdentity; artifact: DocumentArtifact };

function planFor(input: unknown, options: HtmlDocumentOptions): DocumentExportPlan {
  const source = input instanceof GraphBuilder ? input.build() : input;
  return planDocumentExports(source, { ...options, format: 'html' });
}

/** Wrapper names select catalog directories. Validated classifier IDs
 * keep the page links local inside each directory, regardless of layout. */
async function* catalogs(plan: DocumentExportPlan, options: HtmlDocumentOptions): AsyncGenerator<HtmlDocumentResult> {
  plan.preflight();
  let remaining = options.maxTotalBytes;
  if (remaining !== undefined && (!Number.isSafeInteger(remaining) || remaining < 1))
    throw new RangeError('maxTotalBytes must be a positive safe integer.');
  if (options.maxBytes !== undefined &&
    (!Number.isSafeInteger(options.maxBytes) || options.maxBytes < 1 || options.maxBytes > maxHtmlBytes))
    throw new RangeError(`HTML maxBytes must be a positive safe integer through ${maxHtmlBytes}.`);
  // Reject unsupported families before the first catalog is produced.
  for (const { sourceDocument } of plan.descriptors()) {
    const diagram = plan.entry(sourceDocument.id).diagram;
    if (diagram.type !== 'class') await exportHtml(diagram, { ...options, overview: false });
  }
  for (const { sourceDocument, artifact } of plan.descriptors()) {
    if (remaining !== undefined && remaining < 1)
      throw new RangeError('HTML catalogs exceed maxTotalBytes. Select fewer documents or use a larger combined budget.');
    const result = await exportHtml(plan.entry(sourceDocument.id).diagram, { ...options,
      ...(remaining !== undefined && { maxBytes: Math.min(options.maxBytes ?? maxHtmlBytes, remaining) }) });
    const directory = artifact.fileName.slice(0, -'.html'.length);
    if (remaining !== undefined)
      remaining -= result.files.reduce((total, file) => total + Buffer.byteLength(file.text), 0);
    yield { ...result, files: result.files.map(file => ({ ...file, fileName: directory + '/' + file.fileName })),
      sourceDocument, artifact: { ...artifact, fileName: directory + '/index.html' } };
  }
}

export async function* iterateHtmlDocuments(input: unknown, options: HtmlDocumentOptions = {}): AsyncGenerator<HtmlDocumentResult> {
  yield* catalogs(planFor(input, options), options);
}

export async function exportHtmlDocuments(
  input: unknown, options: HtmlDocumentOptions & { maxExports?: number } = {},
): Promise<HtmlDocumentResult[]> {
  const plan = planFor(input, options);
  const maximum = options.maxExports ?? 256;
  if (!Number.isSafeInteger(maximum) || maximum < 1) throw new RangeError('maxExports must be a positive safe integer.');
  const count = options.page === undefined ? plan.count : 1;
  if (count > maximum)
    throw new RangeError(`HTML has ${count} document catalogs, above maxExports ${maximum}. Stream iterateHtmlDocuments or select a document.`);
  const results = [];
  for await (const catalog of catalogs(plan, { ...options, maxTotalBytes: options.maxTotalBytes ?? maxHtmlBytes })) results.push(catalog);
  return results;
}
