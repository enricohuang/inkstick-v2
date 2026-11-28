import type { PreprocessedSource } from './preprocess/types.js';
import type { Diagnostic, SourceLocation, SourceLog } from './diagnostics.js';
import type { DiagramInput, DiagramType } from './model.js';

export type SourceMap = Record<string, SourceLocation>;
type AuthoredEdition<Input> = Input extends DiagramInput ? Omit<Input, 'umlVersion'> & { umlVersion?: string } : never;
export type TextDiagramInput = AuthoredEdition<DiagramInput>;
export type TextCompilation =
  | { ok: true; input: TextDiagramInput; sourceMap: SourceMap; diagnostics: Diagnostic[]; preprocessed?: PreprocessedSource; sourceStyleFamily: DiagramType }
  | { ok: false; diagnostics: Diagnostic[]; logs?: SourceLog[] };

export function sourceLines(source: string): string[] {
  return source.replace(/^\uFEFF/, '').split(/\r\n|\r|\n/);
}

export const opensClassifierMembers = (statement: string): boolean =>
  /^(?:abstract\s+)?(?:class|interface|enum|datatype|object)\s+.*\{[^}]*$/i.test(statement);

export function scopedReaderText(reader: string, offset: number, lineCount: number): string {
  const rows = sourceLines(reader);
  return '\n'.repeat(offset) + rows.join('\n') + '\n'.repeat(Math.max(0, lineCount - offset - rows.length));
}

export function sourceLocation(sourceMap: SourceMap, path: string): SourceLocation | undefined {
  let parent = path;
  while (parent.includes('.') && !sourceMap[parent]) {
    parent = parent.slice(0, parent.lastIndexOf('.'));
  }
  return sourceMap[parent] ?? sourceMap.$;
}
