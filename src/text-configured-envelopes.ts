import { configurationDiagnostic, configurationRows, snapshotConfigurations } from './preprocess/configurations.js';
import { physicalLines, SourceReadError, type PhysicalLine } from './preprocess/source.js';
import type { AsyncPreprocessOptions, IncludeSource } from './preprocess/types.js';
import { extractSourceEnvelopes, sourceEnvelopeMarker } from './source-wrappers.js';

const maxComposedCharacters = 4_000_000;
const maxRootStarts = 1000;
type Envelopes = ReturnType<typeof extractSourceEnvelopes> & { configurations?: readonly IncludeSource[] };

/** PlantUML Command line, “Configuration File”, and Sources wrappers.
 * Compose physical rows before selecting envelopes. A config can finish
 * an unclosed root or supply an independent named diagram. Reader rows
 * still carry their origins, and metadata keeps the authored root scope.
 * https://plantuml.com/command-line
 * https://plantuml.com/sources */
export function configuredSourceEnvelopes(source: string, options?: AsyncPreprocessOptions): Envelopes {
  const input = options?.configurations;
  const sourceName = options?.sourceName;
  if (input === undefined || (Array.isArray(input) && input.length === 0)) return extractSourceEnvelopes(source, sourceName);
  const inputLimit = options?.limits?.inputCharacters ?? 1_000_000;
  try {
    const configurations = snapshotConfigurations(input, source, sourceName, inputLimit);
    if (!configurations.length) return extractSourceEnvelopes(source, sourceName);
    const configSize = configurations.reduce((size, row) => size + row.source.length, 0);
    if (source.length + configSize > inputLimit) throw new SourceReadError(
      'Configurations and source exceed their input character budget.',
      { line: 1, column: 1, file: configurations.at(-1)!.id },
      'Reduce configuration/root source, or raise limits.inputCharacters within the bounded maximum.', true,
    );
    const original = physicalLines(source, sourceName);
    const markers = original.map(row => sourceEnvelopeMarker(row.raw));
    const admits = (marker: ReturnType<typeof sourceEnvelopeMarker>) => marker?.command === 'start' && /^(?:uml|def)/i.test(marker.family);
    const count = markers.filter(admits).length;
    if (count > maxRootStarts || source.length + Math.max(1, count) * configSize > maxComposedCharacters)
      throw new SourceReadError('Configuration insertion exceeds its 1000-root/4000000-character transport budget.',
        { line: 1, column: 1, ...(sourceName && { file: sourceName }) },
        'Split the source file or reduce repeated configuration content.', true);

    const inserted = configurationRows(configurations);
    const sources = new Map(configurations.map(row => [row.id, row.source]));
    const rows: PhysicalLine[] = [];
    type Scope = { start: number; end: number };
    const owners: (Scope | undefined)[] = [];
    let current: Scope | undefined;
    const add = (row: PhysicalLine) => {
      rows.push(row);
      owners.push(current);
    };
    if (!markers.some(marker => marker?.command === 'start'))
      for (const row of inserted) add(row);
    for (const [index, row] of original.entries()) {
      const marker = markers[index];
      if (marker?.command === 'start') {
        if (current) current.end = index - 1;
        current = { start: index, end: original.length - 1 };
      }
      add(row);
      if (admits(marker)) for (const configuration of inserted) add(configuration);
      if (marker?.command === 'end' && current) {
        current.end = index;
        current = undefined;
      }
    }
    const selected = extractSourceEnvelopes(source, sourceName, { rows, sources });
    const documents = selected.documents.map(document => {
      const owner = owners[document.lineOffset];
      const scope = owner ? original.slice(owner.start, owner.end + 1).map(row => row.raw).join('\n') : source;
      return { ...document, scope };
    });
    return { ...selected, documents, configurations };
  } catch (error) {
    if (!(error instanceof SourceReadError)) throw error;
    return { documents: [], wrapped: false, diagnostics: [configurationDiagnostic(error, source, input)] };
  }
}
