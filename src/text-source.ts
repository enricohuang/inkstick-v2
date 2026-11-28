import type { Diagnostic, SourceLocation } from './diagnostics.js';
import type { GraphInput, GraphType, SequenceInput } from './model.js';

export type SourceMap = Record<string, SourceLocation>;
type AuthoredEdition<Input> = Omit<Input, 'umlVersion'> & { umlVersion?: string };
export type TextDiagramInput = AuthoredEdition<GraphInput> | AuthoredEdition<SequenceInput>;
export type TextCompilation =
  | { ok: true; input: TextDiagramInput; sourceMap: SourceMap; diagnostics: Diagnostic[]; sourceStyleFamily: GraphType | 'sequence' }
  | { ok: false; diagnostics: Diagnostic[] };

export function sourceLines(source: string): string[] {
  return source.replace(/^\uFEFF/, '').split(/\r\n|\r|\n/);
}

export function sourceLocation(sourceMap: SourceMap, path: string): SourceLocation | undefined {
  let parent = path;
  while (parent.includes('.') && !sourceMap[parent]) {
    parent = parent.slice(0, parent.lastIndexOf('.'));
  }
  return sourceMap[parent] ?? sourceMap.$;
}
