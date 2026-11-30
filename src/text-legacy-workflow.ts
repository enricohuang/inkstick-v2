import { withSourceContext, type Diagnostic, type SourceLocation } from './diagnostics.js';
import type { Direction, GraphInput } from './model.js';
import { mapInlineDisplayOrigins, matchDisplaySyntax, readInlineDisplay } from './text-display.js';
import { TextDocumentAnnotations } from './text-document-annotations.js';
import { isExportSizingDirective, TextExportSizing } from './text-export-size.js';
import { isMainframeDirective, TextMainframe } from './text-mainframe.js';
import { isPageStyleDirective, TextPageStyles } from './text-page-style.js';
import { structuralArrowWithDirection } from './text-qualified-association.js';
import { lateralHint } from './text-sheet-direction.js';
import type { SourceMap, TextCompilation } from './text-source.js';
import { isUmlEditionDeclaration, readUmlEditionDeclaration } from './text-uml-edition.js';

type Family = 'activity' | 'flowchart';
interface Slice { text: string; offset: number }
interface Endpoint extends Slice { label: string; alias?: string; aliasOffset?: number; nameIssue?: number; bar?: string }
const boundary = /^\(\*(?:top)?\)$/i;
const boundaryEvidence = /\(\*(?:top)?\)/i;
const barEvidence = /={2,}[\p{L}\p{N}_.]+={2,}/u;
const synchronization = /^={2,}([\p{L}\p{N}_.]+)={2,}$/u;
const explicitFamily = /^diagram\s+(activity|flowchart)$/i;
const sheetDirection = /^(left to right|top to bottom) direction$/i;
const header = /^@(?:start|end)uml$/i;
const simpleArrow = /^-+(?:[a-z]+-+)?>/i;
const quotedEndpoint = /^("(?:[^"\\]|\\.)*")(?:\s+as\s+(.+))?$/diu;
const bareEndpoint = /^[\p{L}\p{N}_][\p{L}\p{N}_ .,'\t-]*$/u;
const classicName = /^[\p{L}\p{N}][\p{L}\p{N}_.]*$/u;
const underscoreName = /^_[a-z0-9_]*$/i;
const backendId = /^[a-z_][a-z0-9_]*$/i;
const namePrefix = /^(?:[\p{L}\p{N}][\p{L}\p{N}_.]*|_[A-Za-z0-9_]*)/u;

function nameIssue(value: string, start: number): number | undefined {
  if (classicName.test(value) || underscoreName.test(value)) return;
  const prefix = namePrefix.exec(value)?.[0].length ?? 0;
  const remainder = value.slice(prefix);
  return start + prefix + remainder.length - remainder.trimStart().length;
}

function slice(value: string, start: number, end = value.length): Slice {
  const raw = value.slice(start, end);
  return { text: raw.trim(), offset: start + raw.length - raw.trimStart().length };
}

function endpoint(token: Slice, side: 'source' | 'target' = 'target'): Endpoint | undefined {
  if (boundary.test(token.text)) return { ...token, label: '' };
  const bar = synchronization.exec(token.text)?.[1];
  if (bar) return { ...token, label: '', bar };
  const quote = matchDisplaySyntax(quotedEndpoint, token.text);
  if (quote) {
    const alias = quote[2];
    const aliasOffset = quote.indices![2] && token.offset + quote.indices![2]![0];
    return { ...token, label: quote[1]!, alias, aliasOffset,
      nameIssue: alias === undefined ? undefined : nameIssue(alias, aliasOffset!) };
  }
  if (bareEndpoint.test(token.text)) return { ...token, label: token.text,
    nameIssue: side === 'source' ? nameIssue(token.text, token.offset) : undefined };
}

/** PlantUML legacy Activity “Simple Action” and “Label on arrows”.
 * Read the shaft outside quoted captions, then consume its bracketed
 * caption before interpreting the receiver. Brackets inside a caption
 * belong to the caption.
 * https://plantuml.com/activity-diagram-legacy#caf5d1bdc45131ae
 * https://plantuml.com/activity-diagram-legacy#f04310689c151364 */
function arrowAt(value: string): Slice | undefined {
  let quoted = false;
  for (let offset = 0; offset < value.length; offset++) {
    if (quoted && value[offset] === '\\') {
      offset++;
    } else if (value[offset] === '"') {
      quoted = !quoted;
    } else if (!quoted && value[offset] === '-') {
      const text = simpleArrow.exec(value.slice(offset))?.[0];
      if (text) return { text, offset };
    }
  }
}

function arrowReceiver(value: string, start: number): { label?: Slice; target: Slice; unclosed?: number } {
  const rest = slice(value, start);
  if (!rest.text.startsWith('[')) return { target: rest };
  let depth = 1;
  for (let cursor = rest.offset + 1; cursor < value.length; cursor++) {
    if (value[cursor] === '[') depth++;
    if (value[cursor] === ']' && --depth === 0)
      return { label: slice(value, rest.offset + 1, cursor), target: slice(value, cursor + 1) };
  }
  return { target: { text: '', offset: value.length }, unclosed: rest.offset };
}

/** Isolate the source dialect from ordinary sequence messages and Use Case
 * parentheses. A bare or connected classic endpoint supplies the signal.
 * A preceding plausible arrow can acquire its meaning from a later endpoint.
 * https://plantuml.com/activity-diagram-legacy#caf5d1bdc45131ae */
export function legacyWorkflowFamily(lines: readonly string[]): Family | undefined {
  if (!lines.some(row => boundaryEvidence.test(row) || barEvidence.test(row))) return;
  let family: Family = 'activity';
  for (const raw of lines) {
    const value = raw.trim();
    if (!value || value.startsWith("'") || header.test(value) || sheetDirection.test(value) ||
      isUmlEditionDeclaration(value) || isPageStyleDirective(value) || isMainframeDirective(value) || isExportSizingDirective(value)) continue;
    const selection = explicitFamily.exec(value)?.[1]?.toLowerCase();
    if (selection === 'activity' || selection === 'flowchart') {
      family = selection;
      continue;
    }
    if (boundary.test(value) || synchronization.test(value)) return family;
    const arrow = arrowAt(value);
    if (!arrow) return;
    const from = slice(value, 0, arrow.offset);
    const { target } = arrowReceiver(value, arrow.offset + arrow.text.length);
    if (boundary.test(from.text) || boundary.test(target.text) ||
        synchronization.test(from.text) || synchronization.test(target.text)) return family;
    if ((from.text && !endpoint(from)) || !endpoint(target)) return;
  }
}

export function compileLegacyWorkflow(lines: readonly string[], type: Family): TextCompilation {
  const nodes: GraphInput['nodes'] = [];
  const edges: NonNullable<GraphInput['edges']> = [];
  const sourceMap: SourceMap = { $: { line: 1, column: 1 } };
  const diagnostics: Diagnostic[] = [];
  const annotations = new TextDocumentAnnotations(lines, sourceMap);
  const mainframe = new TextMainframe(lines, sourceMap);
  const styles = new TextPageStyles(lines, sourceMap);
  const sizing = new TextExportSizing(lines, sourceMap);
  const references = new Map<string, string>();
  const requestedDirections = new Map<number, { direction: Direction; at: SourceLocation }>();
  const aliases = new Set<string>();
  for (const raw of lines) {
    const value = raw.trim(), arrow = arrowAt(value);
    if (!arrow) continue;
    for (const candidate of [slice(value, 0, arrow.offset), arrowReceiver(value, arrow.offset + arrow.text.length).target]) {
      const alias = endpoint(candidate)?.alias;
      if (alias) aliases.add(alias);
    }
  }

  let current: string | undefined;
  let direction: Direction | undefined;
  let umlVersion: string | undefined;
  let serial = 0;
  let opened = false, closed = false;

  const where = (at: SourceLocation, offset: number) => ({ ...at, column: at.column + offset });
  const fail = (location: SourceLocation, message: string, hint: string, code = 'text-syntax'): TextCompilation =>
    ({ ok: false, diagnostics: [...diagnostics, withSourceContext({ severity: 'error', code, path: '$', location, message, hint }, lines)], sourceMap });

  function identify(token: Endpoint, end: 'source' | 'target', location: SourceLocation): string {
    const marker = boundary.test(token.text);
    const at = where(location, token.offset);
    const display = marker || token.bar ? undefined : readInlineDisplay(token.label, at, token.label.startsWith('"'));
    // PlantUML legacy Activity “Synchronization” addresses one bar by
    // its code. A matching action caption has its own identity.
    // https://plantuml.com/activity-diagram-legacy#454c65346b592d2a
    const key = token.bar ? '\0synchronization:' + token.bar : marker ? '\0' + end : token.alias ?? display!.text;
    const aliasLocation = token.aliasOffset === undefined ? undefined : where(location, token.aliasOffset);
    if (token.alias?.startsWith('_')) diagnostics.push(withSourceContext({
      severity: 'warning', code: 'legacy-alias-extension', path: '$', location: aliasLocation!,
      message: 'A leading underscore uses the classic source alias extension.',
      hint: 'Use a letter or number first for portable source.',
    }, lines));
    const existing = references.get(key);
    if (existing) return existing;
    // Pinned PlantUML 1.2026.8 accepts literal dotted, numeric and Unicode
    // source identities. Preserve their single segment while assigning a
    // safe endpoint ID. A dot here has no port or namespace meaning.
    // https://github.com/plantuml/plantuml/releases/tag/v1.2026.8
    let id = token.alias && backendId.test(token.alias) ? token.alias : undefined;
    if (!id) {
      do { id = '_legacy_' + ++serial; } while (aliases.has(id));
    }
    references.set(key, id);
    const kind = token.bar ? 'synchronization' : marker ? type === 'flowchart' ? 'terminator' : end === 'source' ? 'initial' : 'final'
      : type === 'flowchart' ? 'process' : 'action';
    const label = token.bar ? '' : marker ? type === 'flowchart' ? end === 'source' ? 'Start' : 'End' : '' : display!.text;
    const path = `nodes.${nodes.length}`;
    sourceMap[path] = at;
    const qualifiedName = token.alias && token.alias !== id ? [token.alias] : undefined;
    if (aliasLocation) sourceMap[path + (qualifiedName ? '.qualifiedName.0' : '.id')] = aliasLocation;
    if (display) mapInlineDisplayOrigins(sourceMap, path + '.label', display);
    nodes.push({ id, kind, label, ...(qualifiedName && { qualifiedName }) });
    return id;
  }

  for (let index = 0; index < lines.length; index++) {
    const raw = lines[index]!, value = raw.trim();
    if (!value || value.startsWith("'")) continue;
    const at = { line: index + 1, column: raw.length - raw.trimStart().length + 1 };
    if (closed) return fail(at, 'Unexpected text after @enduml.', 'Keep one diagram in this source.');
    if (/^@startuml$/i.test(value) && !opened && !nodes.length) {
      opened = true;
      continue;
    }
    if (/^@enduml$/i.test(value) && opened) {
      closed = true;
      continue;
    }
    if (explicitFamily.test(value)) {
      sourceMap.type = where(at, 'diagram '.length);
      continue;
    }
    const edition = readUmlEditionDeclaration(value, at, lines, sourceMap);
    if (edition) {
      if ('diagnostic' in edition) return { ok: false, diagnostics: [edition.diagnostic], sourceMap };
      umlVersion = edition.edition;
      continue;
    }
    const sheet = sheetDirection.exec(value)?.[1]?.toLowerCase();
    if (sheet) {
      direction = sheet === 'left to right' ? 'right' : 'down';
      sourceMap.direction = at;
      continue;
    }
    if (sizing.read(value, at)) continue;
    const stopStyle = styles.readBlock(index, at);
    if (stopStyle !== undefined) {
      if (styles.error) return { ok: false, diagnostics: [...styles.diagnostics, styles.error], sourceMap };
      index = stopStyle;
      continue;
    }
    if (styles.readTheme(value, at) || styles.read(value, at)) {
      if (styles.error) return { ok: false, diagnostics: [...styles.diagnostics, styles.error], sourceMap };
      continue;
    }
    const stopAnnotation = annotations.read(index, at);
    if (stopAnnotation !== undefined) {
      if (annotations.error) return { ok: false, diagnostics: [annotations.error], sourceMap };
      index = stopAnnotation;
      continue;
    }
    if (mainframe.read(value, at)) {
      if (mainframe.error) return { ok: false, diagnostics: [mainframe.error], sourceMap };
      continue;
    }

    if (boundary.test(value) || synchronization.test(value)) {
      current = identify(endpoint({ text: value, offset: 0 })!, 'source', at);
      continue;
    }
    // Native note and partition keywords retain command precedence
    // before a dot in an unquoted sender. Quotes select the literal name.
    if (/^partition\./i.test(value)) {
      const arrow = arrowAt(value);
      return fail(where(at, arrow ? arrow.offset + 1 : 0), 'Expected a classic partition declaration.',
        'Quote the endpoint if partition is part of its literal name.');
    }
    if (/^(?:[:|]|start$|stop$|end$|(?:fork|partition|if|else|endif|note)(?=\s|$)|note\.)/i.test(value))
      return fail(at, 'This instruction is outside the supported classic Activity source.', 'Use a classic Activity arrow or the canonical workflow model.', 'text-unsupported');

    const arrow = arrowAt(value);
    if (!arrow) return fail(where(at, value.startsWith('"') ? value.length : 0),
      'A classic Activity action needs a transition.', 'Write (*) --> "Action" or connect a named endpoint.');
    const left = slice(value, 0, arrow.offset);
    const receiver = arrowReceiver(value, arrow.offset + arrow.text.length);
    const malformedBar = [left, receiver.target].find(token => token.text.startsWith('==') && !synchronization.test(token.text));
    if (malformedBar) return fail(where(at, malformedBar.offset), 'Malformed synchronization bar.',
      'Use at least two equals signs on each side of one code, for example ===release===.');
    if (receiver.unclosed !== undefined)
      return fail(where(at, receiver.unclosed), 'Unclosed transition caption.', 'Close the arrow caption with ].');
    const source = left.text ? endpoint(left, 'source') : undefined;
    const target = endpoint(receiver.target);
    if (left.text && !source) return fail(where(at, left.offset), 'Malformed source endpoint.', 'Use a quoted action, a name or (*).');
    if (!target) return fail(where(at, receiver.target.offset), 'Malformed target endpoint.', 'Use a quoted action, a name or (*).');
    const incompleteName = source?.nameIssue ?? target.nameIssue;
    if (incompleteName !== undefined) return fail(where(at, incompleteName), 'Malformed classic endpoint name.',
      'Use letters, numbers, underscores and dots in a name. Put descriptive captions in quotes.');
    if (!source && !current) return fail(where(at, receiver.target.offset), 'A leading arrow has no previous endpoint.', 'Start the workflow with (*) --> "Action".');
    const parsedArrow = structuralArrowWithDirection(arrow.text);
    if (parsedArrow.issue) return fail(where(at, arrow.offset + parsedArrow.issue.offset),
      'Unknown Activity arrow direction.', 'Use left, right, up or down in the shaft.');
    const from = source ? identify(source, 'source', at) : current!;
    const to = identify(target, 'target', at);
    const display = receiver.label && readInlineDisplay(receiver.label.text, where(at, receiver.label.offset));
    const path = `edges.${edges.length}`;
    sourceMap[path] = where(at, arrow.offset);
    if (display) mapInlineDisplayOrigins(sourceMap, path + '.label', display);
    // PlantUML legacy Activity “Changing arrow direction”. Relative
    // placement is resolved after the sheet direction. The transition
    // continues to connect the written sender and receiver.
    // https://plantuml.com/activity-diagram-legacy#4c639519b740f443
    const requested = parsedArrow.placement ?? (arrow.text === '->' ? 'right' : undefined);
    if (requested) requestedDirections.set(edges.length,
      { direction: requested, at: where(at, arrow.offset + (parsedArrow.directionOffset ?? 0)) });
    edges.push({ from, to, kind: 'control-flow', ...(display && { label: display.text }) });
    current = to;
  }
  if (opened && !closed) return fail({ line: lines.length, column: (lines.at(-1)?.length ?? 0) + 1 },
    'Expected @enduml.', 'Close the @startuml envelope.');
  for (const [index, request] of requestedDirections) {
    edges[index]!.layout = { direction: direction === 'right' ? lateralHint[request.direction] : request.direction };
    sourceMap[`edges.${index}.layout.direction`] = request.at;
  }
  const document = styles.finish(type, annotations.fields, sizing.finish());
  diagnostics.push(...sizing.diagnostics, ...styles.diagnostics);
  if (styles.error) return { ok: false, diagnostics: [...diagnostics, styles.error], sourceMap };
  return { ok: true, input: { version: 1, type, nodes, edges, ...annotations.fields, ...mainframe.fields, ...document,
    ...(umlVersion !== undefined && { umlVersion }), ...(direction && { direction }) },
    diagnostics, sourceMap, sourceStyleFamily: type };
}
