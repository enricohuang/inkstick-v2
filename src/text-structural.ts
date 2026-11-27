import { withSourceContext, type Diagnostic, type SourceLocation } from './diagnostics.js';
import type { DiagramEdge, DiagramNode, GraphType, NodeKind } from './model.js';
import type { SourceMap, TextCompilation } from './text-source.js';
import { lowerClassMember } from './text-class-members.js';
import { classRelationship, plainClassArrow } from './text-class-edges.js';

const identifier = '[A-Za-z_][A-Za-z0-9_-]*';
const bareElement = new RegExp(`^(abstract\\s+)?(class|object|package|interface|enum|datatype)\\s+(${identifier})(?:\\s*\\{\\s*(.*))?$`, 'i');
const aliasedElement = new RegExp(`^(abstract\\s+)?(class|object|package|interface|enum|datatype)\\s+"((?:[^"\\\\]|\\\\.)*)"\\s+as\\s+(${identifier})(?:\\s*\\{\\s*(.*))?$`, 'i');
const memberStatement = new RegExp(`^(${identifier})\\s*:\\s*(.+)$`, 'd');
const relationship = new RegExp(`^(${identifier})\\s+(${plainClassArrow})\\s+(${identifier})(?:\\s*:\\s*(.+))?$`, 'd');

export function structuralFamily(lines: readonly string[]): GraphType | undefined {
  let object = false;
  let packages = false;
  let body = false;
  let classArrow = false;
  for (const raw of lines) {
    const value = raw.trim();
    if (body) {
      if (value === '}') body = false;
      continue;
    }
    const explicit = /^diagram\s+(\S+)/i.exec(value);
    if (explicit) {
      const name = explicit[1]?.toLowerCase();
      return name === 'object' || name === 'package' ? name : 'class';
    }
    const declaration = /^(?:abstract\s+)?(class|object|package|interface|enum|datatype)\b/i.exec(value);
    const keyword = declaration?.[1]?.toLowerCase();
    if (keyword && ['class', 'interface', 'enum', 'datatype'].includes(keyword)) return 'class';
    if (declaration?.[1]?.toLowerCase() === 'package') {
      packages = true;
      continue;
    }
    if (declaration) {
      object = true;
      const tail = aliasedElement.exec(value)?.[5] ?? bareElement.exec(value)?.[4];
      body = tail !== undefined && !tail.endsWith('}');
      continue;
    }
    if (/^[\w-]+\s+(?:[-.]{1,2}\|>|<\|[-.]{1,2})\s+/.test(value)) classArrow = true;
  }
  return object ? 'object' : packages ? 'package' : classArrow ? 'class' : undefined;
}

export function compileStructural(lines: readonly string[], type: GraphType): TextCompilation {
  const sourceMap: SourceMap = { $: { line: 1, column: 1 } };
  const nodes: DiagramNode[] = [];
  const edges: DiagramEdge[] = [];
  const scope: { index: number; location: SourceLocation }[] = [];
  const diagnostics: Diagnostic[] = [];
  const expanded = new Set<number>();
  const ids = new Map<string, number>();
  let envelope: 'none' | 'open' | 'closed' = 'none';
  let hasHeader = false;
  let body: { index: number; location: SourceLocation } | undefined;

  const addNode = (id: string, location: SourceLocation, label?: string, kind: NodeKind = type) => {
    const index = ids.get(id);
    if (index !== undefined) {
      if (label !== undefined) nodes[index]!.label = label;
      return index;
    }
    const key = `nodes.${nodes.length}`;
    const current = scope.at(-1);
    const parent = current === undefined ? undefined : nodes[current.index];
    if (current !== undefined) expanded.add(current.index);
    ids.set(id, nodes.length);
    // Retain the namespace segments independently of the frame parent and
    // display label. Aliases provide stable path segments for references.
    nodes.push({
      id, kind, ...(label !== undefined && { label }),
      ...(parent && { parent: parent.id, qualifiedName: [...parent.qualifiedName ?? [parent.id], id] }),
      attributes: [], operations: [], body: [], constraints: [], ports: [],
    });
    sourceMap[key] = location;
    sourceMap[`${key}.kind`] = location;
    return nodes.length - 1;
  };
  const kindOf = (keyword: string): NodeKind => keyword.toLowerCase() === 'enum' ? 'enumeration' : keyword.toLowerCase() as NodeKind;
  const addMember = (index: number, value: string, location: SourceLocation) => {
    // PlantUML Object guide, “Adding fields”. Instance slots preserve
    // their display text instead of authoring Class property signatures.
    const node = nodes[index]!;
    const lowered = lowerClassMember(value);
    if (node.kind === 'enumeration' && lowered.field === 'attributes') {
      sourceMap[`nodes.${index}.body.${node.body.length}`] = location;
      node.body.push(value);
      return;
    }
    const { field, member } = node.kind === 'object'
      ? { field: 'attributes' as const, member: value }
      : lowered;
    const rows = nodes[index]![field];
    sourceMap[`nodes.${index}.${field}.${rows.length}`] = location;
    rows.push(member);
  };
  const declare = (kind: NodeKind, id: string, isAbstract: boolean, tail: string | undefined, location: SourceLocation, label?: string) => {
    const index = addNode(id, location, label, kind);
    nodes[index]!.kind = kind;
    if (isAbstract && kind !== 'object' && kind !== 'package') nodes[index]!.abstract = true;
    else delete nodes[index]!.abstract;
    if (tail === undefined) return;
    if (kind === 'package') {
      if (tail === '}') nodes[index]!.container = true;
      else scope.push({ index, location });
      return;
    }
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
    if (!body && value.toLowerCase() === `diagram ${type}` && !hasHeader && nodes.length === 0) {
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

    if (value === '}' && scope.length) {
      const parent = scope.pop()!;
      if (!expanded.has(parent.index)) nodes[parent.index]!.container = true;
      continue;
    }

    const named = aliasedElement.exec(value);
    if (named) {
      const label = named[3]!.replace(/\\(["\\])/g, '$1');
      declare(kindOf(named[2]!), named[4]!, named[1] !== undefined, named[5], location, label);
      continue;
    }
    const bare = bareElement.exec(value);
    if (bare) {
      declare(kindOf(bare[2]!), bare[3]!, bare[1] !== undefined, bare[4], location);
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
      // A written keyword caption belongs to this Dependency's view.
      // Only explicit canonical `kind` asserts a Package import or merge.
      const label = connection[4]?.replace(/^<<([^<>]+)>>$/, '«$1»');
      const [leftColumns, arrowColumns, rightColumns] = connection.indices!.slice(1);
      const start = { ...location, column: location.column + leftColumns![0] };
      const arrowLocation = { ...location, column: location.column + arrowColumns![0] };
      const end = { ...location, column: location.column + rightColumns![0] };
      addNode(left, start);
      addNode(right, end);
      const { kind, reverse, direction } = classRelationship(arrow);
      const key = `edges.${edges.length}`;
      edges.push({
        from: reverse ? right : left,
        to: reverse ? left : right,
        kind, ...(label !== undefined && { label }),
        layout: { direction, priority: 'normal' },
      });
      sourceMap[key] = sourceMap[`${key}.kind`] = location;
      sourceMap[`${key}.from`] = reverse ? end : start;
      sourceMap[`${key}.to`] = reverse ? start : end;
      const labelColumns = connection.indices?.[4];
      if (labelColumns) sourceMap[`${key}.label`] = { ...location, column: location.column + labelColumns[0] };
      sourceMap[`${key}.layout`] = sourceMap[`${key}.layout.direction`] = sourceMap[`${key}.layout.priority`] = arrowLocation;
      continue;
    }

    if (/^(?:diagram\s+|class\s+.+\{|package\s+|interface\s+|enum\s+|!)/i.test(value)) {
      return fail('This statement is outside the supported structural text subset.', 'Use Class names, optional display labels and a plain structural relationship.', { code: 'text-unsupported' });
    }
    const name = /^(?:class|object|interface|enum|datatype)\b/i.exec(value);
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

  for (const parent of scope.reverse()) {
    if (!expanded.has(parent.index)) nodes[parent.index]!.container = true;
    diagnostics.push(withSourceContext({
      severity: 'warning', code: 'text-implicit-close', path: '$',
      message: 'package block closed implicitly at the end of the diagram.',
      hint: 'Add a standalone } to make the block boundary explicit.',
      location: parent.location,
    }, lines));
  }
  for (const [index, edge] of edges.entries()) {
    const from = nodes[ids.get(edge.from)!]!;
    const to = nodes[ids.get(edge.to)!]!;
    const kind = edge.kind;
    const instance = from.kind === 'object' || to.kind === 'object';
    if (instance && (kind === 'composition' || kind === 'aggregation' || kind === 'generalization' || kind === 'realization')) {
      // UML 2.5.1 §§9.2 and 9.8 distinguish a Classifier from an
      // InstanceSpecification. Only carry the source symbol on an instance link.
      edge.linkNotation = kind;
      edge.kind = 'link';
      sourceMap[`edges.${index}.linkNotation`] = sourceMap[`edges.${index}.layout`]!;
    } else if (type === 'object' && edge.kind === 'association') {
      edge.kind = 'link';
    }
  }
  return { ok: true, input: { version: 1, type, nodes, edges }, sourceMap, diagnostics, sourceStyleFamily: type };
}
