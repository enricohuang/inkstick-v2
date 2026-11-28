import { GraphBuilder, SequenceBuilder, TimingBuilder } from '../builder.js';
import {
  iterateDocumentExports, planDocumentExports, type DocumentArtifact, type DocumentExportOptions,
  type SourceDocumentIdentity,
} from './document-exports.js';
import { svgEpsViewport, svgToEps, type EpsOptions, type EpsViewport } from './eps.js';

export interface EpsRenderResult {
  eps: string;
  width: number;
  height: number;
  units: EpsViewport['units'];
  mimeType: 'application/postscript';
  sourceDocument: SourceDocumentIdentity;
  artifact: DocumentArtifact;
}

type EpsDocumentOptions = Omit<DocumentExportOptions, 'format'> & EpsOptions;
const sourceDocument = (input: unknown) =>
  input instanceof GraphBuilder || input instanceof SequenceBuilder || input instanceof TimingBuilder ? input.build() : input;
const epsFormat = ({ text }: EpsOptions) => text === 'selectable' ? 'eps:text' : 'eps';

/** Adobe EPSF 3.0 §2 defines one drawing page per file. Use the shared
 * document planner for names and page selection before encoding each EPS. */
export async function* iterateEpsDocuments(input: unknown, options: EpsDocumentOptions = {}): AsyncGenerator<EpsRenderResult> {
  for await (const image of iterateDocumentExports(sourceDocument(input), { ...options, format: epsFormat(options) })) {
    const { width, height, units } = svgEpsViewport(image.svg);
    yield { eps: svgToEps(image.svg, options), width, height, units, mimeType: 'application/postscript',
      sourceDocument: image.sourceDocument, artifact: image.artifact };
  }
}

export async function renderEps(input: unknown, options: EpsDocumentOptions & { maxExports?: number } = {}): Promise<EpsRenderResult[]> {
  const plan = planDocumentExports(sourceDocument(input), { ...options, format: epsFormat(options) });
  const maximum = options.maxExports ?? 256;
  const count = options.page === undefined ? plan.count : 1;
  if (!Number.isSafeInteger(maximum) || maximum < 1) throw new RangeError('maxExports must be a positive safe integer.');
  if (count > maximum) throw new RangeError(
    `This EPS document set has ${count} exports, above maxExports ${maximum}. Increase maxExports, use iterateEpsDocuments or select one page/document.`,
  );
  const results: EpsRenderResult[] = [];
  for await (const page of iterateEpsDocuments(plan.documents, options)) results.push(page);
  return results;
}
