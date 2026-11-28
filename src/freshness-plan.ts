import type { DocumentSet } from './model.js';
import { DocumentExportPlan, hasAutomaticVisualPages, type DocumentExportOptions } from './render/document-exports.js';

/** Share the single-image default with CLI and supplied-image freshness tools. */
export function planFreshExports(documents: DocumentSet, options: DocumentExportOptions, collection: boolean): DocumentExportPlan {
  const mode = options.pages ?? 'auto';
  const whole = !collection && options.page === undefined && (
    mode === 'whole' || mode === 'auto' && !hasAutomaticVisualPages(documents.documents[0]?.diagram, options.format ?? 'svg'));
  return new DocumentExportPlan(documents, { ...options, pages: whole ? 'whole' : mode });
}
