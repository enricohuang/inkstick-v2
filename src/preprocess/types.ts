import type { Diagnostic, SourceLocation, SourceSpan, SourceLog } from '../diagnostics.js';
import type { CalendarOptions } from '../calendar.js';
import type { SourceLibrary } from './archive-library.js';
import type { AsyncLibraryResolver, LibraryResolver } from './library-resolvers.js';
import type { SourceValue } from './json-values.js';
import type { SourceDefinition } from './definitions.js';
import type { Fonts } from '../fonts.js';
import type { Images } from '../images.js';
import type { ImageResolver } from '../image-resources.js';
import type { SourceCatalog } from './catalog.js';

export const includeBehaviors = ['documented', 'plantuml-1.2026.8'] as const;
export type IncludeBehavior = typeof includeBehaviors[number];

export interface IncludeRequest { target: string; from?: string; location: SourceLocation }
export interface IncludeSource { id: string; source: string }
export type IncludeResolver = (request: IncludeRequest) => IncludeSource | undefined;
export type AsyncIncludeResolver = (request: IncludeRequest) =>
  IncludeSource | undefined | PromiseLike<IncludeSource | undefined>;
export interface LibraryRequest extends IncludeRequest { kind: 'library' }
export type SourceRequest = IncludeRequest | LibraryRequest;
export type SourceResource = IncludeSource | SourceLibrary;
export type SourceWork<T> = Generator<SourceRequest, T, SourceResource | undefined>;
export type ReadSourceResource = (target: string, required?: boolean) => SourceWork<IncludeSource | undefined>;
export interface SourceCallArgument {
  name?: string;
  read: (unquoted: boolean) => SourceWork<SourceValue>;
}
export type BoundSourceFunction = () => SourceWork<SourceValue>;
export interface SourceCallIssue { message: string; hint?: string }
export interface SourceEmission {
  kind: 'procedure' | 'macro';
  lines: ExpandedLine[];
}
export interface SourceResourceContext {
  file?: string;
  catalog?: Pick<SourceCatalog, 'themeNames' | 'standardLibraries'>;
  read: ReadSourceResource;
  hasFunction: (name: string) => boolean;
  setGlobal: (name: string, value: SourceValue) => void;
  hasUnquotedFunction: (name: string) => boolean;
  selectsSourceEmitter: (name: string, args: readonly { name?: string }[]) => boolean;
  bindSourceCall: (
    name: string, args: readonly SourceCallArgument[], at: number, emit: (source: SourceEmission) => void, emitterOnly?: boolean,
  ) => BoundSourceFunction | SourceCallIssue;
  bindIndirectProcedure?: (name: string, args: readonly SourceCallArgument[]) => BoundSourceFunction | SourceCallIssue;
  warnEmptyProcedure: (at: number) => void;
  warnMacroTail: (at: number) => void;
  expandArgument: (start: number, end: number) => SourceWork<string>;
  bindFunction: (name: string, args: readonly SourceCallArgument[], at: number, indirect?: boolean) =>
    BoundSourceFunction | SourceCallIssue;
}

export interface PreprocessLimits {
  steps: number;
  outputCharacters: number;
  inputCharacters: number;
  callDepth: number;
}

export type PreprocessValue = string | number | boolean | null | PreprocessValue[] | { [key: string]: PreprocessValue };
export interface PreprocessRuntimeOptions extends CalendarOptions {
  /** Epoch milliseconds sampled once per expansion when omitted. */
  now?: number;
  /** Independent seeded stream, reset at each source document. */
  seed?: number;
  /** Explicit strings, snapshotted before source expansion. */
  environment?: Readonly<Record<string, string>>;
  /** Version returned by the source frontend. */
  version?: string;
}

export interface PreprocessOptions {
  sourceName?: string;
  variables?: Readonly<Record<string, PreprocessValue>>;
  include?: IncludeResolver;
  library?: LibraryResolver;
  catalog?: SourceCatalog;
  definitions?: readonly SourceDefinition[];
  fonts?: Readonly<Fonts>;
  images?: Readonly<Images>;
  image?: ImageResolver;
  /** Ordered configuration fragments for each independent source program. */
  configurations?: readonly IncludeSource[];
  includeBehavior?: IncludeBehavior;
  /** Discover a passive plantuml.skin through the supplied resource capabilities. */
  implicitSkin?: boolean;
  limits?: Partial<PreprocessLimits>;
  runtime?: PreprocessRuntimeOptions;
}
export type AsyncPreprocessOptions = Omit<PreprocessOptions, 'include' | 'library'> & {
  include?: AsyncIncludeResolver;
  library?: AsyncLibraryResolver;
};

export interface ExpandedLine {
  raw: string;
  location: SourceLocation;
  columns: number[];
  trace: SourceLocation[];
  origins?: SourceSpan[];
}
export type PreprocessLog = SourceLog;
export interface PreprocessedSource {
  source: string;
  lines: ExpandedLine[];
  sources: Record<string, string>;
  logs: PreprocessLog[];
  diagnostics: Diagnostic[];
  svgOptionDirectives?: ExpandedLine[];
  handwrittenOptionDirectives?: ExpandedLine[];
}
export type PreprocessResult = { ok: true; value: PreprocessedSource } |
  { ok: false; diagnostics: Diagnostic[]; partial?: PreprocessedSource; logs?: PreprocessLog[] };
