import { legacyWorkflowFamily } from './text-legacy-workflow.js';
import { outsideGraphNoteBodies } from './text-graph-notes.js';
import { outsideDocumentAnnotations } from './text-document-annotations.js';
import { isPageStyleDirective, outsidePageStyleBlocks } from './text-page-style.js';
import { isExportSizingDirective } from './text-export-size.js';
import { isMainframeDirective } from './text-mainframe.js';
import type { Diagnostic, SourceLocation } from './diagnostics.js';
import { structuralFamily, type StructuralTextFamily } from './text-structural.js';
import { opensClassifierMembers, sourceLines } from './text-source.js';
import { timingFamily, timingHeader } from './text-timing.js';
import { workflowFamily } from './text-workflow.js';
import { extractSubdiagrams } from './text-subdiagrams.js';
import { readAnonymousInterface } from './text-anonymous-interface.js';

interface SourcePage {
  source: string;
  family: StructuralTextFamily;
  start: SourceLocation;
}
type SplitPages = { pages: SourcePage[] } | { error: Diagnostic };
const wrapper = /^@(?:start|end)uml$/i;
const edition = /^uml\s+\d+\.\d+(?:\.\d+)?$/i;
const pageMarker = (value: string) => {
  const match = /^newpage(?:\s+(.*))?$/i.exec(value);
  return match !== null && !/^[-.:<>]/.test(match[1]?.trimStart() ?? '') && !readAnonymousInterface(value);
};

const location = (rows: readonly string[], index: number): SourceLocation =>
  ({ line: index + 1, column: rows[index]!.length - rows[index]!.trimStart().length + 1 });
const description = (family: StructuralTextFamily) =>
  family === 'deployment' || family === 'component' || family === 'use-case';

/** PlantUML Use Case, “Splitting diagrams” (https://plantuml.com/use-case-diagram).
 * Structural newpage opens a fresh drawing and keeps physical source rows.
 * Literal members remain with their owning classifier. Each page retains
 * its own IDs, with an inherited edition when that page omits a selector. */
export function splitStructuralPages(source: string): SplitPages | undefined {
  if (!/newpage/i.test(source)) return undefined;
  const rows = sourceLines(source);
  const extracted = extractSubdiagrams(source);
  if ('error' in extracted) return undefined;
  const outerRows = [...rows];
  // Page boundaries belong to the enclosing source. Mask child rows for
  // detection, then slice pages from their unchanged physical source.
  for (const child of [...extracted.children].reverse()) {
    const first = child.opening.line - 1, last = child.closing.line - 1;
    outerRows[first] = outerRows[first]!.slice(0, child.opening.column - 1) + `<diagram:${child.id}>` +
      outerRows[last]!.slice(child.closing.column + 1);
    for (let index = first + 1; index <= last; index++) outerRows[index] = '';
  }
  const detection = outsidePageStyleBlocks(outsideDocumentAnnotations(outsideGraphNoteBodies(outerRows)));
  if (legacyWorkflowFamily(detection, outerRows) || workflowFamily(detection) || timingFamily(detection, timingHeader) ||
      (!structuralFamily(detection) && timingFamily(detection))) return undefined;
  const boundaries: number[] = [];
  let members = false;
  for (const [index, raw] of detection.entries()) {
    const row = raw.trim();
    if (members) {
      if (row === '}') members = false;
      continue;
    }
    if (opensClassifierMembers(row)) members = true;
    else if (pageMarker(row)) boundaries.push(index);
  }
  if (!boundaries.length) return undefined;

  const bounds = [-1, ...boundaries, rows.length];
  const sections = bounds.slice(0, -1).map((start, index) => rows.slice(start + 1, bounds[index + 1]));
  const families = bounds.slice(0, -1).map((start, index) =>
    structuralFamily(detection.slice(start + 1, bounds[index + 1])));
  const first = families.find(family => family !== undefined);
  const structuralOnly = detection.every(row => {
    const text = row.trim();
    return !text || text.startsWith("'") || wrapper.test(text) || pageMarker(text) || edition.test(text) ||
      isExportSizingDirective(text) || isPageStyleDirective(text) || isMainframeDirective(text);
  });
  if (!first && !structuralOnly) return undefined;
  const error = (index: number, code: 'text-syntax' | 'text-unsupported', message: string, hint: string): SplitPages => ({
    error: { severity: 'error', code, path: '$', message, hint, location: location(rows, index) },
  });
  for (const index of boundaries) if (rows[index]!.trim().toLowerCase() !== 'newpage')
    return error(index, 'text-syntax', 'Structural newpage takes no title.',
      'Put title TEXT after a bare newpage, or use sequence newpage TEXT.');
  if (first === 'state') return error(boundaries[0]!, 'text-unsupported',
    'State source does not admit structural newpage.', 'Use separate @startuml envelopes for independent State diagrams.');
  if (boundaries.length >= 1000) return error(boundaries[999]!, 'text-unsupported',
    'Structural pages exceed the 1000-document collection budget.', 'Split this source into smaller collections.');

  const inheritedEdition = sections[0]!.findIndex(row => edition.test(row.trim()));
  const primary = first ?? 'class';
  const pages: SourcePage[] = [];
  for (const [index, section] of sections.entries()) {
    const before = bounds[index]!, after = bounds[index + 1]!;
    const firstStatement = section.findIndex(row => {
      const text = row.trim();
      return text && !text.startsWith("'") && !wrapper.test(text);
    });
    const start = firstStatement === -1 ? Math.max(0, before) : before + 1 + firstStatement;
    const family = families[index] ?? primary;
    if (family === 'state' || description(family) !== description(primary))
      return error(start, 'text-syntax', 'Structural pages keep the original reader dialect.',
        'Use a separate @startuml envelope to change between classifier and description syntax.');
    const addEdition = index > 0 && inheritedEdition !== -1 && !section.some(row => edition.test(row.trim()));
    const source = rows.map((row, rowIndex) => wrapper.test(row.trim()) ||
      (rowIndex > before && rowIndex < after) || (addEdition && rowIndex === inheritedEdition) ? row : '').join('\n');
    pages.push({ source, family, start: location(rows, start) });
  }
  return { pages };
}
