import { classifierNotations } from './classifier-notations.js';
import type { PreprocessedSource } from './preprocess/types.js';
import type { Diagnostic, SourceLocation, SourceLog } from './diagnostics.js';
import type { DiagramInput, DiagramType, Visibility } from './model.js';

export type SourceMap = Record<string, SourceLocation>;
type AuthoredDiagram<Input> = Input extends DiagramInput
  ? Omit<Input, 'umlVersion' | 'theme'> & { umlVersion?: string; theme?: string }
  : never;
export type TextDiagramInput = AuthoredDiagram<DiagramInput>;
export const sourceCommandOrigin = Symbol('sourceCommandOrigin');
export type TextCompilation = (
  | { ok: true; input: TextDiagramInput; sourceMap: SourceMap; diagnostics: Diagnostic[]; preprocessed?: PreprocessedSource; sourceStyleFamily: DiagramType; sourceActivityDialect?: 'legacy' | 'modern' }
  | { ok: false; diagnostics: Diagnostic[]; sourceMap?: SourceMap; logs?: SourceLog[]; preprocessed?: PreprocessedSource }
) & { [sourceCommandOrigin]?: true };

export function sourceLines(source: string): string[] {
  return source.replace(/^\uFEFF/, '').split(/\r\n|\r|\n/);
}

export function sourceIdentity(token: string): string {
  return token.startsWith('"') ? token.slice(1, -1).replace(/\\(["\\])/g, '$1') : token;
}

export const sequenceArrowToken = '-{1,2}>{1,2}|<{1,2}-{1,2}';

const visibilityBySymbol = new Map<string, Visibility>([
  ['+', 'public'], ['-', 'private'], ['#', 'protected'], ['~', 'package'],
]);
export const writtenVisibility = (symbol: string): Visibility | undefined => visibilityBySymbol.get(symbol);
export const classifierVisibilityPrefix = String.raw`(?:[+#~\-]\s*)?`;
// PlantUML Class “Defining visibility — Visibility for class”. A leading
// dash qualifies a classifier only when a declaration word follows it.
// Keep the same test for family selection and literal member bodies.
// https://plantuml.com/class-diagram#3644720244dd6c6a
const visibilityDeclaration = new RegExp(String.raw`^[+#~\-]\s*(?:abstract|class|interface|enum|datatype|circle|diamond|${classifierNotations.join('|')})(?=\s|$)`, 'i');
export function classifierVisibility(source: string): Visibility | undefined {
  return visibilityDeclaration.test(source) ? writtenVisibility(source[0]!) : undefined;
}
const classifierMemberOpener = new RegExp(String.raw`^${classifierVisibilityPrefix}(?:(?:abstract\s+)?class|abstract|interface|enum|datatype|object|${classifierNotations.join('|')})\s+.*\{[^}]*$`, 'i');
export const opensClassifierMembers = (statement: string): boolean => (!writtenVisibility(statement[0]!) || classifierVisibility(statement) !== undefined) &&
  classifierMemberOpener.test(statement);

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
