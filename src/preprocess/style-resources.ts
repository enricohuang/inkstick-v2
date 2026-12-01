import { opensSourceHeader, outsideDocumentAnnotations } from '../text-document-annotations.js';
import { outsideGraphNoteBodies } from '../text-graph-notes.js';
import { readMapHeader } from '../text-object-maps.js';
import { outsidePageStyleBlocks } from '../text-page-style.js';
import { isCompactSequenceMessage } from '../text-sequence.js';
import { isImplicitDashRelationship } from '../text-structural.js';
import { physicalLines } from './source.js';
import type { ExpandedLine, IncludeSource } from './types.js';

export const sourceStyleResource = /^[ \t]*(?:<style\s+file\s*=|skin[ \t]+)/im;
const externalStyleSource = /^<style\s+file\s*=/i;
const namedSkin = /^skin\s+([^/\\]+)$/i;
const styleReference = /^<style\s+file\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s"'<>]+))\s*>$/i;
const initialStyleSource = /^(?:<style>|skinparam(?:locked)?(?:\s|$))/i;
const rootDefaults = ['FontName', 'FontSize', 'FontStyle', 'FontColor', 'LineColor', 'BackgroundColor', 'LineThickness', 'HorizontalAlignment'];
export type StyleResourceRequest = { index: number; kind: 'file' | 'skin'; target: string | undefined };
export type SourceConstructor = (source: string) => number;

/** PlantUML Style Evolution, “Current Working Model”. A file command
 * replaces one source statement. Keep notes, classifier contents and
 * authored style bodies out of resource discovery.
 * https://plantuml.com/style-evolution */
export function scanStyleResources(rows: readonly ExpandedLine[]): { requests: StyleResourceRequest[]; initializes: number } {
  const raw = rows.map(row => row.raw);
  let initializes = Infinity;
  const visible = outsideDocumentAnnotations(outsideGraphNoteBodies(raw), false, (line, index) => {
    if (opensSourceHeader(line) || initialStyleSource.test(line)) initializes = Math.min(initializes, index + 1);
    const map = readMapHeader(line, rows[index]!.location);
    if (!map || !('mapBody' in map) || !map.mapBody) return;
    let closer = index + 1;
    while (closer < raw.length - 1 && raw[closer]!.trim() !== '}') closer++;
    return Math.min(closer, raw.length - 1);
  });
  const requests = outsidePageStyleBlocks(visible).flatMap<StyleResourceRequest>((row, index) => {
    const statement = row.trim();
    if (externalStyleSource.test(statement)) {
      initializes = Math.min(initializes, index + 1);
      const match = styleReference.exec(statement);
      return [{ index, kind: 'file', target: match?.[1] ?? match?.[2] ?? match?.[3] }];
    }
    const name = namedSkin.exec(statement)?.[1];
    if (!name || isCompactSequenceMessage(statement) || isImplicitDashRelationship(statement)) return [];
    return [{ index, kind: 'skin', target: name.trim() + '.skin' }];
  });
  return { requests, initializes };
}

export function missingSkinDefaults(source: string): string[] {
  const declarations = [...source.matchAll(/\broot\s*\{([^}]+)\}/gi)].map(match => match[1]).join('\n');
  return rootDefaults.filter(name => !new RegExp('(?:^|[;\\s])' + name + '(?:\\s*:\\s*|\\s+)', 'i').test(declarations));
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
