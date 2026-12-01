import { sliceSourceSpans, sourceSpanLocation, withSourceContext, type Diagnostic, type SourceLocation } from '../diagnostics.js';
import { sourceLines } from '../text-source.js';
import { svgCaptionCommand } from '../text-svg-options.js';
import { handwrittenOptionCommand } from '../text-handwritten.js';
import { physicalLines, SourceReadError, type PhysicalLine, type ReaderLine } from './source.js';
import { scanCallArguments } from './call-arguments.js';
import { configurationDiagnostic, configurationLimits, configuredRows, snapshotConfigurations } from './configurations.js';
import { definitionKey, definitionRows, type SourceDefinition } from './definitions.js';
import { IncludeSelectionError, selectIncludedSource } from './includes.js';
import { expandSourceLine } from './expansion.js';
import { evaluateScalar, ExpressionFailure, sourceFunctionNames, truth } from './scalar-expression.js';
import { readProgram, type ProgramNode, type CallableDefinition } from './program.js';
import { PreprocessRuntime, runtimeBuiltinNames } from './runtime.js';
import { displayValue, type SourceValue } from './json-values.js';
import { VariableScope } from './variables.js';
import { webIncludeLimits } from './web.js';
import { ArchiveError, archiveLimits } from '../archive.js';
import { CatalogError, catalogLimits, combineSourceCatalogs, type SourceCatalog } from './catalog.js';
import { themeTarget } from './theme-target.js';
import { builtinThemeCatalog, builtinThemeNames } from './stock-themes.js';
import { bundledSkin, stockSkinNames } from './stock-skins.js';
import { maxFontFaceBytes, maxFontFacesPerFamily, maxFontFamilies, maxFontRegistryBytes } from '../fonts.js';
import type { SourceLibrary } from './archive-library.js';
import { LibrarySession } from './library-session.js';
import { maxLibraries, maxLibraryBytes } from './library-resolvers.js';
import { missingSkinDefaults, scanStyleResources, sourceStyleResource, styleResourceContents,
  type SourceConstructor } from './style-resources.js';
import { includeBehaviors, type AsyncPreprocessOptions, type IncludeSource,
  type IncludeRequest, type PreprocessedSource, type PreprocessLimits, type PreprocessOptions, type PreprocessResult,
  type ExpandedLine, type SourceCallArgument, type SourceEmission, type SourceResource, type SourceResourceContext, type SourceWork } from './types.js';

export { includeBehaviors } from './types.js';
export type {
  AsyncIncludeResolver, AsyncPreprocessOptions, ExpandedLine, IncludeBehavior, IncludeRequest,
  IncludeResolver, IncludeSource, PreprocessedSource, PreprocessLog, PreprocessOptions, PreprocessResult, PreprocessRuntimeOptions,
  PreprocessValue,
} from './types.js';

const syntaxHint = 'Use documented preprocessing expressions and balanced !if/!endif, !while/!endwhile, !foreach/!endfor and function/procedure blocks.';
const defaults: PreprocessLimits = { steps: 100_000, outputCharacters: 200_000, inputCharacters: 1_000_000, callDepth: 30 };
const maximum: PreprocessLimits = { steps: 1_000_000, outputCharacters: 200_000, inputCharacters: 4_000_000, callDepth: 100 };

export const preprocessingCapabilities = {
  includeBehaviors,
  catalogs: { option: 'catalog', themeNames: builtinThemeNames, directives: ['!theme NAME [from LOCATION]'], builtins: ['%get_all_theme', '%get_all_stdlib'],
    limits: catalogLimits, reference: 'docs/source-catalogs.md' },
  includes: ['include', 'includeurl', 'include_once', 'include_many', 'includesub'],
  moduleSelectors: ['wrapper ID', 'output name', 'zero-based index', 'named subpart'],
  control: ['if', 'elseif', 'else', 'ifdef', 'ifndef', 'while', 'foreach'],
  functions: {
    forms: ['!function ... !endfunction', 'inline !return'], arguments: ['positional', 'keyword', 'trailing defaults'],
    scope: 'independent local frame', final: 'per signature arity', unquoted: true, reference: 'docs/preprocess-functions.md',
  },
  procedures: {
    form: '!procedure ... !endprocedure', invocation: ['standalone source row', 'inline source emission', '%invoke_procedure'],
    reference: 'docs/preprocess-procedures.md',
  },
  legacyMacros: {
    forms: ['!define NAME(PARAMETERS) TEXT', '!definelong ... !enddefinelong'],
    reference: 'docs/preprocess-macros.md',
  },
  predicates: ['%true', '%false', '%not', '%variable_exists', '%boolval'],
  builtins: [...sourceFunctionNames, ...runtimeBuiltinNames],
  receipts: ['log', 'dump_memory', 'assert', 'svgTitle', 'svgDesc'],
  libraries: {
    directive: '!import PATH_OR_URL', formats: ['ZIP', 'JAR'], methods: ['stored', 'Deflate'],
    mcp: 'preprocess.archives: {name: paddedBase64}',
    resolvers: ['createArchiveLibrary', 'createMemoryLibraryResolver', 'createFileLibraryResolver', 'createWebLibraryResolver'],
    limits: { libraries: maxLibraries, totalBytes: maxLibraryBytes, ...archiveLimits },
    reference: 'docs/archive-libraries.md',
  },
  async: {
    apis: ['preprocessTextAsync', 'compileTextAsync', 'compileDocumentSetAsync'],
    resolver: 'createWebIncludeResolver', scope: 'SDK', limits: webIncludeLimits,
    reference: 'docs/preprocessing.md#use-http-modules-in-the-sdk',
  },
  limits: { defaults, maximum },
  configurations: {
    sdk: 'configurations: {id, source}[]', mcp: 'preprocess.configurations', limits: configurationLimits,
    resourceBase: 'root diagram', reference: 'docs/source-configurations.md',
  },
  fonts: {
    sdk: 'fonts', mcp: 'preprocess.fonts', cli: '--font NAME=PATH', formats: ['static TTF', 'OpenType CFF OTF'],
    limits: { families: maxFontFamilies, faceBytes: maxFontFaceBytes, totalBytes: maxFontRegistryBytes, facesPerFamily: maxFontFacesPerFamily },
    reference: 'docs/font-snapshots.md',
  },
  definitions: {
    directive: '!includedef NAME', sdk: 'SourceDefinition[]', scope: 'isolated caller values and callables',
    reference: 'docs/source-definition-receipts.md',
  },
  reference: 'docs/preprocessing.md',
} as const;

class PreprocessFailure extends Error {
  constructor(readonly diagnostic: Diagnostic) {
    super(diagnostic.message);
  }
}

class AsyncResolverRequired extends Error {}
class FunctionReturn {
  constructor(readonly value: SourceValue) {}
}
type CallResult = { kind: 'value'; value: SourceValue } | { kind: 'rows'; source: SourceEmission };

const firstToken = ({ raw, location, origins }: Pick<ExpandedLine, 'raw' | 'location' | 'origins'>): SourceLocation => {
  const leading = raw.length - raw.trimStart().length;
  return sourceSpanLocation(origins, leading) ?? { ...location, column: location.column + leading };
};

function failure(message: string, location: SourceLocation, expansionTrace: SourceLocation[],
  code = 'text-syntax', hint = syntaxHint): never {
  const trace = location.expansionTrace ?? expansionTrace;
  throw new PreprocessFailure({
    severity: 'error', path: '$', code, message, hint, location,
    ...(trace.length && { expansionTrace: trace }),
  });
}

function targetName(argument: string, pinned: boolean): string | undefined {
  if (pinned || !/^["']/.test(argument)) return argument;
  const closing = argument.indexOf(argument[0]!, 1);
  return closing < 0 ? undefined : argument.slice(1, closing) + argument.slice(closing + 1);
}

/** A message separator belongs outside quoted text and expression brackets. */
function assertionParts(input: string): { expression: string; detail?: string; detailOffset?: number } {
  let quote: string | undefined, depth = 0;
  for (let index = 0; index < input.length; index++) {
    const char = input[index]!;
    if (quote) {
      if (char === '\\') index++;
      else if (char === quote) quote = undefined;
    } else if (char === '"' || char === "'") {
      quote = char;
    } else if ('([{'.includes(char)) {
      depth++;
    } else if (')]}'.includes(char)) {
      depth--;
    } else if (char === ':' && depth === 0) {
      const tail = input.slice(index + 1), detail = tail.trim();
      return { expression: input.slice(0, index).trim(), detail, detailOffset: index + 1 + tail.length - tail.trimStart().length };
    }
  }
  return { expression: input };
}

/** PlantUML Preprocessing, “Including files”.
 * Includes expand in source order and carry the caller path separately.
 * The generator keeps sync and async resolvers on the same expansion path.
 * https://plantuml.com/preprocessing */
function* expand(
  source: string, options: AsyncPreprocessOptions, libraries: LibrarySession, selectedRows?: readonly PhysicalLine[],
  firstConstructor?: SourceConstructor,
): SourceWork<PreprocessResult> {
  const root: SourceLocation = { line: 1, column: 1, ...(options.sourceName && { file: options.sourceName }) };
  if (source.length > 200_000) return { ok: false, diagnostics: [withSourceContext({
    severity: 'error', path: '$', code: 'text-syntax', message: 'Text source exceeds 200000 characters.',
    hint: 'Split the source into reusable modules or reduce its size.', location: root,
  }, sourceLines(source.slice(0, 120)))] };

  const limits = { ...defaults, ...options.limits };
  const sources: Record<string, string> = Object.create(null);
  sources[options.sourceName ?? '<input>'] = source;
  let lines: PreprocessedSource['lines'] = [];
  const svgOptionDirectives: ExpandedLine[] = [];
  const handwrittenOptionDirectives: ExpandedLine[] = [];
  const diagnostics: Diagnostic[] = [];
  const logs: PreprocessedSource['logs'] = [];
  let variables: VariableScope;
  let functions = new Map<string, CallableDefinition[]>();
  let definitions = new Map<string, SourceDefinition>();
  let activeCallable: CallableDefinition | undefined;
  let runtime: PreprocessRuntime;
  let catalog: SourceCatalog = builtinThemeCatalog;
  let seen = new Set<string>();
  const configurationFiles = new Set<string>();
  const catalogSources = new Set<string>();
  const pinned = options.includeBehavior === 'plantuml-1.2026.8';
  let inputSize = source.length, outputSize = 0, logSize = 0, steps = 0;
  const locate = (diagnostic: Diagnostic) => withSourceContext(diagnostic,
    sourceLines(sources[diagnostic.location?.file ?? '<input>'] ?? source));
  const snapshot = (): PreprocessedSource => ({
    source: lines.map(line => line.raw).join('\n'), lines, sources, logs, diagnostics: diagnostics.map(locate),
    ...(svgOptionDirectives.length && { svgOptionDirectives }),
    ...(handwrittenOptionDirectives.length && { handwrittenOptionDirectives }),
  });

  function warn(code: string, message: string, hint: string, location: SourceLocation, trace: SourceLocation[]): void {
    if (diagnostics.length >= 1000)
      failure('Preprocessing warning budget exceeded.', location, trace, 'text-unsupported',
        'Correct repeated unresolved imports or reduce repeated compatibility fallbacks.');
    const frames = location.expansionTrace ?? trace;
    diagnostics.push({ severity: 'warning', path: '$', code, message, hint, location,
      ...(frames.length && { expansionTrace: frames }) });
  }

  const origin = (row: ReaderLine, offset: number) => sourceSpanLocation(row.origins, offset) ?? row.location;
  const tick = (row: ReaderLine, trace: SourceLocation[]) => {
    if (++steps > limits.steps)
      failure('Preprocessing instruction budget exceeded.', firstToken(row), trace, 'text-unsupported',
        'Reduce loops/recursion or pass an explicit larger bounded steps limit.');
  };
  const lookup = (name: string) => variables.get(name);
  // PlantUML Command line, “Configuration File”. Resolver search starts
  // beside the root diagram. Diagnostic locations still belong to the
  // physical configuration file, and ordinary includes keep their base.
  // https://plantuml.com/command-line
  const resourceBase = (file: string | undefined) =>
    file !== undefined && configurationFiles.has(file) ? options.sourceName : file;
  function resolverFailure(error: unknown, target: string, token: SourceLocation, trace: SourceLocation[]): never {
    if (error instanceof AsyncResolverRequired)
      return failure(error.message, token, trace, 'text-unsupported',
        'Use preprocessTextAsync, compileTextAsync or compileDocumentSetAsync with this resolver.');
    if (error instanceof ArchiveError || error instanceof CatalogError)
      return failure(error.message, token, trace, error.unsupported ? 'text-unsupported' : 'text-syntax', error.hint);
    if (error instanceof ExpressionFailure && error.limit)
      return failure(error.message, token, trace, 'text-unsupported', error.hint);
    return failure(`Cannot read resource ${target}: ${error instanceof Error ? error.message : String(error)}`,
      token, trace, 'text-syntax', 'Check the resource path, archive integrity or resolver.');
  }

  function* resolveResource(request: IncludeRequest): SourceWork<IncludeSource | undefined> {
    // An owning catalog or imported archive has first access to its
    // siblings. The remaining imports follow the explicit resolver.
    let imported = catalog.include(request);
    if (imported) catalogSources.add(imported.id);
    if (!imported) imported = libraries.ownedMember(request);
    if (!imported && options.include) imported = (yield request) as IncludeSource | undefined;
    return imported ?? libraries.importedMember(request);
  }

  function* readResource(target: string, row: ReaderLine, trace: SourceLocation[], required = false): SourceWork<IncludeSource | undefined> {
    const token = firstToken(row);
    const request = { target, from: resourceBase(row.location.file), location: row.location };
    const namespaced = /^(?:theme|stdlib):\/\/\//.test(target) || target.startsWith('<') ||
      catalogSources.has(row.location.file ?? '');
    let imported: IncludeSource | undefined;
    try {
      imported = yield* resolveResource(request);
    } catch (error) {
      return resolverFailure(error, target, token, trace);
    }
    if (!imported) {
      if (!options.include && !libraries.hasLibraries && !namespaced)
        return failure('This source requires an include resolver.', token, trace, 'text-unsupported',
          'Pass an include callback to the SDK, supply a source catalog, import a library, or use a local input file with the CLI.');
      if (required) return failure(`Include ${target} was not found.`, token, trace, 'text-syntax',
        'Provide the referenced module through a source catalog, include resolver or imported archive.');
      return;
    }
    if (typeof imported.id !== 'string' || !imported.id || typeof imported.source !== 'string')
      return failure('Include resolver returned an invalid source.', token, trace);
    if (imported.source.length > limits.inputCharacters)
      return failure('Included source exceeds its character budget.', token, trace, 'text-unsupported');
    return imported;
  }

  function* applySourceStyles(firstElement: SourceConstructor): SourceWork<void> {
    if (!options.implicitSkin && !lines.some(row => sourceStyleResource.test(row.raw))) return;
    const { requests, initializes } = scanStyleResources(lines);
    if (requests.length > 1000) {
      const row = lines[requests[1000]!.index]!;
      failure('Style resources exceed the 1000-reference budget.', firstToken(row), row.trace,
        'text-unsupported', 'Reduce external style references.');
    }
    // Source notation admits implicit constructors (including message
    // endpoints). Ask the family reader about those resolved elements,
    // with resource commands masked at their original physical indices.
    const hasNamed = requests.some(request => request.kind === 'skin');
    const commands = new Set(requests.map(request => request.index));
    const first = hasNamed ? Math.min(initializes, firstElement(lines.map((row, index) =>
      commands.has(index) ? '' : row.raw).join('\n'))) : initializes;
    let winner: typeof requests[number] | undefined;
    for (const request of requests) if (request.kind === 'skin' && request.index + 1 < first) winner = request;
    const replacements = new Map<number, ExpandedLine[]>();
    let insertion: ExpandedLine[] = [];
    let size = requests.reduce((total, request) => total - lines[request.index]!.raw.length - 1, outputSize);
    const explicit = options.implicitSkin && !winner
      ? [{ kind: 'skin' as const, target: 'plantuml.skin', index: -1 }, ...requests] : requests;
    for (const item of explicit) {
      const { kind, target, index } = item;
      const row = lines[index];
      const trace = row?.trace ?? [];
      const location = row ? firstToken(row) : root;
      if (!target) failure('Malformed external style reference. Write <style file="styles.css"> on its own line.',
        location, trace, 'text-syntax', 'Supply one quoted or unquoted style path and a closing >.');
      const request = { target, from: resourceBase(location.file ?? options.sourceName), location };
      let resource: IncludeSource | undefined;
      try {
        resource = yield* resolveResource(request);
        if (resource && (typeof resource.id !== 'string' || !resource.id || typeof resource.source !== 'string'))
          throw new Error('Style resolver returned an invalid source.');
      } catch (error) {
        return failure(`Cannot load style ${target}: ${error instanceof Error ? error.message : String(error)}`,
          location, trace, 'text-unsupported', 'Provide the resource through the configured include resolver, catalog or imported library.');
      }
      const implicit = index < 0;
      const bundled = !resource && !implicit && kind === 'skin' ? bundledSkin(target.slice(0, -5)) : undefined;
      resource ??= bundled;
      if (!resource) {
        if (implicit) continue;
        failure(`Style ${target} was not found.`, location, trace,
          kind === 'skin' || options.include || options.catalog || libraries.hasLibraries ? 'text-syntax' : 'text-unsupported',
          target === 'strictuml.skin' ? 'Use skinparam style strictuml for strict UML notation, or provide a complete local strictuml.skin.'
            : kind === 'skin' ? `Built-in skins: ${stockSkinNames.join(', ')}. Names are case-sensitive. Supply custom skins through an include resolver.`
            : 'Provide the stylesheet through a source catalog, include resolver or imported archive.');
      }
      if (!Object.hasOwn(sources, resource.id)) inputSize += resource.source.length;
      if (inputSize > limits.inputCharacters) failure('Style resources exceed the input character budget.', location, trace,
        'text-unsupported', 'Reduce styles or raise limits.inputCharacters.');
      sources[resource.id] = resource.source;
      if (!resource.source.trim()) failure('An external stylesheet cannot be empty.', location, trace,
        'text-syntax', 'Supply CSS selector declarations or remove the reference.');
      // CSS is passive. Feed newly loaded rows straight to the style
      // reader, preserving physical origins and skipping source execution.
      const illegal = physicalLines(resource.source, resource.id).find(line =>
        /^\s*(?:!|@(?:start|end)uml\b)/i.test(line.raw) || kind === 'skin' && /^\s*<\/?style\b/i.test(line.raw));
      if (illegal) failure('A style file must contain raw CSS declarations.', illegal.location, [],
        'text-syntax', 'Remove diagram wrappers and preprocessing directives. Supply variables through CSS --name declarations.');
      if (kind === 'skin' && !bundled) {
        const missing = missingSkinDefaults(resource.source);
        if (missing.length) failure(`A named skin needs complete root defaults: missing ${missing.join(', ')}.`, location, trace,
          'text-syntax', 'Define these root properties, or load a partial stylesheet with <style file="...">.');
      }
      if (implicit || kind === 'file' || item === winner) {
        const incoming = styleResourceContents(resource);
        size += incoming.reduce((total, row) => total + row.raw.length + 1, 0);
        if (size > limits.outputCharacters + 1) failure('Expanded styles exceed the output character budget.', root, [],
          'text-unsupported', 'Reduce styles or raise limits.outputCharacters.');
        if (implicit) insertion = incoming;
        else replacements.set(index, incoming);
      } else {
        replacements.set(index, []);
        if (index + 1 >= first)
          warn('source-skin-after-style', 'This skin is validated but has no effect because styling has already started.',
            'Put the skin declaration before skinparam, style blocks, headers and diagram elements.', location, trace);
      }
    }
    if (!insertion.length && !replacements.size) return;
    const position = lines.findIndex(row => /^\s*@startuml(?:\s|$)/i.test(row.raw)) + 1;
    const output: ExpandedLine[] = [];
    const append = (rows: readonly ExpandedLine[]) => {
      for (const row of rows) output.push(row);
    };
    for (let index = 0; index <= lines.length; index++) {
      if (index === position) append(insertion);
      if (index < lines.length) append(replacements.get(index) ?? [lines[index]!]);
    }
    lines = output;
  }

  function* expandModule(
    module: IncludeSource, token: SourceLocation, trace: SourceLocation[], output: ExpandedLine[],
    selector?: string, mode = 'include_many',
  ): SourceWork<void> {
    const { id, source } = module;
    const identity = id + '!' + (selector ?? '');
    if (mode === 'include_once' && seen.has(identity)) {
      if (!pinned) return failure(`Include ${id} was already included.`, token, trace, 'text-syntax',
        'Use !include_many for repetition, or guard module definitions with !if %not(%variable_exists("$module_loaded")).');
      warn('text-include-compatibility', 'The pinned release repeats this !include_once import.',
        'Use documented include behavior for duplicate rejection, !include_many for explicit repetition, or a module header guard.',
        token, trace);
    }
    if (trace.length >= limits.callDepth)
      return failure(`Include/call depth exceeded at ${id}; possible include cycle.`, token, trace, 'text-unsupported',
        'Use module header guards or remove unconditional recursion.');
    seen.add(identity);
    sources[id] = source;
    inputSize += source.length;
    if (inputSize > limits.inputCharacters)
      return failure('Included sources exceed their character budget.', token, trace, 'text-unsupported');
    const includeTrace = [...trace, token];
    let selected: ReturnType<typeof selectIncludedSource>;
    try {
      selected = selectIncludedSource(physicalLines(source, id, true), selector, mode === 'includesub', pinned,
        /^https?:\/\//i.test(id) || libraries.owns(id) || catalogSources.has(id));
    } catch (error) {
      if (error instanceof SourceReadError)
        return failure(error.message, error.location, includeTrace, 'text-syntax', error.hint);
      if (!(error instanceof IncludeSelectionError)) throw error;
      return failure(error.message, token, trace, 'text-syntax',
        'Check the module wrapper IDs or zero-based block number; !includesub requires an existing case-sensitive !startsub NAME section.');
    }
    if (selected.ignoredSelector) warn('text-include-compatibility',
      'The pinned release ignores this diagram selector and imports the first body (or the entire fragment).',
      'Use documented include behavior for named/zero-based selection; !includesub remains an explicit section selector in both behaviors.',
      token, trace);
    if (selected.unclosed) warn('text-include-unclosed', 'This imported source envelope ends at EOF without a closer.',
      'Add a matching end marker in the included file. EOF imports are accepted by the pinned release.', selected.unclosed, includeTrace);
    yield* visit(selected.rows, includeTrace, output);
  }

  /** PlantUML Preprocessing, “Building custom library”. Import adds an
   * ordered search capability. The normal include interpreter reads members
   * only when a later source row names them. https://plantuml.com/preprocessing */
  function* importLibrary(argument: string, row: ReaderLine, trace: SourceLocation[]): SourceWork<void> {
    const token = firstToken(row);
    let target = argument;
    if (!pinned && /^["']/.test(target)) {
      const end = target.indexOf(target[0]!, 1);
      if (end < 0) return failure('Unclosed archive path.', token, trace);
      if (target.slice(end + 1).trim()) return failure('Unexpected text after the archive path.', token, trace);
      target = target.slice(1, end);
    }
    if (!target) return failure('Missing archive path after !import.', token, trace);

    let library: SourceLibrary | undefined;
    try {
      library = (yield { kind: 'library', target, from: resourceBase(row.location.file), location: row.location }) as SourceLibrary | undefined;
    } catch (error) {
      return resolverFailure(error, target, token, trace);
    }
    if (!library) return failure(`Imported archive ${target} was not found.`, token, trace, 'text-syntax',
      'Supply an existing ZIP/JAR through the library resolver.');
    const { id, bytes, include } = library;
    if (typeof id !== 'string' || !id || id.length > archiveLimits.nameCharacters || id.includes('\0') ||
        typeof include !== 'function' || (bytes !== undefined && (!Number.isSafeInteger(bytes) || bytes < 0)))
      return failure('Library resolver returned an invalid library.', token, trace);
    try {
      libraries.add(library);
    } catch (error) {
      return resolverFailure(error, target, token, trace);
    }
  }

  /** PlantUML Preprocessing, “Return function” and “Local variables”.
   * The interpreter suspends at a resource lookup even inside a call. Keep
   * the active frame and return to its exact caller after completion.
   * https://plantuml.com/preprocessing */
  function* invoke(
    definition: CallableDefinition, bound: readonly (SourceCallArgument | undefined)[], row: ReaderLine, trace: SourceLocation[], at: number,
  ): SourceWork<CallResult> {
    tick(row, trace);
    const caller = origin(row, at);
    if (trace.length >= limits.callDepth)
      return failure('Preprocessing call depth exceeded.', caller, trace, 'text-unsupported',
        'Remove recursive call cycles or reduce call depth.');
    const callTrace = [...trace, caller];
    const callingScope = variables;
    const callingCallable = activeCallable;
    const frame = callingScope.frame();
    try {
      // Bind in declaration order. An explicit argument reads the caller's
      // frame. A default reads the globals and already bound parameters.
      for (const [index, parameter] of definition.parameters.entries()) {
        const argument = bound[index];
        let value: SourceValue;
        if (argument) {
          variables = callingScope;
          activeCallable = callingCallable;
          value = yield* argument.read(definition.unquoted);
        } else {
          variables = frame;
          activeCallable = definition;
          const { expression, offset } = parameter.default!;
          value = yield* evaluate(definition.row, expression, offset, callTrace);
        }
        frame.set(parameter.name, value, 'local');
      }
      variables = frame;
      activeCallable = definition;
      const output: ExpandedLine[] = [];
      yield* execute(definition.body, callTrace, output);
      if (definition.kind !== 'function') return { kind: 'rows', source: { kind: definition.kind, lines: output } };
    } catch (error) {
      if (error instanceof FunctionReturn) return { kind: 'value', value: error.value };
      throw error;
    } finally {
      variables = callingScope;
      activeCallable = callingCallable;
    }
    return failure(`Function ${definition.name} reached its end without !return.`, firstToken(definition.row), callTrace);
  }

  function bindCallable<T extends { name?: string }>(name: string, args: readonly T[]) {
    const positional = args.filter(argument => argument.name === undefined);
    const keywords = new Map(args.flatMap(argument => argument.name === undefined ? [] : [[argument.name, argument] as const]));
    const definition = functions.get(name)?.find(candidate =>
      args.length <= candidate.parameters.length &&
      candidate.parameters.every((parameter, index) => index < positional.length || keywords.has(parameter.name) || parameter.default) &&
      [...keywords.keys()].every(keyword => candidate.parameters.some(parameter => parameter.name === keyword)));
    if (!definition) return `No matching ${name} signature for these arguments.`;
    if (positional.length + keywords.size !== args.length || args.slice(0, positional.length).some(argument => argument.name !== undefined))
      return 'Duplicate keyword or positional argument after a keyword.';
    const duplicate = definition.parameters.slice(0, positional.length).find(parameter => keywords.has(parameter.name));
    if (duplicate) return `Argument ${duplicate.name} is supplied twice.`;
    const bound = definition.parameters.map((parameter, index) => positional[index] ?? keywords.get(parameter.name));
    return { definition, bound };
  }

  function bindSourceCall(
    name: string, args: readonly SourceCallArgument[], row: ReaderLine, trace: SourceLocation[], at: number,
    emit: (source: SourceEmission) => void, emitterOnly = false,
  ) {
    const match = bindCallable(name, args);
    if (typeof match === 'string') return { message: match };
    if (emitterOnly && match.definition.kind === 'function')
      return { message: '%invoke_procedure requires a source-emitting procedure.', hint: 'Use %call_user_func for a return function.' };
    return function* () {
      const returning = activeCallable?.kind === 'function';
      const result = yield* invoke(match.definition, match.bound, row, trace, at);
      if (result.kind === 'value') return result.value;
      if (returning && result.source.lines.length)
        return failure('Return functions cannot emit diagram text.', origin(row, at), trace, 'text-syntax',
          'Use a procedure for generated source; return an expression from !function.');
      emit(result.source);
      return '';
    };
  }

  const resourceContext = (row: ReaderLine, trace: SourceLocation[], start = 0): SourceResourceContext => ({
    file: resourceBase(row.location.file),
    catalog,
    read: (target, required) => readResource(target, row, trace, required),
    hasFunction: name => functions.has(name),
    setGlobal: (name, value) => variables.set(name, value, 'global'),
    hasUnquotedFunction: name => functions.get(name)?.some(definition => definition.unquoted) ?? false,
    selectsSourceEmitter(name, args) {
      if (!functions.get(name)?.some(definition => definition.kind !== 'function')) return false;
      const match = bindCallable(name, args);
      return typeof match !== 'string' && match.definition.kind !== 'function';
    },
    bindSourceCall: (name, args, at, emit, emitterOnly) => bindSourceCall(name, args, row, trace, start + at, emit, emitterOnly),
    warnEmptyProcedure: at => warn('preprocess-inline-empty',
      'This inline procedure emits no rows; Inkstick preserves the surrounding text rather than the pinned native stream-reordering defect.',
      'Keep side-effect-only procedure calls on their own line for portable source.', origin(row, start + at), trace),
    warnMacroTail: at => warn('preprocess-inline-macro-tail',
      'A multiline legacy macro discards the remainder of its caller line.',
      'Put following source on a separate line, or use a modern procedure.', origin(row, start + at), trace),
    *expandArgument(from, to) {
      try {
        const expanded = yield* interpolate(row, start + from, trace, start + to);
        return expanded.map(line => line.raw).join('\n');
      } catch (error) {
        if (!(error instanceof ExpressionFailure)) throw error;
        // Interpolation has moved the error to the full row. Locate it here
        // before the enclosing expression applies its own origin offset.
        return failure(error.message, origin(row, error.offset), trace,
          error.limit ? 'text-unsupported' : 'text-syntax', error.hint);
      }
    },
    bindFunction(name, args, at, indirect) {
      const match = bindCallable(name, args);
      if (typeof match === 'string') return { message: match };
      if (match.definition.kind !== 'function') {
        return indirect
          ? { message: '%call_user_func requires a return function.', hint: 'Use %invoke_procedure for source-emitting procedures.' }
          : { message: 'Text-emitting procedures and macros cannot be expression values.',
              hint: 'Invoke them in source text; use !function with !return for an expression value.' };
      }
      return function* () {
        const result = yield* invoke(match.definition, match.bound, row, trace, start + at);
        return (result as Extract<CallResult, { kind: 'value' }>).value;
      };
    },
  });

  function* interpolate(row: ReaderLine, start: number, trace: SourceLocation[], end = row.raw.length) {
    try {
      return yield* expandSourceLine(
        { raw: row.raw.slice(start, end), location: origin(row, start), origins: sliceSourceSpans(row.origins, start, end) },
        trace, lookup, limits.outputCharacters, () => tick(row, trace), runtime, resourceContext(row, trace, start),
      );
    } catch (error) {
      if (!(error instanceof ExpressionFailure)) throw error;
      throw new ExpressionFailure(error.message, start + error.offset, error.limit, error.hint);
    }
  }

  function* evaluate(row: ReaderLine, text: string, offset: number, trace: SourceLocation[], definedOnly = false) {
    try {
      const defined = (name: string) => lookup(name) !== undefined;
      return yield* evaluateScalar(text, definedOnly ? name => Number(defined(name) || functions.has(name)) : lookup,
        () => tick(row, trace), runtime, resourceContext(row, trace, offset), defined);
    } catch (error) {
      if (!(error instanceof ExpressionFailure)) throw error;
      return failure(error.message, origin(row, offset + error.offset), trace,
        error.limit ? 'text-unsupported' : 'text-syntax', error.hint);
    }
  }

  const expressionStart = (row: ReaderLine, expression: string) =>
    expression ? row.raw.lastIndexOf(expression) : row.raw.trimEnd().length;

  function recordLog(text: string, token: SourceLocation, trace: SourceLocation[], kind?: 'memory-dump'): void {
    const available = limits.outputCharacters - logSize;
    if (text.length + 1 > available) {
      const variableLines = kind && text.indexOf('\n');
      const hint = typeof variableLines === 'number' && variableLines >= 0 && variableLines + 1 <= available
        ? 'Reduce variable data or memory-dump frequency.' : syntaxHint;
      failure('Preprocessing logs exceed their character budget.', token, trace, 'text-unsupported', hint);
    }
    logSize += text.length + 1;
    logs.push({ ...(kind && { kind }), text, location: token });
  }

  function emitRows(expanded: readonly ExpandedLine[], output: ExpandedLine[]): void {
    for (const line of expanded) {
      outputSize += line.raw.length + 1;
      if (outputSize > limits.outputCharacters) {
        const { expansionTrace: _trace, ...physical } = line.location;
        failure('Expanded source exceeds its character budget.', physical, line.trace, 'text-unsupported');
      }
      output.push(line);
    }
  }

  /** PlantUML Preprocessing, “Procedure”. A whole-row call emits
   * rows from the definition. Run the shared expression reader for the
   * arguments so the procedure itself is evaluated once.
   * https://plantuml.com/preprocessing */
  function* standaloneCall(row: ReaderLine, start: number, trace: SourceLocation[], output: ExpandedLine[]): SourceWork<boolean> {
    const prefix = /^([\$%]?[A-Za-z_]\w*)\(/.exec(row.raw.slice(start));
    const name = prefix?.[1];
    const indirectProcedure = name === '%invoke_procedure';
    if (!name || (!indirectProcedure && !functions.get(name)?.some(definition => definition.kind !== 'function'))) return false;
    const written = scanCallArguments(row.raw, start + prefix[0].length - 1);
    if (row.raw.slice(written.end).trim()) return false;

    const context = resourceContext(row, trace, start);
    const bindExpression = context.bindFunction;
    let generated: ExpandedLine[] | undefined;
    const collect = (source: SourceEmission) => { generated = source.lines; };
    if (indirectProcedure)
      context.bindIndirectProcedure = (target, args) => context.bindSourceCall(target, args, 0, collect, true);
    context.bindFunction = (target, args, at, indirect) => {
      if (target !== name || at !== 0 || indirect) return bindExpression(target, args, at, indirect);
      return context.bindSourceCall(target, args, at, collect);
    };

    let value: SourceValue;
    try {
      value = yield* evaluateScalar(row.raw.slice(start).trimEnd(), lookup, () => tick(row, trace), runtime, context);
    } catch (error) {
      if (!(error instanceof ExpressionFailure)) throw error;
      throw new ExpressionFailure(error.message, start + error.offset, error.limit, error.hint);
    }
    if (generated) {
      emitRows(generated, output);
    } else if (displayValue(value).length) {
      const raw = displayValue(value);
      const location = origin(row, start);
      emitRows([{ raw, location, trace, columns: Array.from({ length: raw.length }, () => location.column),
        origins: [{ offset: 0, length: raw.length, location, fixed: true }] }], output);
    }
    return true;
  }

  function registerCallable(node: CallableDefinition, trace: SourceLocation[]): void {
    if (!functions.has(node.name) && functions.size >= 1000)
      return failure('Callable registry exceeds 1000 names.', firstToken(node.row), trace, 'text-unsupported');
    const signatures = functions.get(node.name) ?? [];
    const previous = signatures.findIndex(signature => signature.parameters.length === node.parameters.length);
    // PlantUML MIT 1.2026.8, observed with -preproc. Final protects
    // this arity while overloads with other parameter counts remain available.
    // https://github.com/plantuml/plantuml/releases/tag/v1.2026.8
    if (signatures[previous]?.final)
      return failure(`Final function ${node.name} cannot be redefined.`, firstToken(node.row), trace);
    if (previous === -1) {
      signatures.push(node);
      // Broad signatures with defaults follow exact shorter overloads.
      signatures.sort((left, right) => left.parameters.length - right.parameters.length);
    } else {
      signatures[previous] = node;
    }
    functions.set(node.name, signatures);
  }

  function* emitAuthoredLine(row: ReaderLine, text: string, start: number, trace: SourceLocation[], output: ExpandedLine[]) {
    try {
      if (yield* standaloneCall(row, start, trace, output)) return;
      if (activeCallable?.kind === 'function') {
        if (text && !text.startsWith('//'))
          return failure('Return functions cannot emit diagram text.', firstToken(row), []);
        return;
      }
      const expanded = yield* expandSourceLine(row, trace, lookup, limits.outputCharacters, () => tick(row, trace),
        runtime, resourceContext(row, trace));
      emitRows(expanded, output);
    } catch (error) {
      if (!(error instanceof ExpressionFailure)) throw error;
      return failure(error.message, origin(row, error.offset), trace,
        error.limit ? 'text-unsupported' : 'text-syntax', error.hint);
    }
  }

  function registerDefinitions(): void {
    let size = 0;
    let contexts = 0;
    for (const definition of options.definitions ?? []) {
      if (typeof definition.id !== 'string' || !Array.isArray(definition.body) ||
          definition.body.some(row => typeof row?.raw !== 'string' || !row.location))
        return failure('Invalid source definition.', root, []);
      size += definition.id.length + definition.body.reduce((sum, row) => sum + row.raw.length + 1, 0);
      for (const [file, text] of Object.entries(definition.sources ?? {})) {
        if (!file || file.length > 8000 || file.includes('\0') || typeof text !== 'string')
          return failure('Invalid source definition context.', root, []);
        if (Object.hasOwn(sources, file)) continue;
        if (++contexts > 1000)
          return failure('Source definition contexts exceed 1000 files.', root, [], 'text-unsupported',
            'Reduce retained module contexts or split the source file.');
        size += file.length + text.length;
        sources[file] = text;
      }
      if (size > limits.inputCharacters || definitions.size >= 1000)
        return failure('Source definition registry exceeds its bounded input/entry budget.', root, [], 'text-unsupported');
      const key = definitionKey(definition.id);
      if (!definitions.has(key)) definitions.set(key, { ...definition, body: structuredClone(definition.body) });
    }
  }

  /** PlantUML Sources, “Include with definition identifier”. Re-read stored
   * rows with inherited values and callables. Isolate writes and the
   * definition registry, while charging the caller's execution budgets.
   * https://plantuml.com/sources */
  function* includeDefinition(target: string, row: ReaderLine, trace: SourceLocation[], output: ExpandedLine[]): SourceWork<void> {
    const token = firstToken(row);
    const definition = definitions.get(definitionKey(target));
    if (!definition) {
      warn('text-definition-noop', `No preceding source definition matches ${JSON.stringify(target)}; this import emits no text.`,
        'Declare @startdef(id=NAME) at the beginning of its line before this document. Named, decorated or indented definition headers are receipts only. Definitions are unavailable inside an imported definition.',
        token, trace);
      return;
    }
    if (definition.incomplete)
      return failure('The referenced definition did not emit its closing envelope.', token, trace, 'text-syntax',
        'Add explicit !endif statements inside the definition so preprocessing retains its @enddef marker.');
    if (trace.length >= limits.callDepth)
      return failure('Source definition/include/call depth exceeded.', token, trace, 'text-unsupported',
        'Reduce nested calls or raise the bounded callDepth limit.');
    inputSize += definition.body.reduce((length, body) => length + body.raw.length + 1, 0);
    if (inputSize > limits.inputCharacters)
      return failure('Source definition imports exceed their input character budget.', token, trace, 'text-unsupported',
        'Reduce repeated imports or raise the bounded inputCharacters limit.');

    const inherited = { variables, functions, definitions, seen, activeCallable };
    try {
      variables = variables.forDefinition();
      functions = new Map(Array.from(functions, ([name, values]) => [name, values.slice()]));
      definitions = new Map();
      seen = new Set();
      activeCallable = undefined;
      const callTrace = [...trace, token];
      yield* visit(definitionRows(definition.body, callTrace), callTrace, output);
    } finally {
      ({ variables, functions, definitions, seen, activeCallable } = inherited);
    }
  }

  function* visit(rows: readonly PhysicalLine[], trace: SourceLocation[], output = lines): SourceWork<void> {
    const { nodes, error } = readProgram(rows);
    yield* execute(nodes, trace, output);
    if (error) {
      const hint = error.hint ?? (error.message.includes('block comment')
        ? "Close the physical block comment with '/ before continuing source." : syntaxHint);
      failure(error.message, error.location, trace,
        error.limited ? 'text-unsupported' : 'text-syntax', hint);
    }
  }

  function* execute(nodes: ProgramNode[], trace: SourceLocation[], output: ExpandedLine[]): SourceWork<void> {
    for (const node of nodes) {
      const { row } = node, token = firstToken(row);
      tick(row, trace);
      if (node.kind === 'function' || node.kind === 'procedure' || node.kind === 'macro') {
        registerCallable(node, trace);
        continue;
      }
      if (node.kind === 'literal') {
        yield* emitAuthoredLine(row, row.raw.trim(), row.raw.length - row.raw.trimStart().length, trace, output);
        continue;
      }
      if (node.kind === 'conditional') {
        if (node.implicit) warn('text-if-end', 'The diagram envelope closes this preprocessing conditional implicitly.',
          'Add !endif before @enduml for an explicit balanced block.', token, trace);
        for (const branch of node.branches) {
          const { expression, mode, row: header } = branch;
          const selected = !expression || (truth(yield* evaluate(header, expression, expressionStart(header, expression), trace,
            mode === 'ifdef' || mode === 'ifndef')) !== (mode === 'ifndef'));
          if (selected) {
            yield* execute(branch.body, trace, output);
            break;
          }
        }
        continue;
      }
      if (node.kind === 'while') {
        const start = expressionStart(row, node.expression);
        while (truth(yield* evaluate(row, node.expression, start, trace))) {
          tick(row, trace);
          yield* execute(node.body, trace, output);
        }
        continue;
      }
      if (node.kind === 'foreach') {
        const values = yield* evaluate(row, node.expression, expressionStart(row, node.expression), trace);
        if (!Array.isArray(values)) failure('!foreach requires a JSON array.', token, trace);
        for (const value of values) {
          try {
            variables.set(node.name, value);
          } catch (error) {
            if (!(error instanceof ExpressionFailure)) throw error;
            failure(error.message, token, trace, error.limit ? 'text-unsupported' : 'text-syntax', error.hint);
          }
          yield* execute(node.body, trace, output);
        }
        continue;
      }
      const trimmed = row.raw.trim();
      const start = row.raw.length - row.raw.trimStart().length;
      const assignment = /^!\s*(?:(global|local)\s+)?(\$?[A-Za-z_]\w*)\s*(\?=|=)(?!=)\s*(.*)$/ds.exec(trimmed);
      const macro = /^!define\s+(\$?[A-Za-z_]\w*)\(/.exec(trimmed);
      const definition = /^!define\s+(\$?[A-Za-z_]\w*)(?![\w(])(.*)$/d.exec(trimmed);
      const undefine = /^!undef\s+(\$?[A-Za-z_]\w*)$/.exec(trimmed);
      const log = /^!log(?![A-Za-z0-9_])\s*(.*)$/d.exec(trimmed);
      const dump = /^!dump_memory(?![A-Za-z0-9_])\s*(.*)$/.exec(trimmed);
      const assertion = /^!assert(?![A-Za-z0-9_])\s*(.*)$/d.exec(trimmed);
      const exact = /^!(log|assert|dump_memory)(?![A-Za-z0-9_])/i.exec(trimmed)?.[1];
      if (exact && exact !== exact.toLowerCase() && !(assignment && exact.toLowerCase() === 'dump_memory'))
        failure('This preprocessing command requires lowercase spelling.', token, trace, 'text-syntax',
          `Use !${exact.toLowerCase()} with valid arguments; quote a complete classifier name when it collides with a command.`);
      const definitionCall = /^!includedef(?:\s+(.*)|$)/d.exec(trimmed);
      const theme = /^!theme(?:\s+(.*)|$)/d.exec(trimmed);
      const statement = /^!(include|includeurl|include_once|include_many|includesub|import)(?:\s+(.*)|$)/d.exec(trimmed);
      let name: string | undefined;
      try {
        if (assignment) {
          const [, mode, key, operator, value] = assignment;
          if (operator === '?=' && lookup(key!) !== undefined) continue;
          variables.set(key!, yield* evaluate(row, value!, start + assignment.indices![4]![0], trace), mode);
          continue;
        }
        // PlantUML Preprocessing, “Including Subpart”. A whole document
        // or ordinary include keeps the enclosed statements. Only an
        // explicit !includesub selects a section from the module reader.
        // https://plantuml.com/preprocessing
        if (/^!startsub(?:\s|$)/.test(trimmed)) {
          if (!/^!startsub\s+\S+$/.test(trimmed)) return failure('Missing or malformed argument for !startsub.', token, trace);
          continue;
        }
        if (trimmed === '!endsub') continue;
        if (/^!return(?![A-Za-z0-9_])/.test(trimmed)) {
          if (activeCallable?.kind !== 'function')
            return failure('!return is only valid in a return function.', token, activeCallable ? [] : trace);
          const expression = trimmed.slice(7).trim();
          throw new FunctionReturn(yield* evaluate(row, expression, expressionStart(row, expression), trace));
        }
        if (macro) {
          const { args, end } = scanCallArguments(row.raw, start + macro[0].length - 1);
          const names = args.map(argument => argument.text);
          if (args.some(argument => argument.name !== undefined || !/^\$?[A-Za-z_]\w*$/.test(argument.text)) ||
              new Set(names).size !== names.length)
            return failure('Expected unique macro parameter names.', token, trace);
          const tail = row.raw.slice(end);
          const bodyStart = end + tail.length - tail.trimStart().length;
          const raw = tail.trim();
          // PlantUML Preprocessing, “Migration notes”. A legacy one-row
          // macro expands its authored body as text, even when it starts
          // with a directive spelling. https://plantuml.com/preprocessing
          tick(row, trace);
          registerCallable({
            kind: 'macro', row, name: macro[1]!, final: false, unquoted: true, parameters: names.map(name => ({ name })),
            body: [{ kind: 'literal', row: {
              raw, location: origin(row, bodyStart), origins: sliceSourceSpans(row.origins, bodyStart, bodyStart + raw.length),
            } }],
          }, trace);
          continue;
        }
        if (definition) {
          variables.set(definition[1]!, definition[2]!.trimStart(), 'global');
          continue;
        }
        if (undefine) {
          functions.delete(undefine[1]!);
          variables.delete(undefine[1]!);
          continue;
        }
        if (log) {
          const message = (yield* interpolate(row, start + log.indices![1]![0], trace)).map(line => line.raw).join('\n');
          recordLog(message, token, trace);
          continue;
        }
        if (dump) {
          const label = dump[1] ? ' ' + dump[1] : '';
          recordLog(['memory dump' + label, ...variables.describe()].join('\n'), token, trace, 'memory-dump');
          continue;
        }
        if (assertion) {
          const startArgument = start + assertion.indices![1]![0];
          const { expression, detail, detailOffset } = assertionParts(assertion[1]!);
          if (!truth(yield* evaluate(row, expression, startArgument, trace))) {
            const message = detail ? displayValue(yield* evaluate(row, detail, startArgument + detailOffset!, trace))
              : 'Preprocessing assertion failed.';
            failure(message, token, trace, 'text-syntax', 'Correct the input or assertion condition.');
          }
          continue;
        }
        if (handwrittenOptionCommand.test(trimmed)) {
          if (!trimmed.startsWith('!option')) failure('The !option command must use lowercase spelling.', token, trace,
            'text-syntax', 'Write !option handwritten true or false; option names and Boolean words retain their own case rules.');
          // PlantUML's drawing option runs during expansion, including
          // when an active include or callable emits it inside a body.
          // https://plantuml.com/handwritten
          emitRows(yield* interpolate(row, 0, trace), handwrittenOptionDirectives);
          continue;
        }
        if (svgCaptionCommand.test(trimmed)) {
          // PlantUML SVG, “Option for SVG”. This side effect applies even
          // inside a note or callable. Record the emitted option in order
          // and charge the normal expansion budget without drawing a row.
          // https://plantuml.com/svg
          emitRows(yield* interpolate(row, 0, trace), svgOptionDirectives);
          continue;
        }
        if (definitionCall) {
          const offset = definitionCall.indices?.[1]?.[0];
          const target = offset === undefined ? '' :
            (yield* interpolate(row, start + offset, trace)).map(line => line.raw).join('\n').trim();
          yield* includeDefinition(target, row, trace, output);
          continue;
        }
        if (theme) {
          const offset = theme.indices?.[1]?.[0];
          const argument = offset === undefined ? ''
            : (yield* interpolate(row, start + offset, trace)).map(line => line.raw).join('\n').trim();
          let target: string | undefined;
          try { target = themeTarget(argument, pinned); }
          catch (error) { return resolverFailure(error, '!theme', token, trace); }
          if (target !== undefined) yield* expandModule((yield* readResource(target, row, trace, true))!, token, trace, output);
          continue;
        }
        if (!statement) {
          yield* emitAuthoredLine(row, trimmed, start, trace, output);
          continue;
        }
        if (!statement[2]) return failure(`Missing or malformed argument for !${statement[1]}.`, token, trace);
        if (statement[1] === 'import' && !options.library)
          return failure('This source requires a library resolver.', token, trace, 'text-unsupported',
            'Pass library:createFileLibraryResolver(), createMemoryLibraryResolver(archives) or createWebLibraryResolver() to the SDK; CLI text commands load local archives.');
        const argument = (yield* interpolate(row, start + statement.indices![2]![0], trace)).map(line => line.raw).join('\n').trim();
        if (statement[1] === 'import') {
          yield* importLibrary(argument, row, trace);
          continue;
        }
        name = targetName(argument, pinned);
      } catch (error) {
        if (!(error instanceof ExpressionFailure)) throw error;
        failure(error.message, origin(row, error.offset), trace, error.limit ? 'text-unsupported' : 'text-syntax', error.hint);
      }
      const mode = statement[1]!;
      if (name === undefined) return failure('Unclosed include path.', token, trace);
      const part = /^(.*)!([^!]*)$/.exec(name);
      const target = part?.[1] ?? name, selector = part?.[2];
      const module = (yield* readResource(target, row, trace, true))!;
      yield* expandModule(module, token, trace, output, selector, mode);
    }
  }

  try {
    if (options.includeBehavior !== undefined && !includeBehaviors.includes(options.includeBehavior))
      failure('Invalid includeBehavior; choose documented or plantuml-1.2026.8.', root, []);
    for (const key of Object.keys(maximum) as (keyof PreprocessLimits)[])
      if (!Number.isSafeInteger(limits[key]) || limits[key] <= 0 || limits[key] > maximum[key])
        failure(`Preprocessing limit ${key} must be an integer from 1 to ${maximum[key]}.`, root, []);
    if (inputSize > limits.inputCharacters)
      failure('Source exceeds its input character budget.', root, [], 'text-unsupported');
    try {
      runtime = new PreprocessRuntime(options.runtime);
      variables = new VariableScope(options.variables);
      if (options.catalog) catalog = combineSourceCatalogs(options.catalog, builtinThemeCatalog);
    } catch (error) {
      if (!(error instanceof ExpressionFailure)) throw error;
      failure(error.message, root, [], error.limit ? 'text-unsupported' : 'text-syntax', error.hint);
    }
    let configurations: readonly IncludeSource[];
    try {
      configurations = snapshotConfigurations(options.configurations, source, options.sourceName, limits.inputCharacters);
    } catch (error) {
      if (!(error instanceof SourceReadError)) throw error;
      return { ok: false, diagnostics: [configurationDiagnostic(error, source, options.configurations)] };
    }
    for (const { id, source: text } of configurations) {
      configurationFiles.add(id);
      sources[id] = text;
      inputSize += text.length;
      if (inputSize > limits.inputCharacters) {
        const raw = sourceLines(text)[0]!;
        const location = { line: 1, column: raw.length - raw.trimStart().length + 1, file: id };
        return failure('Configurations and source exceed their input character budget.', location, [], 'text-unsupported');
      }
    }
    registerDefinitions();
    yield* visit(selectedRows ?? configuredRows(physicalLines(source, options.sourceName), configurations), []);
    if (firstConstructor) yield* applySourceStyles(firstConstructor);
    return { ok: true, value: snapshot() };
  } catch (error) {
    if (!(error instanceof PreprocessFailure)) throw error;
    return { ok: false, diagnostics: [locate(error.diagnostic)], partial: snapshot(), ...(logs.length && { logs }) };
  }
}

export function preprocessText(source: string, options: PreprocessOptions = {}): PreprocessResult {
  return preprocessInSession(source, options, new LibrarySession());
}

export function preprocessInSession(
  source: string, options: PreprocessOptions, libraries: LibrarySession, rows?: readonly PhysicalLine[], firstConstructor?: SourceConstructor,
): PreprocessResult {
  const work = expand(source, options, libraries, rows, firstConstructor);
  let step = work.next();
  while (!step.done) {
    let resource: SourceResource | undefined;
    try {
      const request = step.value;
      resource = 'kind' in request ? options.library?.(request) : options.include?.(request);
      if (resource && typeof (resource as unknown as PromiseLike<unknown>).then === 'function') {
        void Promise.resolve(resource).catch(() => {});
        throw new AsyncResolverRequired('This resource resolver is asynchronous.');
      }
    } catch (error) {
      step = work.throw(error);
      continue;
    }
    step = work.next(resource);
  }
  return step.value;
}

export function preprocessTextAsync(source: string, options: AsyncPreprocessOptions = {}): Promise<PreprocessResult> {
  return preprocessInSessionAsync(source, options, new LibrarySession());
}

export async function preprocessInSessionAsync(
  source: string, options: AsyncPreprocessOptions, libraries: LibrarySession, rows?: readonly PhysicalLine[], firstConstructor?: SourceConstructor,
): Promise<PreprocessResult> {
  const work = expand(source, options, libraries, rows, firstConstructor);
  let step = work.next();
  while (!step.done) {
    let resource: SourceResource | undefined;
    try {
      const request = step.value;
      resource = await ('kind' in request ? options.library?.(request) : options.include?.(request));
    } catch (error) {
      step = work.throw(error);
      continue;
    }
    step = work.next(resource);
  }
  return step.value;
}
