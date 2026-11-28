import { withSourceContext, type Diagnostic, type SourceLocation } from './diagnostics.js';
import type { SourceMap } from './text-source.js';
import { supportedUmlVersions } from './uml.js';

const declaration = /^uml(?:\s+(.*))?$/id;

export function isUmlEditionDeclaration(value: string): boolean {
  return declaration.test(value);
}

export function readUmlEditionDeclaration(
  value: string, start: SourceLocation, lines: readonly string[], sourceMap: SourceMap,
  inBlock = false,
): { edition: string } | { diagnostic: Diagnostic } | undefined {
  const matches = declaration.exec(value);
  if (!matches) return undefined;
  const location = { ...start, column: start.column + (matches.indices![1]?.[0] ?? value.length) };
  const failure = (at: SourceLocation, message: string, hint?: string, expected?: string[]) => ({
    diagnostic: withSourceContext({
      severity: 'error', code: 'text-syntax', path: '$', location: at, message,
      ...(hint && { hint }), ...(expected && { expected }),
    }, lines),
  });
  if (inBlock) return failure(start, 'uml is a diagram declaration and must be outside blocks.');
  if (sourceMap.umlVersion)
    return failure(location, 'Duplicate umlVersion declaration.', 'Keep one declaration for this field.');
  const edition = matches[1] ?? '';
  if (!/^\d+\.\d+(?:\.\d+)?$/.test(edition)) return failure(location,
    'Expected an exact UML version.', `Implemented profiles: ${supportedUmlVersions.join(', ')}.`, [...supportedUmlVersions]);
  // Keep the requested edition in the compiled input, including unknown
  // versions. The canonical validator reports unsupported editions at this token.
  sourceMap.umlVersion = location;
  return { edition };
}
