import type { Diagnostic } from './diagnostics.js';
import { jsonDataDiagnostic } from './json-data.js';
import type { Diagram, DiagramInput } from './model.js';

export interface Subdiagram { diagram: Diagram; scale?: number }
export interface SubdiagramInput { diagram: DiagramInput; scale?: number }
export type Subdiagrams = Record<string, Subdiagram>;
export type SubdiagramsInput = Record<string, SubdiagramInput>;
export interface SubdiagramReference { id: string }

export const subdiagramLimits = { depth: 8, diagrams: 64, dimension: 8192, vectorBytes: 16_000_000 } as const;

export function* rawSubdiagramChildren(input: unknown): Generator<[id: string, model: unknown]> {
  if (!input || typeof input !== 'object' || !('subdiagrams' in input)) return;
  const entries = input.subdiagrams;
  if (!entries || typeof entries !== 'object') return;
  for (const [id, entry] of Object.entries(entries)) {
    if (entry && typeof entry === 'object' && 'diagram' in entry) yield [id, entry.diagram];
  }
}

export function subdiagramDiagnosticAt(id: string, diagnostic: Diagnostic): Diagnostic {
  const { path } = diagnostic;
  return { ...diagnostic, path: `subdiagrams.${id}.diagram` + (path === '$' ? '' : '.' + path) };
}

/** Guard the raw JavaScript graph before the recursive schema visits it.
 * A shared child counts at every catalog position. Only an ancestor can
 * form a cycle with the current diagram. */
export function subdiagramTreeDiagnostic(input: unknown): Diagnostic | undefined {
  const ancestors = new Set<object>();
  let diagrams = 0;
  function visit(value: unknown, depth: number): Diagnostic | undefined {
    if (!value || typeof value !== 'object') return;
    const fail = (message: string): Diagnostic => ({
      severity: 'error', code: 'subdiagram-budget', path: '$', message,
      hint: 'Use an acyclic child-model tree with at most 64 diagrams and eight nested levels.',
    });
    if (ancestors.has(value)) return fail('Subdiagram models cannot contain a cycle.');
    if (depth > subdiagramLimits.depth) return fail('Subdiagram nesting exceeds eight levels.');
    if (++diagrams > subdiagramLimits.diagrams)
      return fail('A diagram tree is limited to 64 diagrams, including its root.');
    if (depth > 0) {
      const issue = jsonDataDiagnostic(value);
      if (issue) return issue;
    }
    ancestors.add(value);
    for (const [id, child] of rawSubdiagramChildren(value)) {
      const issue = visit(child, depth + 1);
      if (issue) return subdiagramDiagnosticAt(id, issue);
    }
    ancestors.delete(value);
  }
  return visit(input, 0);
}
