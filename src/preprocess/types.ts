import type { Diagnostic, SourceLocation, SourceSpan } from '../diagnostics.js';

export const includeBehaviors = ['documented', 'plantuml-1.2026.8'] as const;
export type IncludeBehavior = typeof includeBehaviors[number];

export interface IncludeRequest { target: string; from?: string; location: SourceLocation }
export interface IncludeSource { id: string; source: string }
export type IncludeResolver = (request: IncludeRequest) => IncludeSource | undefined;
export type AsyncIncludeResolver = (request: IncludeRequest) =>
  IncludeSource | undefined | PromiseLike<IncludeSource | undefined>;

export interface PreprocessLimits {
  steps: number;
  outputCharacters: number;
  inputCharacters: number;
  callDepth: number;
}

export type PreprocessValue = string | number | boolean | null | PreprocessValue[] | { [key: string]: PreprocessValue };

export interface PreprocessOptions {
  sourceName?: string;
  variables?: Readonly<Record<string, PreprocessValue>>;
  include?: IncludeResolver;
  includeBehavior?: IncludeBehavior;
  limits?: Partial<PreprocessLimits>;
}
export type AsyncPreprocessOptions = Omit<PreprocessOptions, 'include'> & { include?: AsyncIncludeResolver };

export interface ExpandedLine {
  raw: string;
  location: SourceLocation;
  columns: number[];
  trace: SourceLocation[];
  origins?: SourceSpan[];
}
export interface PreprocessLog { text: string; location: SourceLocation; kind?: 'memory-dump' }
export interface PreprocessedSource {
  source: string;
  lines: ExpandedLine[];
  sources: Record<string, string>;
  logs: PreprocessLog[];
  diagnostics: Diagnostic[];
}
export type PreprocessResult = { ok: true; value: PreprocessedSource } |
  { ok: false; diagnostics: Diagnostic[]; partial?: PreprocessedSource; logs?: PreprocessLog[] };
