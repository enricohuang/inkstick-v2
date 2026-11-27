import { withSourceContext, type Diagnostic, type SourceLocation } from './diagnostics.js';
import type { Direction, GraphInput, NodeKind } from './model.js';
import type { SourceMap, TextCompilation } from './text-source.js';

type WorkflowFamily = 'flowchart' | 'activity';
const workflowHeader = /^diagram\s+(flowchart|activity)$/id;
const boundaryWord = /^(start|stop|end)$/i;
const activityBoundaries = { start: 'initial', stop: 'final', end: 'flow-final' } as const;
const titleLine = /^title\s+(.+)$/id;
const directions = new Map<string, Direction>([
  ['left to right direction', 'right'], ['right to left direction', 'left'],
  ['top to bottom direction', 'down'], ['bottom to top direction', 'up'],
]);

export function workflowFamily(lines: readonly string[]): WorkflowFamily | undefined {
  for (const raw of lines) {
    const value = raw.trim();
    if (!value || value.startsWith("'") || /^@startuml$/i.test(value) || titleLine.test(value) || directions.has(value.toLowerCase())) continue;
    const explicit = workflowHeader.exec(value)?.[1]?.toLowerCase();
    if (explicit === 'flowchart' || explicit === 'activity') return explicit;
    // A leading colon followed by an actor delimiter can start a Use Case
    // declaration or link. Only action text selects the Activity reader.
    const action = value.startsWith(':') && !/^:[^:]+:(?:$|\s+(?:as\b|[-.<]))/i.test(value);
    if (boundaryWord.test(value) || action) return 'activity';
    return undefined;
  }
}

export function compileWorkflow(lines: readonly string[], type: WorkflowFamily): TextCompilation {
  const nodes: GraphInput['nodes'] = [];
  const edges: NonNullable<GraphInput['edges']> = [];
  const sourceMap: SourceMap = { $: { line: 1, column: 1 } };
  let previous: string | undefined;
  let caption: { text: string; location: SourceLocation } | undefined;
  let title: string | undefined;
  let direction: Direction | undefined;
  let envelope: 'none' | 'open' | 'closed' = 'none';

  const append = (kind: NodeKind, label: string | undefined, location: SourceLocation, terminal = false) => {
    const id = `_text_${kind}_${nodes.length + 1}`;
    sourceMap[`nodes.${nodes.length}`] = location;
    nodes.push({ id, kind, ...(label !== undefined && { label }) });
    if (previous !== undefined) {
      const key = `edges.${edges.length}`;
      edges.push({ from: previous, to: id, kind: 'control-flow', ...(caption && { label: caption.text }) });
      sourceMap[key] = location;
      if (caption) sourceMap[`${key}.label`] = caption.location;
    }
    previous = terminal ? undefined : id;
    caption = undefined;
  };

  for (let index = 0; index < lines.length; index++) {
    const raw = lines[index]!;
    const value = raw.trim();
    if (!value || value.startsWith("'")) continue;
    const location = { line: index + 1, column: raw.length - raw.trimStart().length + 1 };
    const fail = (message: string, hint: string, details: Partial<Diagnostic> = {}): TextCompilation => ({
      ok: false,
      diagnostics: [withSourceContext({ severity: 'error', code: 'text-syntax', path: '$', location, message, hint, ...details }, lines)],
    });
    if (/^@startuml$/i.test(value) && envelope === 'none' && nodes.length === 0) {
      envelope = 'open';
      continue;
    }
    if (/^@enduml$/i.test(value) && envelope === 'open') {
      envelope = 'closed';
      continue;
    }
    if (envelope === 'closed') return fail('Unexpected text after @enduml.', 'Keep one diagram in this source.');
    const header = workflowHeader.exec(value);
    if (header && header[1]?.toLowerCase() === type && !sourceMap.type) {
      sourceMap.type = { ...location, column: location.column + header.indices![1]![0] };
      continue;
    }
    const titleMatch = titleLine.exec(value);
    if (titleMatch) {
      title = titleMatch[1];
      sourceMap.title = { ...location, column: location.column + titleMatch.indices![1]![0] };
      continue;
    }
    const requested = directions.get(value.toLowerCase());
    if (requested) {
      direction = requested;
      sourceMap.direction = location;
      continue;
    }
    const boundary = boundaryWord.exec(value)?.[1]?.toLowerCase() as keyof typeof activityBoundaries | undefined;
    if (boundary) {
      // In UML 2.5.1 §15.3.4, ActivityFinal stops the Activity and
      // FlowFinal only ends the incoming flow. Flowcharts use terminators.
      const kind = type === 'activity' ? activityBoundaries[boundary] : 'terminator';
      const label = type === 'activity' ? undefined : boundary[0]!.toUpperCase() + boundary.slice(1);
      append(kind, label, location, boundary !== 'start');
      continue;
    }
    if (value.startsWith(':')) {
      // PlantUML Activity guide, “Simple action”. An action can continue
      // through physical lines until its semicolon. Join the display text
      // and connect it to the most recent live workflow node.
      const body = [value.slice(1)];
      while (!body.at(-1)!.endsWith(';') && index + 1 < lines.length) body.push(lines[++index]!.trim());
      if (!body.at(-1)!.endsWith(';')) return fail('Unclosed action.', 'End the action with a semicolon.', { expected: [';'] });
      append(type === 'activity' ? 'action' : 'process', body.join('\n').slice(0, -1).trim(), location);
      continue;
    }
    const arrow = /^->\s*(.*?)\s*;$/d.exec(value);
    if (arrow) {
      caption = { text: arrow[1]!, location: { ...location, column: location.column + arrow.indices![1]![0] } };
      continue;
    }
    if (/^(?:if|else|endif|repeat|while|fork|split|partition)\b/i.test(value)) {
      return fail('This workflow statement is outside the supported compact subset.', 'Use diagram JSON to author control-flow branches.', { code: 'text-unsupported' });
    }
    return fail('Expected a workflow action or boundary.', 'Use :Action;, start, stop or end.');
  }
  if (envelope === 'open') {
    return { ok: false, diagnostics: [withSourceContext({
      severity: 'error', code: 'text-syntax', path: '$', message: 'Expected @enduml.', hint: 'Close the @startuml envelope.',
      location: { line: lines.length, column: (lines.at(-1)?.length ?? 0) + 1 },
    }, lines)] };
  }
  return {
    ok: true, input: { version: 1, type, nodes, edges, ...(title !== undefined && { title }), ...(direction && { direction }) },
    diagnostics: [], sourceMap, sourceStyleFamily: type,
  };
}
