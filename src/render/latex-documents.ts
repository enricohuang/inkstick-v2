import { GraphBuilder, SequenceBuilder, TimingBuilder } from '../builder.js';
import {
  iterateDocumentExports, planDocumentExports, type DocumentExportOptions, type DocumentRenderResult,
} from './document-exports.js';
import { svgToLatex, type LatexOptions, type LatexResult } from './latex.js';

type ExportOptions = DocumentExportOptions & LatexOptions;
const sourceDocument = (input: unknown) =>
  input instanceof GraphBuilder || input instanceof SequenceBuilder || input instanceof TimingBuilder ? input.build() : input;

// PlantUML's two LaTeX modes share one physical extension and selection plan.
// https://plantuml.com/latex
const format = ({ preamble }: LatexOptions) => preamble === false ? 'latex:nopreamble' : 'latex';

export async function* iterateLatexDocuments(
  input: unknown, options: ExportOptions = {},
): AsyncGenerator<DocumentRenderResult & LatexResult> {
  for await (const image of iterateDocumentExports(sourceDocument(input), { ...options, format: format(options) }))
    yield { ...image, ...svgToLatex(image.svg, options) };
}

export async function renderLatexDocuments(
  input: unknown, options: ExportOptions & { maxExports?: number } = {},
): Promise<(DocumentRenderResult & LatexResult)[]> {
  const plan = planDocumentExports(sourceDocument(input), { ...options, format: format(options) });
  const maximum = options.maxExports ?? 256;
  if (!Number.isSafeInteger(maximum) || maximum < 1) throw new RangeError('maxExports must be a positive safe integer.');
  if ((options.page === undefined ? plan.count : 1) > maximum)
    throw new RangeError('LaTeX export count exceeds maxExports. Stream iterateLatexDocuments or select a document/page.');
  plan.preflight();
  const results = [];
  for await (const image of iterateLatexDocuments(plan.documents, options)) results.push(image);
  return results;
}
