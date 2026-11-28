import { DiagramError, withSourceContext, type Diagnostic } from './diagnostics.js';
import type { Diagram } from './model.js';
import { compileText, sourceLines, sourceLocation } from './text.js';
import { validateModel, type ValidationResult } from './validate.js';

/** Share physical source locations with consumers that add semantic diagnostics. */
export function validateSource(input: string): {
  result: ValidationResult;
  locate: (diagnostics: readonly Diagnostic[]) => Diagnostic[];
} {
  const compiled = compileText(input);
  if (!compiled.ok) return {
    result: { ok: false, diagnostics: compiled.diagnostics },
    locate: diagnostics => [...diagnostics],
  };
  const result = validateModel(compiled.input);
  const lines = sourceLines(input);
  const locate = (diagnostics: readonly Diagnostic[]) => diagnostics.map(diagnostic => {
    const location = diagnostic.location ?? sourceLocation(compiled.sourceMap, diagnostic.path);
    return withSourceContext({ ...diagnostic, location }, lines);
  });
  return { result: { ...result, diagnostics: locate([...compiled.diagnostics, ...result.diagnostics]) }, locate };
}

export function validate(input: unknown): ValidationResult {
  return typeof input === 'string' ? validateSource(input).result : validateModel(input);
}

export function parseDiagram(input: unknown): Diagram {
  const result = validate(input);
  if (!result.ok || !result.diagram) throw new DiagramError(result.diagnostics);
  return result.diagram;
}

export function parseText(source: string): Diagram {
  return parseDiagram(source);
}
