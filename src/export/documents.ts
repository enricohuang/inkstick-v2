import { exportXmi, type XmiOptions, type XmiResult } from './xmi.js';
import { exportScxml, type ScxmlOptions, type ScxmlResult } from './scxml.js';
import {
  planDocumentExports, type DocumentArtifact, type DocumentExportOptions,
  type DocumentExportPlan, type SourceDocumentIdentity,
} from '../render/document-exports.js';

export type ScxmlDocumentOptions = Omit<DocumentExportOptions, 'format' | 'pages'> & ScxmlOptions;
export type ScxmlDocumentResult = ScxmlResult & {
  sourceDocument: SourceDocumentIdentity;
  artifact: DocumentArtifact;
};

/** Logical source pages select diagrams. Visual page layout never splits SCXML. */
function* scxmlPlan(plan: DocumentExportPlan, options: ScxmlOptions): Generator<ScxmlDocumentResult> {
  for (const { sourceDocument, artifact } of plan.descriptors()) {
    const result = exportScxml(plan.entry(sourceDocument.id).diagram, options);
    yield { ...result, sourceDocument, artifact };
  }
}

export async function* iterateScxmlDocuments(
  input: unknown, options: ScxmlDocumentOptions = {},
): AsyncGenerator<ScxmlDocumentResult> {
  yield* scxmlPlan(planDocumentExports(input, { ...options, format: 'scxml' }), options);
}

export async function exportScxmlDocuments(
  input: unknown, options: ScxmlDocumentOptions & { maxExports?: number } = {},
): Promise<ScxmlDocumentResult[]> {
  const plan = planDocumentExports(input, { ...options, format: 'scxml' });
  const maximum = options.maxExports ?? 256;
  const count = options.page === undefined ? plan.count : 1;
  if (!Number.isSafeInteger(maximum) || maximum < 1)
    throw new RangeError('maxExports must be a positive safe integer.');
  if (count > maximum) throw new RangeError(
    `SCXML has ${count} document outputs, above maxExports ${maximum}. Stream iterateScxmlDocuments or select a document.`,
  );
  return Array.from(scxmlPlan(plan, options));
}

export type XmiDocumentOptions = Omit<DocumentExportOptions, 'format' | 'pages'> & XmiOptions;
export type XmiDocumentResult = XmiResult & {
  sourceDocument: SourceDocumentIdentity;
  artifact: DocumentArtifact;
};

/** A semantic XMI document retains an independent identity space. */
function* xmiPlan(plan: DocumentExportPlan, options: XmiOptions): Generator<XmiDocumentResult> {
  for (const { sourceDocument, artifact } of plan.descriptors()) {
    const result = exportXmi(plan.entry(sourceDocument.id).diagram, options);
    yield { ...result, sourceDocument, artifact };
  }
}

export async function* iterateXmiDocuments(
  input: unknown, options: XmiDocumentOptions = {},
): AsyncGenerator<XmiDocumentResult> {
  yield* xmiPlan(planDocumentExports(input, { ...options, format: 'xmi' }), options);
}

export async function exportXmiDocuments(
  input: unknown, options: XmiDocumentOptions & { maxExports?: number } = {},
): Promise<XmiDocumentResult[]> {
  const plan = planDocumentExports(input, { ...options, format: 'xmi' });
  const maximum = options.maxExports ?? 256;
  const count = options.page === undefined ? plan.count : 1;
  if (!Number.isSafeInteger(maximum) || maximum < 1)
    throw new RangeError('maxExports must be a positive safe integer.');
  if (count > maximum) throw new RangeError(
    `XMI has ${count} document outputs, above maxExports ${maximum}. Stream iterateXmiDocuments or select a document.`,
  );
  return Array.from(xmiPlan(plan, options));
}
