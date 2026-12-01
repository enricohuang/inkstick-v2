import { outsideDocumentAnnotations } from '../text-document-annotations.js';
import { outsideGraphNoteBodies } from '../text-graph-notes.js';
import { readMapHeader } from '../text-object-maps.js';
import { outsidePageStyleBlocks } from '../text-page-style.js';
import { physicalLines } from './source.js';
import type { ExpandedLine, IncludeSource } from './types.js';

export const externalStyleSource = /^[ \t]*<style\s+file\s*=/im;
const styleReference = /^<style\s+file\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s"'<>]+))\s*>$/i;

/** PlantUML Style Evolution, “Current Working Model”. A file command
 * replaces one source statement. Keep notes, classifier contents and
 * authored style bodies out of resource discovery.
 * https://plantuml.com/style-evolution */
export function styleResourceRows(rows: readonly ExpandedLine[]): string[] {
  const raw = rows.map(row => row.raw);
  return outsidePageStyleBlocks(outsideDocumentAnnotations(outsideGraphNoteBodies(raw), false, (line, index) => {
    const map = readMapHeader(line, rows[index]!.location);
    if (!map || !('mapBody' in map) || !map.mapBody) return;
    let closer = index + 1;
    while (closer < raw.length - 1 && raw[closer]!.trim() !== '}') closer++;
    return Math.min(closer, raw.length - 1);
  }));
}

export function styleResourceTarget(statement: string): string | undefined {
  const match = styleReference.exec(statement);
  return match?.[1] ?? match?.[2] ?? match?.[3];
}

export function styleResourceContents(resource: IncludeSource): ExpandedLine[] {
  const physical = physicalLines(resource.source, resource.id);
  const row = (raw: string, line: number, fixed = false): ExpandedLine => {
    const location = { file: resource.id, line, column: 1 };
    return { raw, location, trace: [], columns: Array.from({ length: raw.length }, (_, index) => fixed ? 1 : index + 1),
      origins: [{ offset: 0, length: raw.length, location, ...(fixed && { fixed }) }] };
  };
  return [row('<style>', 1, true), ...physical.map(({ raw, location }) =>
    row(/^\s*<\/?style>\s*$/i.test(raw) ? '' : raw, location.line)), row('</style>', physical.length, true)];
}
