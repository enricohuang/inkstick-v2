import { withSourceContext, type Diagnostic, type SourceLocation } from './diagnostics.js';
import type { DiagramEdge, DiagramNode, Direction } from './model.js';
import type { SourceMap, TextCompilation } from './text-source.js';
import { lowerClassMember } from './text-class-members.js';

const identifier = '[A-Za-z_][A-Za-z0-9_-]*';
const bareClass = new RegExp(`^(abstract\\s+)?class\\s+(${identifier})(?:\\s*\\{\\s*(.*))?$`, 'i');
const aliasedClass = new RegExp(`^(abstract\\s+)?class\\s+"((?:[^"\\\\]|\\\\.)*)"\\s+as\\s+(${identifier})(?:\\s*\\{\\s*(.*))?$`, 'i');
const memberStatement = new RegExp(`^(${identifier})\\s*:\\s*(.+)$`, 'd');
const relationship = new RegExp(`^(${identifier})\\s+(-{1,2}\\|>|<\\|-{1,2}|-{1,2})\\s+(${identifier})$`, 'd');

export function compileClass(lines: readonly string[]): TextCompilation {
  const sourceMap: SourceMap = { $: { line: 1, column: 1 } };
  const nodes: DiagramNode[] = [];
  const edges: DiagramEdge[] = [];
  const ids = new Map<string, number>();
  let envelope: 'none' | 'open' | 'closed' = 'none';
  let hasHeader = false;
  let body: { index: number; location: SourceLocation } | undefined;

  const addNode = (id: string, location: SourceLocation, label?: string) => {
    const index = ids.get(id);
    if (index !== undefined) {
      if (label !== undefined) nodes[index]!.label = label;
      return index;
    }
    const key = `nodes.${nodes.length}`;
    ids.set(id, nodes.length);
    nodes.push({
      id, kind: 'class', ...(label !== undefined && { label }),
      attributes: [], operations: [], body: [], constraints: [], ports: [],
    });
    sourceMap[key] = location;
    sourceMap[`${key}.kind`] = location;
    return nodes.length - 1;
  };
  const addMember = (index: number, value: string, location: SourceLocation) => {
    const { field, member } = lowerClassMember(value);
    const rows = nodes[index]![field];
    sourceMap[`nodes.${index}.${field}.${rows.length}`] = location;
    rows.push(member);
  };
  const declare = (id: string, isAbstract: boolean, tail: string | undefined, location: SourceLocation, label?: string) => {
    const index = addNode(id, location, label);
    if (isAbstract) nodes[index]!.abstract = true;
    else delete nodes[index]!.abstract;
    if (tail === undefined) return;
    if (tail.endsWith('}')) {
      const inline = tail.slice(0, -1).trim();
      if (inline) addMember(index, inline, location);
    } else {
      body = { index, location };
      if (tail) addMember(index, tail, location);
    }
  };

  for (const [index, raw] of lines.entries()) {
    const value = raw.trim();
    if (!value || (!body && value.startsWith("'"))) continue;
    const location = { line: index + 1, column: raw.length - raw.trimStart().length + 1 };
    const fail = (message: string, hint: string, details: Partial<Diagnostic> = {}): TextCompilation => ({
      ok: false,
      diagnostics: [withSourceContext({
        severity: 'error', code: 'text-syntax', path: '$', location, message, hint, ...details,
      }, lines)],
    });

    if (!body && /^@startuml$/i.test(value) && envelope === 'none' && nodes.length === 0 && !hasHeader) {
      envelope = 'open';
      continue;
    }
    if (!body && /^@enduml$/i.test(value) && envelope === 'open') {
      envelope = 'closed';
      continue;
    }
    if (envelope === 'closed') return fail('Unexpected text after @enduml.', 'Keep one diagram in this source.');
    if (!body && /^diagram class$/i.test(value) && !hasHeader && nodes.length === 0) {
      hasHeader = true;
      sourceMap.type = { ...location, column: location.column + 8 };
      continue;
    }

    if (body) {
      // Only a standalone closing brace ends a multiline member body. A
      // declaration-shaped row within it remains literal member data.
      if (value === '}') body = undefined;
      else addMember(body.index, value, location);
      continue;
    }

    const named = aliasedClass.exec(value);
    if (named) {
      const label = named[2]!.replace(/\\(["\\])/g, '$1');
      declare(named[3]!, named[1] !== undefined, named[4], location, label);
      continue;
    }
    const bare = bareClass.exec(value);
    if (bare) {
      declare(bare[2]!, bare[1] !== undefined, bare[3], location);
      continue;
    }
    const member = memberStatement.exec(value);
    if (member) {
      const index = addNode(member[1]!, location);
      addMember(index, member[2]!, { ...location, column: location.column + member.indices![2]![0] });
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

  if (body) {
    return { ok: false, diagnostics: [withSourceContext({
      severity: 'error', code: 'text-syntax', path: '$', message: 'Unclosed element block.',
      hint: 'Add a closing brace.', expected: ['}'], location: body.location,
    }, lines)] };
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
