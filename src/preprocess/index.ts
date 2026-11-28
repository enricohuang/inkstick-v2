import { withSourceContext, type Diagnostic, type SourceLocation } from '../diagnostics.js';
import { sourceLines } from '../text-source.js';
import { logicalLines, SourceReadError, type ReaderLine } from './source.js';
import { includeBehaviors, type AsyncPreprocessOptions, type IncludeRequest, type IncludeSource,
  type PreprocessedSource, type PreprocessLimits, type PreprocessOptions, type PreprocessResult } from './types.js';

export { includeBehaviors } from './types.js';
export type {
  AsyncIncludeResolver, AsyncPreprocessOptions, ExpandedLine, IncludeBehavior, IncludeRequest,
  IncludeResolver, IncludeSource, PreprocessedSource, PreprocessLog, PreprocessOptions, PreprocessResult,
} from './types.js';

type Work<T> = Generator<IncludeRequest, T, IncludeSource | undefined>;
const syntaxHint = 'Use documented preprocessing expressions and balanced !if/!endif, !while/!endwhile, !foreach/!endfor and function/procedure blocks.';
const defaults: PreprocessLimits = { steps: 100_000, outputCharacters: 200_000, inputCharacters: 1_000_000, callDepth: 30 };
const maximum: PreprocessLimits = { steps: 1_000_000, outputCharacters: 200_000, inputCharacters: 4_000_000, callDepth: 100 };

class PreprocessFailure extends Error {
  constructor(readonly diagnostic: Diagnostic) {
    super(diagnostic.message);
  }
}

class AsyncResolverRequired extends Error {}

const firstToken = ({ raw, location }: ReaderLine): SourceLocation => ({
  ...location, column: location.column + raw.length - raw.trimStart().length,
});

function failure(message: string, location: SourceLocation, expansionTrace: SourceLocation[],
  code = 'text-syntax', hint = syntaxHint): never {
  throw new PreprocessFailure({
    severity: 'error', path: '$', code, message, hint, location,
    ...(expansionTrace.length && { expansionTrace }),
  });
}

function targetName(argument: string, pinned: boolean): string | undefined {
  if (pinned || !/^["']/.test(argument)) return argument;
  const closing = argument.indexOf(argument[0]!, 1);
  return closing < 0 ? undefined : argument.slice(1, closing) + argument.slice(closing + 1);
}

/** PlantUML Preprocessing, “Including files”.
 * Includes expand in source order and carry the caller path separately.
 * The generator keeps sync and async resolvers on the same expansion path.
 * https://plantuml.com/preprocessing */
function* expand(source: string, options: AsyncPreprocessOptions): Work<PreprocessResult> {
  const root: SourceLocation = { line: 1, column: 1, ...(options.sourceName && { file: options.sourceName }) };
  if (source.length > 200_000) return { ok: false, diagnostics: [withSourceContext({
    severity: 'error', path: '$', code: 'text-syntax', message: 'Text source exceeds 200000 characters.',
    hint: 'Split the source into reusable modules or reduce its size.', location: root,
  }, sourceLines(source.slice(0, 120)))] };

  const limits = { ...defaults, ...options.limits };
  const sources: Record<string, string> = Object.create(null);
  sources[options.sourceName ?? '<input>'] = source;
  const lines: PreprocessedSource['lines'] = [];
  const diagnostics: Diagnostic[] = [];
  const seen = new Set<string>();
  const pinned = options.includeBehavior === 'plantuml-1.2026.8';
  let inputSize = source.length, outputSize = 0, steps = 0;
  const locate = (diagnostic: Diagnostic) => withSourceContext(diagnostic,
    sourceLines(sources[diagnostic.location?.file ?? '<input>'] ?? source));
  const snapshot = (): PreprocessedSource => ({
    source: lines.map(line => line.raw).join('\n'), lines, sources, logs: [], diagnostics: diagnostics.map(locate),
  });

  function* visit(text: string, file: string | undefined, trace: SourceLocation[]): Work<void> {
    try {
      for (const row of logicalLines(text, file, trace.length > 0)) {
        const token = firstToken(row);
        if (++steps > limits.steps)
          failure('Preprocessing steps exceed the work budget.', token, trace, 'text-unsupported');
        const trimmed = row.raw.trim();
        const statement = /^!(include|includeurl|include_once|include_many)(?:\s+(.*)|$)/.exec(trimmed);
        if (!statement) {
          outputSize += row.raw.length + 1;
          if (outputSize > limits.outputCharacters)
            failure('Expanded source exceeds its character budget.', row.location, trace, 'text-unsupported');
          const traced = (location: SourceLocation) => trace.length ? { ...location, expansionTrace: trace } : location;
          lines.push({
            raw: row.raw, location: traced(row.location), trace,
            columns: row.origins.flatMap(span => Array.from({ length: span.length }, (_, index) => span.location.column + index)),
            origins: row.origins.map(span => ({ ...span, location: traced(span.location) })),
          });
          continue;
        }
        const mode = statement[1]!, argument = statement[2];
        if (!argument)
          return failure(`Missing or malformed argument for !${mode}.`, token, trace);
        const target = targetName(argument, pinned);
        if (target === undefined) return failure('Unclosed include path.', token, trace);
        if (!options.include)
          return failure('This source requires an include resolver.', token, trace, 'text-unsupported',
            'Pass an include callback to the SDK, supply a source catalog, import a library, or use a local input file with the CLI.');
        let imported: IncludeSource | undefined;
        try {
          imported = yield { target, from: file, location: row.location };
        } catch (error) {
          if (error instanceof AsyncResolverRequired)
            return failure(error.message, token, trace, 'text-unsupported',
              'Use preprocessTextAsync, compileTextAsync or compileDocumentSetAsync with this resolver.');
          return failure(`Cannot read resource ${target}: ${error instanceof Error ? error.message : String(error)}`,
            token, trace, 'text-syntax', 'Check the resource path, archive integrity or resolver.');
        }
        if (!imported) return failure(`Include ${target} was not found.`, token, trace, 'text-syntax',
          'Provide the referenced module through a source catalog, include resolver or imported archive.');
        const { id, source } = imported;
        if (typeof id !== 'string' || !id || typeof source !== 'string')
          return failure('Include resolver returned an invalid source.', token, trace);
        if (source.length > limits.inputCharacters)
          return failure('Included source exceeds its character budget.', token, trace, 'text-unsupported');
        if (mode === 'include_once' && seen.has(id)) {
          if (!pinned) return failure(`Include ${id} was already included.`, token, trace, 'text-syntax',
            'Use !include_many for repetition, or guard module definitions with !if %not(%variable_exists("$module_loaded")).');
          diagnostics.push({
            severity: 'warning', path: '$', code: 'text-include-compatibility', location: token,
            message: 'The pinned release repeats this !include_once import.',
            hint: 'Use documented include behavior for duplicate rejection, !include_many for explicit repetition, or a module header guard.',
            ...(trace.length && { expansionTrace: trace }),
          });
        }
        if (trace.length >= limits.callDepth)
          return failure(`Include/call depth exceeded at ${id}; possible include cycle.`, token, trace, 'text-unsupported',
            'Use module header guards or remove unconditional recursion.');
        seen.add(id);
        sources[id] = source;
        inputSize += source.length;
        if (inputSize > limits.inputCharacters)
          return failure('Included sources exceed their character budget.', token, trace, 'text-unsupported');
        yield* visit(source, id, [...trace, token]);
      }
    } catch (error) {
      if (error instanceof SourceReadError) failure(error.message, error.location, trace, 'text-syntax',
        error.message.includes('block comment') ? "Close the physical block comment with '/ before continuing source." : syntaxHint);
      throw error;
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
    yield* visit(source, options.sourceName, []);
    return { ok: true, value: snapshot() };
  } catch (error) {
    if (!(error instanceof PreprocessFailure)) throw error;
    return { ok: false, diagnostics: [locate(error.diagnostic)], partial: snapshot() };
  }
}

export function preprocessText(source: string, options: PreprocessOptions = {}): PreprocessResult {
  const work = expand(source, options);
  let step = work.next();
  while (!step.done) {
    let module: IncludeSource | undefined;
    try {
      module = options.include?.(step.value);
      if (module && typeof (module as unknown as PromiseLike<unknown>).then === 'function') {
        void Promise.resolve(module).catch(() => {});
        throw new AsyncResolverRequired('This resource resolver is asynchronous.');
      }
    } catch (error) {
      step = work.throw(error);
      continue;
    }
    step = work.next(module);
  }
  return step.value;
}

export async function preprocessTextAsync(source: string, options: AsyncPreprocessOptions = {}): Promise<PreprocessResult> {
  const work = expand(source, options);
  let step = work.next();
  while (!step.done) {
    let module: IncludeSource | undefined;
    try {
      module = await options.include?.(step.value);
    } catch (error) {
      step = work.throw(error);
      continue;
    }
    step = work.next(module);
  }
  return step.value;
}
