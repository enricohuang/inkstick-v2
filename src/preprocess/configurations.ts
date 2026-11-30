import { withSourceContext, type Diagnostic } from '../diagnostics.js';
import { sourceEnvelopeMarker } from '../source-wrappers.js';
import { sourceLines } from '../text-source.js';
import { physicalLines, SourceReadError, type PhysicalLine } from './source.js';
import type { IncludeSource } from './types.js';

export const configurationLimits = { fragments: 1000, nameCharacters: 8000, fragmentCharacters: 200_000 } as const;

/** Configuration fragments share the root resource directory. Diagnostics
 * still point to the physical fragment that produced the image reference. */
export function sourceResourceBase(file?: string,
  options?: { sourceName?: string; configurations?: readonly IncludeSource[] }): string | undefined {
  return !file || options?.configurations?.some(entry => entry.id === file) ? options?.sourceName : file;
}

/** PlantUML Command line, “Configuration File”. The caller supplies
 * ordered source snapshots, which the interpreter can read across async
 * resolver calls without observing subsequent changes to the input records.
 * https://plantuml.com/command-line */
export function snapshotConfigurations(
  input: readonly IncludeSource[] | undefined, rootText: string, rootName: string | undefined, inputLimit: number,
): readonly IncludeSource[] {
  const configurations = input ?? [];
  const report = (message: string, file?: string, limited = false): never => {
    throw new SourceReadError(message, { line: 1, column: 1, ...(file && { file }) },
      'Supply ordered {id, source} configuration snapshots with distinct physical identities.', limited);
  };
  if (!Array.isArray(configurations) || configurations.length > configurationLimits.fragments)
    return report('Configurations require an array of at most 1000 fragments.', undefined, true);
  const seen = new Map<string, string>();
  let size = 0;
  return configurations.map(configuration => {
    const { id, source } = configuration ?? {};
    if (typeof id !== 'string' || !id || id.length > configurationLimits.nameCharacters || id.includes('\0') || typeof source !== 'string')
      return report('Each configuration requires a nonempty bounded id and source string.');
    if (id === (rootName ?? '<input>') && source !== rootText)
      return report('A configuration cannot replace the root source identity with different text.', id);
    if (seen.has(id) && seen.get(id) !== source)
      return report('Repeated configuration identities must carry the same source.', id);
    seen.set(id, source);
    size += source.length;
    if (source.length > configurationLimits.fragmentCharacters || size > inputLimit)
      return report('Configurations exceed their input character budget.', id, true);
    return Object.freeze({ id, source });
  });
}

/** PlantUML preprocessing and configuration files read physical comments
 * per fragment. Logical continuations and blocks are read only after the
 * comment-cleaned rows have joined the diagram's stream.
 * https://plantuml.com/preprocessing */
export function configurationRows(configurations: readonly IncludeSource[]): PhysicalLine[] {
  const inserted: PhysicalLine[] = [];
  for (const { id, source } of configurations) {
    let comment = false;
    for (const row of physicalLines(source, id, true)) {
      let raw = row.raw;
      const leading = raw.trimStart();
      if (comment || leading.startsWith("/'")) {
        const opening = comment ? 0 : raw.length - leading.length + 2;
        const closing = raw.indexOf("'/", opening);
        comment = closing < 0;
        if (comment) continue;
        raw = ' '.repeat(closing + 2) + raw.slice(closing + 2);
      }
      if (raw.trimStart().startsWith("'")) continue;
      const end = raw.trimEnd().length;
      if (raw.slice(end - 2, end) === "'/") {
        const start = raw.lastIndexOf("/'", end - 3);
        if (start >= 0) raw = raw.slice(0, start);
      }
      inserted.push({ raw, location: row.location });
    }
  }
  return inserted;
}

/** The low-level interpreter sees one stream. The compiler selects and
 * runs each independent diagram in its own invocation. */
export function configuredRows(root: PhysicalLine[], configurations: readonly IncludeSource[]): PhysicalLine[] {
  if (configurations.length === 0) return root;
  const insertion = root.findIndex(row => sourceEnvelopeMarker(row.raw)?.command === 'start') + 1;
  return root.slice(0, insertion).concat(configurationRows(configurations), root.slice(insertion));
}

export function configurationDiagnostic(error: SourceReadError, source: string, configurations?: readonly IncludeSource[]): Diagnostic {
  const context = error.location.file && Array.isArray(configurations)
    && configurations.find(row => row?.id === error.location.file);
  return withSourceContext({ severity: 'error', path: '$', code: error.limited ? 'text-unsupported' : 'text-syntax',
    message: error.message, location: error.location, hint: error.hint,
  }, sourceLines(context && typeof context.source === 'string' ? context.source : source));
}
