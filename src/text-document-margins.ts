import type { SourceLocation } from './diagnostics.js';
import type { DocumentText } from './model.js';
import type { SourceMap } from './text-source.js';

const margin = /^(?:(left|center|right)\s+)?(header|footer)\s+(.+)$/id;

/** Inline alignment and captions follow PlantUML Common commands,
 * “Footer and header” (https://plantuml.com/commons). */
export function isDocumentMargin(statement: string): boolean {
  return margin.test(statement);
}

export function readDocumentMargin(statement: string, location: SourceLocation, sourceMap: SourceMap):
  { kind: 'header' | 'footer'; block: DocumentText } | undefined {
  const match = margin.exec(statement);
  if (!match) return undefined;
  const kind = match[2]!.toLowerCase() as 'header' | 'footer';
  const alignment = (match[1]?.toLowerCase() ?? 'center') as DocumentText['alignment'];
  sourceMap[kind] = location;
  sourceMap[kind + '.text'] = { ...location, column: location.column + match.indices![3]![0] };
  delete sourceMap[kind + '.alignment'];
  if (match[1]) sourceMap[kind + '.alignment'] = location;
  return { kind, block: { text: match[3]!.replace(/\\n/g, '\n'), alignment } };
}
