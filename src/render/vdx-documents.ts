import { GraphBuilder, SequenceBuilder, TimingBuilder } from '../builder.js';
import { iterateDocumentExports, planDocumentExports, type DocumentExportOptions,
  type DocumentRenderResult } from './document-exports.js';
import { svgToVdx, type VdxOptions, type VdxResult } from './vdx.js';

type ExportOptions = Omit<DocumentExportOptions, 'format'> & VdxOptions;
const sourceDocument = (input: unknown) =>
  input instanceof GraphBuilder || input instanceof SequenceBuilder || input instanceof TimingBuilder ? input.build() : input;

/** Each artifact is one page in the Visio 2003 core schema. The common
 * planner selects and names each logical page or physical tile first. */
export async function* iterateVdxDocuments(input: unknown, options: ExportOptions = {}): AsyncGenerator<DocumentRenderResult & VdxResult> {
  for await (const image of iterateDocumentExports(sourceDocument(input), { ...options, format: 'vdx' }))
    yield { ...image, ...svgToVdx(image.svg, options) };
}

export async function renderVdxDocuments(
  input: unknown, options: ExportOptions & { maxExports?: number } = {},
): Promise<(DocumentRenderResult & VdxResult)[]> {
  const plan = planDocumentExports(sourceDocument(input), { ...options, format: 'vdx' });
  const maximum = options.maxExports ?? 256;
  const count = options.page === undefined ? plan.count : 1;
  if (!Number.isSafeInteger(maximum) || maximum < 1) throw new RangeError('maxExports must be a positive safe integer.');
  if (count > maximum)
    throw new RangeError(`VDX has ${count} artifacts, above maxExports ${maximum}. Stream iterateVdxDocuments or select a document/page.`);
  plan.preflight();
  const result = [];
  for await (const image of iterateVdxDocuments(plan.documents, options)) result.push(image);
  return result;
}
