import { locateDisplayDiagnostic } from './display-text.js';
import { DiagramError, withSourceContext, type Diagnostic } from './diagnostics.js';
import type { Diagram, SequenceDiagram } from './model.js';
import { compileText, compileTextAsync, sourceLines, sourceLocation, type TextCompilation } from './text.js';
import type { PreprocessOptions } from './preprocess/types.js';
import type { AsyncAuthoringOptions } from './image-resources.js';
import { validateModel, type ValidationResult } from './validate.js';

/** Share physical source locations with consumers that add semantic diagnostics. */
export function validateSource(input: string, options?: PreprocessOptions) {
  return validateCompiled(input, compileText(input, options), options?.sourceName);
}

function validateCompiled(input: string, compiled: TextCompilation, sourceName?: string): {
  result: ValidationResult;
  locate: (diagnostics: readonly Diagnostic[]) => Diagnostic[];
} {
  if (!compiled.ok) return {
    result: { ok: false, diagnostics: compiled.diagnostics, ...(compiled.logs?.length && { logs: compiled.logs }) },
    locate: diagnostics => [...diagnostics],
  };
  const result = validateModel(compiled.input);
  const excerpts = new Map<string, string[]>();
  const locate = (diagnostics: readonly Diagnostic[]) => diagnostics.map(row => {
    const diagnostic = locateDisplayDiagnostic(row, compiled.sourceMap);
    const location = diagnostic.location ?? sourceLocation(compiled.sourceMap, diagnostic.path);
    const file = location?.file ?? sourceName ?? '<input>';
    if (!excerpts.has(file)) excerpts.set(file, sourceLines(compiled.preprocessed?.sources[file] ?? input));
    return withSourceContext({ ...diagnostic, location,
      ...(location?.expansionTrace && { expansionTrace: location.expansionTrace }),
    }, excerpts.get(file)!);
  });
  const logs = compiled.preprocessed?.logs;
  return { result: {
    ...result, ...(logs?.length && { logs }), diagnostics: locate([...compiled.diagnostics, ...result.diagnostics]),
  }, locate };
}

export function validate(input: unknown, options?: PreprocessOptions): ValidationResult {
  return typeof input === 'string' ? validateSource(input, options).result : validateModel(input);
}

export async function validateAsync(input: unknown, options?: AsyncAuthoringOptions): Promise<ValidationResult> {
  return typeof input === 'string'
    ? validateCompiled(input, await compileTextAsync(input, options), options?.sourceName).result
    : validateModel(input);
}

function requireDiagram(result: ValidationResult): Diagram {
  if (!result.ok || !result.diagram) throw new DiagramError(result.diagnostics, result.logs);
  return result.diagram;
}

export function parseDiagram(input: unknown, options?: PreprocessOptions): Diagram {
  return requireDiagram(validate(input, options));
}

export async function parseDiagramAsync(input: unknown, options?: AsyncAuthoringOptions): Promise<Diagram> {
  return requireDiagram(await validateAsync(input, options));
}

export function parseText(source: string, options?: PreprocessOptions): Diagram {
  return parseDiagram(source, options);
}

/** Read and validate compact source as one Sequence diagram. */
export function parseSequenceText(source: string, options: PreprocessOptions = {}): SequenceDiagram {
  const model = parseText(source, options);
  if (model.type !== 'sequence') {
    throw new DiagramError([{
      severity: 'error', code: 'text-diagram-type', path: 'type',
      message: `Expected a sequence diagram, received ${model.type}.`,
    }]);
  }
  return model;
}

export function parseTextAsync(source: string, options?: AsyncAuthoringOptions): Promise<Diagram> {
  return parseDiagramAsync(source, options);
}
