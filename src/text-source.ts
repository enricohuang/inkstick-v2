import { classifierNotations } from './classifier-notations.js';
import type { PreprocessedSource } from './preprocess/types.js';
import type { Diagnostic, SourceLocation, SourceLog } from './diagnostics.js';
import type { DiagramInput, DiagramType } from './model.js';

export type SourceMap = Record<string, SourceLocation>;
type AuthoredDiagram<Input> = Input extends DiagramInput
  ? Omit<Input, 'umlVersion' | 'theme'> & { umlVersion?: string; theme?: string }
  : never;
export type TextDiagramInput = AuthoredDiagram<DiagramInput>;
export const sourceCommandOrigin = Symbol('sourceCommandOrigin');
export type TextCompilation = (
  | { ok: true; input: TextDiagramInput; sourceMap: SourceMap; diagnostics: Diagnostic[]; preprocessed?: PreprocessedSource; sourceStyleFamily: DiagramType }
  | { ok: false; diagnostics: Diagnostic[]; sourceMap?: SourceMap; logs?: SourceLog[]; preprocessed?: PreprocessedSource }
) & { [sourceCommandOrigin]?: true };

export function sourceLines(source: string): string[] {
  return source.replace(/^\uFEFF/, '').split(/\r\n|\r|\n/);
}

export function sourceIdentity(token: string): string {
  return token.startsWith('"') ? token.slice(1, -1).replace(/\\(["\\])/g, '$1') : token;
}

export const sequenceArrowToken = '-{1,2}>{1,2}|<{1,2}-{1,2}';

const classifierMemberOpener = new RegExp(String.raw`^(?:abstract\s+)?(?:class|interface|enum|datatype|object|${classifierNotations.join('|')})\s+.*\{[^}]*$`, 'i');
export const opensClassifierMembers = (statement: string): boolean => classifierMemberOpener.test(statement);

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

/** Move indexed fields and display rows with the retained model items. */
export function reorderIndexedLocations(sourceMap: SourceMap, collection: string, order: readonly number[]): void {
  const prefix = collection + '.';
  const indexes = new Map(order.map((original, index) => [original, index]));
  const moved: SourceMap = {};
  for (const [path, location] of Object.entries(sourceMap)) {
    if (!path.startsWith(prefix)) continue;
    const slot = /^(\d+)(?=\.|$)/.exec(path.slice(prefix.length));
    if (!slot) continue;
    const index = indexes.get(Number(slot[1]));
    delete sourceMap[path];
    if (index !== undefined) moved[prefix + index + path.slice(prefix.length + slot[0].length)] = location;
  }
  Object.assign(sourceMap, moved);
}
