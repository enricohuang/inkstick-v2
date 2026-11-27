import { withSourceContext, type Diagnostic, type SourceLocation } from './diagnostics.js';
import type { DiagramEdge, DiagramNode, Direction, GraphInput } from './model.js';

export type SourceMap = Record<string, SourceLocation>;
export type TextDiagramInput = GraphInput;

export type TextCompilation =
  | { ok: true; input: TextDiagramInput; sourceMap: SourceMap; diagnostics: Diagnostic[]; sourceStyleFamily: 'class' }
  | { ok: false; diagnostics: Diagnostic[] };

export const maxTextLength = 200_000;

const identifier = '[A-Za-z_][A-Za-z0-9_-]*';
const bareClass = new RegExp(`^class\\s+(${identifier})$`, 'id');
const aliasedClass = new RegExp(`^class\\s+"((?:[^"\\\\]|\\\\.)*)"\\s+as\\s+(${identifier})$`, 'id');
const relationship = new RegExp(`^(${identifier})\\s+(-{1,2}\\|>|<\\|-{1,2}|-{1,2})\\s+(${identifier})$`, 'd');

export function sourceLines(source: string): string[] {
  return source.replace(/^\uFEFF/, '').split(/\r\n|\r|\n/);
}

export function sourceLocation(sourceMap: SourceMap, path: string): SourceLocation | undefined {
  let parent = path;
  while (parent.includes('.') && !sourceMap[parent]) {
    parent = parent.slice(0, parent.lastIndexOf('.'));
  }
  return sourceMap[parent] ?? sourceMap.$;
}

export function compileText(source: string): TextCompilation {
  if (source.length > maxTextLength) {
    return { ok: false, diagnostics: [{
      severity: 'error', code: 'text-size', path: '$', message: `Diagram text exceeds ${maxTextLength} characters.`,
    }] };
  }
  const lines = sourceLines(source);
  const sourceMap: SourceMap = { $: { line: 1, column: 1 } };
  const nodes: DiagramNode[] = [];
  const edges: DiagramEdge[] = [];
  const ids = new Map<string, number>();
  let envelope: 'none' | 'open' | 'closed' = 'none';
  let hasHeader = false;

  const addNode = (id: string, location: SourceLocation, label?: string) => {
    const index = ids.get(id);
    if (index !== undefined) {
      if (label !== undefined) nodes[index]!.label = label;
      return;
    }
    const key = `nodes.${nodes.length}`;
    ids.set(id, nodes.length);
    nodes.push({
      id, kind: 'class', ...(label !== undefined && { label }),
      attributes: [], operations: [], body: [], constraints: [], ports: [],
    });
    sourceMap[key] = location;
    sourceMap[`${key}.kind`] = location;
  };

  for (const [index, raw] of lines.entries()) {
    const value = raw.trim();
    if (!value || value.startsWith("'")) continue;
    const location = { line: index + 1, column: raw.length - raw.trimStart().length + 1 };
    const fail = (message: string, hint: string, details: Partial<Diagnostic> = {}): TextCompilation => ({
      ok: false,
      diagnostics: [withSourceContext({
        severity: 'error', code: 'text-syntax', path: '$', location, message, hint, ...details,
      }, lines)],
    });

    if (/^@startuml$/i.test(value) && envelope === 'none' && nodes.length === 0 && !hasHeader) {
      envelope = 'open';
      continue;
    }
    if (/^@enduml$/i.test(value) && envelope === 'open') {
      envelope = 'closed';
      continue;
    }
    if (envelope === 'closed') return fail('Unexpected text after @enduml.', 'Keep one diagram in this source.');
    if (/^diagram class$/i.test(value) && !hasHeader && nodes.length === 0) {
      hasHeader = true;
      sourceMap.type = { ...location, column: location.column + 8 };
      continue;
    }

    const named = aliasedClass.exec(value);
    if (named) {
      const label = named[1]!.replace(/\\(["\\])/g, '$1');
      addNode(named[2]!, location, label);
      continue;
    }
    const bare = bareClass.exec(value);
    if (bare) {
      addNode(bare[1]!, location);
      continue;
    }

    const connection = relationship.exec(value);
    if (connection) {
      const left = connection[1]!;
      const arrow = connection[2]!;
      const right = connection[3]!;
      const [leftColumns, arrowColumns, rightColumns] = connection.indices!.slice(1);
      const start = { ...location, column: location.column + leftColumns![0] };
      const arrowLocation = { ...location, column: location.column + arrowColumns![0] };
      const end = { ...location, column: location.column + rightColumns![0] };
      addNode(left, start);
      addNode(right, end);
      // Independently implement the PlantUML Class “Relations between classes”
      // spelling. Reversing the glyph changes placement and source locations.
      // The model still orders a Generalization specific → general.
      const reverse = arrow.startsWith('<');
      const down = arrow.includes('--');
      const direction: Direction = reverse ? (down ? 'up' : 'left') : (down ? 'down' : 'right');
      const key = `edges.${edges.length}`;
      edges.push({
        from: reverse ? right : left,
        to: reverse ? left : right,
        kind: arrow.includes('|') ? 'generalization' : 'association',
        layout: { direction, priority: 'normal' },
      });
      sourceMap[key] = sourceMap[`${key}.kind`] = location;
      sourceMap[`${key}.from`] = reverse ? end : start;
      sourceMap[`${key}.to`] = reverse ? start : end;
      sourceMap[`${key}.layout`] = sourceMap[`${key}.layout.direction`] = sourceMap[`${key}.layout.priority`] = arrowLocation;
      continue;
    }

    if (/^(?:diagram\s+|class\s+.+\{|package\s+|interface\s+|enum\s+|!)/i.test(value)) {
      return fail('This statement is outside the supported Class text subset.', 'Use Class names, optional display labels and a plain structural relationship.', { code: 'text-unsupported' });
    }
    const name = /^class\b/i.exec(value);
    return fail('Expected an element source name or quoted name.',
      'Use a source name, a qualified name or a quoted display name with a stable alias.', {
        location: { ...location, column: location.column + (name?.[0].length ?? 0) },
        expected: ['element ID', 'qualified name', 'quoted name'],
      });
  }

  if (envelope === 'open') {
    return { ok: false, diagnostics: [withSourceContext({
      severity: 'error', code: 'text-syntax', path: '$', message: 'Expected @enduml.',
      hint: 'Close the @startuml envelope.',
      location: { line: lines.length, column: (lines.at(-1)?.length ?? 0) + 1 },
    }, lines)] };
  }

  return { ok: true, input: { version: 1, type: 'class', nodes, edges }, sourceMap, diagnostics: [], sourceStyleFamily: 'class' };
}
