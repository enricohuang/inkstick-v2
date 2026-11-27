import { DiagramError, withSourceContext } from './diagnostics.js';
import type { Diagram } from './model.js';
import { compileText, sourceLines, sourceLocation } from './text.js';
import { validateModel, type ValidationResult } from './validate.js';

export function validate(input: unknown): ValidationResult {
  if (typeof input !== 'string') return validateModel(input);
  const compiled = compileText(input);
  if (!compiled.ok) return { ok: false, diagnostics: compiled.diagnostics };
  const result = validateModel(compiled.input);
  const lines = sourceLines(input);
  // Keep the canonical path and add the physical token that authored it.
  const diagnostics = [...compiled.diagnostics, ...result.diagnostics].map(diagnostic => {
    const location = diagnostic.location ?? sourceLocation(compiled.sourceMap, diagnostic.path);
    return withSourceContext({ ...diagnostic, location }, lines);
  });
  return { ...result, diagnostics };
}

export function parseDiagram(input: unknown): Diagram {
  const result = validate(input);
  if (!result.ok || !result.diagram) throw new DiagramError(result.diagnostics);
  return result.diagram;
}

export function parseText(source: string): Diagram {
  return parseDiagram(source);
}
