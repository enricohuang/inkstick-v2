import { TextPageStyles, isPageStyleDirective } from './text-page-style.js';
import { readDocumentMargin, isDocumentMargin } from './text-document-margins.js';
import { TextDocumentSupplements } from './text-document-supplements.js';
import { TextExportSizing, isExportSizingDirective } from './text-export-size.js';
import { isUmlEditionDeclaration, readUmlEditionDeclaration } from './text-uml-edition.js';
import { withSourceContext, type Diagnostic, type SourceLocation } from './diagnostics.js';
import type { Direction, DocumentText, GraphInput, NodeKind } from './model.js';
import type { SourceMap, TextCompilation } from './text-source.js';

type WorkflowFamily = 'flowchart' | 'activity';
const workflowHeader = /^diagram\s+(flowchart|activity)$/id;
const boundaryWord = /^(start|stop|end)$/i;
const activityBoundaries = { start: 'initial', stop: 'final', end: 'flow-final' } as const;
const ifLine = /^if\s*\((.*?)\)\s+then(?:\s*\((.*)\))?$/id;
const elseLine = /^else(?:\s*\((.*)\))?$/id;
const titleLine = /^title\s+(.+)$/id;
const directions = new Map<string, Direction>([
  ['left to right direction', 'right'], ['right to left direction', 'left'],
  ['top to bottom direction', 'down'], ['bottom to top direction', 'up'],
]);

interface Tail {
  id: string;
  guard?: string;
  guardDisplay?: 'plain' | 'hidden';
  location?: SourceLocation;
}

interface Conditional {
  decision: string;
  location: SourceLocation;
  thenTails?: Tail[];
}

function branchTail(id: string, fallback: 'true' | 'false', location: SourceLocation, label?: string): Tail {
  const text = label?.trim();
  return { id, guard: text || fallback, guardDisplay: text ? 'plain' : 'hidden', location };
}

export function workflowFamily(lines: readonly string[]): WorkflowFamily | undefined {
  for (const raw of lines) {
    const value = raw.trim();
    if (!value || value.startsWith("'") || /^@startuml$/i.test(value) || isUmlEditionDeclaration(value) || isExportSizingDirective(value) || isPageStyleDirective(value) || isDocumentMargin(value) || titleLine.test(value) || directions.has(value.toLowerCase())) continue;
    const explicit = workflowHeader.exec(value)?.[1]?.toLowerCase();
    if (explicit === 'flowchart' || explicit === 'activity') return explicit;
    // A leading colon followed by an actor delimiter can start a Use Case
    // declaration or link. Only action text selects the Activity reader.
    const action = value.startsWith(':') && !/^:[^:]+:(?:$|\s+(?:as\b|[-.<]))/i.test(value);
    if (boundaryWord.test(value) || action || /^(?:if|else|endif)\b/i.test(value)) return 'activity';
    return undefined;
  }
}

export function compileWorkflow(lines: readonly string[], type: WorkflowFamily): TextCompilation {
  const nodes: GraphInput['nodes'] = [];
  const edges: NonNullable<GraphInput['edges']> = [];
  const sourceMap: SourceMap = { $: { line: 1, column: 1 } };
  const sizing = new TextExportSizing(lines, sourceMap);
  const pageStyles = new TextPageStyles(lines, sourceMap, { workflowMargin: true });
  const supplements = new TextDocumentSupplements(lines, sourceMap);
  let tails: Tail[] = [];
  const conditionals: Conditional[] = [];
  const diagnostics: Diagnostic[] = [];
  let caption: { text: string; location: SourceLocation } | undefined;
  let title: string | undefined;
  const margins: { header?: DocumentText; footer?: DocumentText } = {};
  let umlVersion: string | undefined;
  let direction: Direction | undefined;
  let envelope: 'none' | 'open' | 'closed' = 'none';

  const append = (kind: NodeKind, label: string | undefined, location: SourceLocation, terminal = false, predicate = false) => {
    const id = `_text_${kind}_${nodes.length + 1}`;
    sourceMap[`nodes.${nodes.length}`] = location;
    nodes.push({ id, kind, ...(label !== undefined && { label }), ...(predicate && { style: { conditionStyle: 'inside' } }) });
    for (const tail of tails) {
      const key = `edges.${edges.length}`;
      edges.push({
        from: tail.id, to: id, kind: 'control-flow',
        ...(tail.guard !== undefined && { guard: tail.guard, guardDisplay: tail.guardDisplay }),
        ...(caption && { label: caption.text }),
      });
      sourceMap[key] = location;
      if (tail.location) sourceMap[`${key}.guard`] = tail.location;
      if (caption) sourceMap[`${key}.label`] = caption.location;
    }
    tails = terminal ? [] : [{ id }];
    caption = undefined;
    return id;
  };

  const closeConditional = (frame: Conditional, location: SourceLocation) => {
    // PlantUML Activity guide, “Conditional”. Join the live ends in source
    // order. An omitted else leaves a false path from the decision itself,
    // while a terminating action removes that branch from the frontier.
    tails = frame.thenTails ? [...frame.thenTails, ...tails] : [...tails, branchTail(frame.decision, 'false', frame.location)];
    if (tails.length) append(type === 'activity' ? 'merge' : 'decision', '', location);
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
    const uml = readUmlEditionDeclaration(value, location, lines, sourceMap, conditionals.length !== 0);
    if (uml) {
      if ('diagnostic' in uml) return { ok: false, diagnostics: [uml.diagnostic] };
      umlVersion = uml.edition;
      continue;
    }

    if (conditionals.length === 0 && sizing.read(value, location)) continue;
    const styleEnd = pageStyles.readBlock(index, location);
    if (styleEnd !== undefined) {
      if (pageStyles.error) return { ok: false, diagnostics: [pageStyles.error] };
      index = styleEnd;
      continue;
    }
    if (pageStyles.read(value, location)) {
      if (pageStyles.error) return { ok: false, diagnostics: [pageStyles.error] };
      continue;
    }
    const margin = conditionals.length === 0 ? readDocumentMargin(value, location, sourceMap) : undefined;
    if (margin) { margins[margin.kind] = margin.block; continue; }
    const supplement = conditionals.length === 0 ? supplements.read(index, location) : undefined;
    if (supplement !== undefined) {
      if (supplements.error) return { ok: false, diagnostics: [supplements.error] };
      index = supplement;
      continue;
    }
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
    const conditional = ifLine.exec(value);
    if (conditional) {
      const decision = append('decision', conditional[1]!, location, false, true);
      conditionals.push({ decision, location });
      const column = conditional.indices?.[2]?.[0] ?? 0;
      tails = [branchTail(decision, 'true', { ...location, column: location.column + column }, conditional[2])];
      continue;
    }
    const otherwise = elseLine.exec(value);
    if (otherwise) {
      const frame = conditionals.at(-1);
      if (!frame || frame.thenTails) return fail(`Unexpected ${value}; expected an open if block.`, 'Open a if block first.');
      frame.thenTails = tails;
      const column = otherwise.indices?.[1]?.[0] ?? 0;
      tails = [branchTail(frame.decision, 'false', { ...location, column: location.column + column }, otherwise[1])];
      caption = undefined;
      continue;
    }
    if (/^endif$/i.test(value)) {
      const frame = conditionals.pop();
      if (!frame) return fail(`Unexpected ${value}; expected an open if block.`, 'Open a if block first.');
      closeConditional(frame, location);
      continue;
    }
    const conditionHead = /^if\s+/i.exec(value);
    if (conditionHead && !value.slice(conditionHead[0].length).startsWith('(')) {
      return fail('Expected a parenthesized condition or branch label.', 'Put the condition or branch label in parentheses: (text).',
        { expected: ['('], location: { ...location, column: location.column + conditionHead[0].length } });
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
  for (const frame of conditionals.reverse()) {
    closeConditional(frame, frame.location);
    diagnostics.push(withSourceContext({
      severity: 'warning', code: 'text-implicit-close', path: '$', location: frame.location,
      message: 'An unfinished conditional closes at the diagram end, matching native source behavior.',
      hint: 'Add endif to make the branch boundary explicit.',
    }, lines));
  }
  const exportOptions = sizing.finish();
  const documentStyle = pageStyles.finish();
  diagnostics.push(...sizing.diagnostics, ...pageStyles.diagnostics);
  if (sizing.diagnostics.some(row => row.severity === 'error')) return { ok: false, diagnostics };
  if (pageStyles.error) return { ok: false, diagnostics: [...diagnostics, pageStyles.error] };
  return {
    ok: true, input: { version: 1, type, nodes, edges, ...margins, ...supplements.fields, ...documentStyle, ...(exportOptions && { exportOptions }), ...(umlVersion !== undefined && { umlVersion }), ...(title !== undefined && { title }), ...(direction && { direction }) },
    diagnostics, sourceMap, sourceStyleFamily: type,
  };
}
