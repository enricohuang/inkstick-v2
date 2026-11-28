import type { Diagram } from './model.js';

/** Authored document text can occupy a sheet without a family drawing. */
export function hasDocumentAnnotations(diagram: Pick<Diagram, 'title' | 'header' | 'footer' | 'caption' | 'legend'>): boolean {
  return Boolean(diagram.title || diagram.header || diagram.footer || diagram.caption || diagram.legend);
}
