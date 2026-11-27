import { withSourceContext, type Diagnostic, type SourceLocation } from './diagnostics.js';
import type { Direction, GraphInput } from './model.js';
import type { SourceMap, TextCompilation } from './text-source.js';

const workflowHeader = /^diagram\s+flowchart$/i;
const titleLine = /^title\s+(.+)$/id;
const directions = new Map<string, Direction>([
  ['left to right direction', 'right'], ['right to left direction', 'left'],
  ['top to bottom direction', 'down'], ['bottom to top direction', 'up'],
]);

export function hasFlowchartHeader(lines: readonly string[]): boolean {
  for (const raw of lines) {
    const value = raw.trim();
    if (!value || value.startsWith("'") || /^@startuml$/i.test(value) || titleLine.test(value) || directions.has(value.toLowerCase())) continue;
    return workflowHeader.test(value);
  }
  return false;
}

export function compileFlowchart(lines: readonly string[]): TextCompilation {
  const nodes: GraphInput['nodes'] = [];
  const edges: NonNullable<GraphInput['edges']> = [];
  const sourceMap: SourceMap = { $: { line: 1, column: 1 } };
  let previous: string | undefined;
  let caption: { text: string; location: SourceLocation } | undefined;
  let title: string | undefined;
  let direction: Direction | undefined;
  let envelope: 'none' | 'open' | 'closed' = 'none';

  const append = (kind: 'process' | 'terminator', label: string, location: SourceLocation, terminal = false) => {
    const id = `_text_${kind}_${nodes.length + 1}`;
    sourceMap[`nodes.${nodes.length}`] = location;
    nodes.push({ id, kind, label });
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
    if (workflowHeader.test(value) && !sourceMap.type) {
      sourceMap.type = { ...location, column: location.column + value.toLowerCase().lastIndexOf('flowchart') };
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
    const boundary = /^(start|stop|end)$/i.exec(value)?.[1]?.toLowerCase();
    if (boundary) {
      append('terminator', boundary[0]!.toUpperCase() + boundary.slice(1), location, boundary !== 'start');
      continue;
    }
    if (value.startsWith(':')) {
      // PlantUML Activity guide, “Simple action”. An action can continue
      // through physical lines until its semicolon. Join the display text
      // and connect it to the most recent live workflow node.
      const body = [value.slice(1)];
      while (!body.at(-1)!.endsWith(';') && index + 1 < lines.length) body.push(lines[++index]!.trim());
      if (!body.at(-1)!.endsWith(';')) return fail('Unclosed action.', 'End the action with a semicolon.', { expected: [';'] });
      append('process', body.join('\n').slice(0, -1).trim(), location);
      continue;
    }
    const arrow = /^->\s*(.*?)\s*;$/d.exec(value);
    if (arrow) {
      caption = { text: arrow[1]!, location: { ...location, column: location.column + arrow.indices![1]![0] } };
      continue;
    }
    if (/^(?:if|else|endif|repeat|while|fork|split|partition)\b/i.test(value)) {
      return fail('This workflow statement is outside the supported compact subset.', 'Use Flowchart JSON to author control-flow branches.', { code: 'text-unsupported' });
    }
    return fail('Expected a Flowchart action or boundary.', 'Use :Action;, start, stop or end.');
  }
  if (envelope === 'open') {
    return { ok: false, diagnostics: [withSourceContext({
      severity: 'error', code: 'text-syntax', path: '$', message: 'Expected @enduml.', hint: 'Close the @startuml envelope.',
      location: { line: lines.length, column: (lines.at(-1)?.length ?? 0) + 1 },
    }, lines)] };
  }
  return {
    ok: true, input: { version: 1, type: 'flowchart', nodes, edges, ...(title !== undefined && { title }), ...(direction && { direction }) },
    diagnostics: [], sourceMap, sourceStyleFamily: 'flowchart',
  };
}
