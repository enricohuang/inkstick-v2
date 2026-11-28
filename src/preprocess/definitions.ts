import type { SourceLocation, SourceSpan } from '../diagnostics.js';
import type { PhysicalLine } from './source.js';

/** Prepared source and its physical origin data. */
export interface SourceDefinition {
  id: string;
  body: readonly PhysicalLine[];
  sources?: Readonly<Record<string, string>>;
  incomplete?: boolean;
}

/** The definition namespace uses per-character case comparison. */
export function definitionKey(id: string): string {
  return Array.from(id, symbol => {
    const upper = symbol.toUpperCase();
    const folded = Array.from(upper).length === 1 ? upper : symbol;
    if (folded === 'İ') return 'i';
    const lower = folded.toLowerCase();
    return Array.from(lower).length === 1 ? lower : folded;
  }).join('');
}

/** Caller frames precede the receipt-time ancestry of each physical span. */
export function definitionRows(body: readonly PhysicalLine[], trace: SourceLocation[]): PhysicalLine[] {
  const traces = new Map<SourceLocation[] | undefined, SourceLocation[]>();
  const locate = (source: SourceLocation): SourceLocation => {
    const previous = source.expansionTrace;
    let combined = traces.get(previous);
    if (!combined) {
      combined = previous?.length ? [...trace, ...previous] : trace;
      traces.set(previous, combined);
    }
    return { ...source, expansionTrace: combined };
  };
  const span = (origin: SourceSpan): SourceSpan => ({ ...origin, location: locate(origin.location) });
  return body.map(row => ({ ...row, location: locate(row.location), origins: row.origins?.map(span) }));
}
