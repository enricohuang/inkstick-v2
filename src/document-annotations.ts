import type { DiagramInput } from './model.js';

/** Authored document text can occupy a sheet without a family drawing. */
export function hasDocumentAnnotations(diagram: Pick<DiagramInput, 'title' | 'header' | 'footer' | 'caption' | 'legend' | 'notices'>): boolean {
  return Boolean(diagram.title || diagram.header || diagram.footer || diagram.caption || diagram.legend || diagram.notices?.length);
}
