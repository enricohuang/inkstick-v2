import { withSourceContext, type Diagnostic, type SourceLocation } from './diagnostics.js';
import type { BackgroundPaint, Direction, GraphInput } from './model.js';
import { PaintError, parseBackgroundPaint } from './paint.js';
import { mapInlineDisplayOrigins, matchDisplaySyntax, readInlineDisplay } from './text-display.js';
import { TextDocumentAnnotations } from './text-document-annotations.js';
import { isExportSizingDirective, TextExportSizing } from './text-export-size.js';
import { isMainframeDirective, TextMainframe } from './text-mainframe.js';
import { isPageStyleDirective, TextPageStyles } from './text-page-style.js';
import { structuralArrowWithDirection } from './text-qualified-association.js';
import { lateralHint } from './text-sheet-direction.js';
import type { SourceMap, TextCompilation } from './text-source.js';
import { isUmlEditionDeclaration, readUmlEditionDeclaration } from './text-uml-edition.js';
import { classicWorkflowNoteWord, readClassicWorkflowNote, workflowNoteCloser } from './text-workflow-notes.js';

type WorkflowNode = GraphInput['nodes'][number];
type Family = 'activity' | 'flowchart';
interface Slice { text: string; offset: number }
interface Endpoint extends Slice {
  label: string;
  alias?: string;
  aliasOffset?: number;
  nameIssue?: number;
  bar?: string;
  branch?: { captionOffset: number; quoted: boolean; issue?: number };
}
const branchStart = /^if(?:\s+|$)/i;
const branchEvidence = /\bif(?:\s|$)/i;
const branchEnd = /\s+then(?=\s|$)/i;
const quotedCaption = /^("(?:[^"\\]|\\.)*")/d;
const thenHead = /^then(?=\s|$)/i;
const boundary = /^\(\*(?:top)?\)$/i;
const boundaryEvidence = /\(\*(?:top)?\)/i;
const barEvidence = /={2,}[\p{L}\p{N}_.]+={2,}/u;
const synchronization = /^={2,}([\p{L}\p{N}_.]+)={2,}$/u;
const partitionStart = /^partition(?=\s|$)/i;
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

function readPartition(value: string) {
  const body = slice(value, 'partition'.length);
  const quoted = matchDisplaySyntax(quotedCaption, body.text)?.[1];
  const name = quoted ?? (body.text.startsWith('"') ? undefined : /^[^\s#{]+/.exec(body.text)?.[0]);
  if (name === undefined) return { issue: body.offset };
  const afterName = slice(value, body.offset + name.length);
  const color = /^#[^\s{]+/.exec(afterName.text)?.[0];
  const brace = color ? slice(value, afterName.offset + color.length) : afterName;
  if (!brace.text.startsWith('{')) return { issue: brace.offset };
  const extra = slice(value, brace.offset + 1);
  if (extra.text) return { issue: extra.offset };
  return { name: { text: name, offset: body.offset }, quoted: quoted !== undefined,
    paint: color ? { text: color, offset: afterName.offset } : undefined };
}

/** PlantUML legacy Activity “Branches”. A bare test is display prose.
 * Quoted tests may declare an alias before the then delimiter.
 * https://plantuml.com/activity-diagram-legacy#dfc7e74a2707af63 */
function branchEndpoint(token: Slice): Endpoint | undefined {
  const prefix = branchStart.exec(token.text);
  if (!prefix) return;
  const head = prefix[0].length;
  const body = slice(token.text, head);
  const captionOffset = token.offset + body.offset;
  const quoted = matchDisplaySyntax(quotedCaption, body.text)?.[1];
  if (quoted !== undefined) {
    const afterQuote = slice(body.text, quoted.length);
    const then = thenHead.exec(afterQuote.text);
    if (!afterQuote.text || then) {
      const extra = then && slice(body.text, afterQuote.offset + then[0].length);
      return { ...token, label: quoted, branch: { captionOffset, quoted: true,
        issue: extra && extra.text ? captionOffset + extra.offset : undefined } };
    }
    const delimiter = branchEnd.exec(afterQuote.text);
    const declaration = delimiter && matchDisplaySyntax(quotedEndpoint,
      body.text.slice(0, afterQuote.offset + delimiter.index));
    const alias = declaration?.[2];
    if (alias !== undefined) {
      const aliasOffset = captionOffset + declaration!.indices![2]![0];
      const invalidName = nameIssue(alias, aliasOffset);
      if (invalidName === undefined || !/\s/.test(alias)) {
        const extra = slice(body.text, afterQuote.offset + delimiter!.index + delimiter![0].length);
        return { ...token, label: quoted, alias, aliasOffset, nameIssue: invalidName,
          branch: { captionOffset, quoted: true, issue: extra.text ? captionOffset + extra.offset : undefined } };
      }
    }
  }

  const terminator = branchEnd.exec(body.text);
  const label = body.text.slice(0, terminator?.index ?? body.text.length);
  const extra = terminator && slice(body.text, terminator.index + terminator[0].length);
  const issue = !label || (body.text.startsWith('"') && !terminator) ? captionOffset
    : extra && extra.text ? captionOffset + extra.offset : undefined;
  return { ...token, label, branch: { captionOffset, quoted: false, issue } };
}

function endpoint(token: Slice, side: 'source' | 'target' = 'target'): Endpoint | undefined {
  if (boundary.test(token.text)) return { ...token, label: '' };
  if (side === 'target') {
    const branch = branchEndpoint(token);
    if (branch) return branch;
  }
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

/** PlantUML 1.2026.8 also accepts a named sender followed directly by
 * a test. Detect the division only after a complete sender so that
 * an if inside a quoted name or dotted alias stays part of the name.
 * https://github.com/plantuml/plantuml/releases/tag/v1.2026.8 */
function namedBranch(value: string, arrow?: Slice) {
  for (const match of value.matchAll(/\s+if(?=\s|$)/gi)) {
    const separator = match.index;
    const offset = separator + match[0].length - 2;
    if (arrow && arrow.offset < offset) return;
    const source = endpoint(slice(value, 0, separator), 'source');
    if (!source || source.nameIssue !== undefined || source.bar || boundary.test(source.text) ||
      /^(?:note|partition)(?=[.\s]|$)|^if(?=\s|$)/i.test(source.text)) continue;
    const condition = branchEndpoint(slice(value, offset))!;
    const spaced = /^ +if +/i.test(value.slice(separator));
    return { source, condition, spaced, detached: /^else$/i.test(source.text) };
  }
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
  const hasMarkers = lines.some(row => boundaryEvidence.test(row) || barEvidence.test(row));
  if (!hasMarkers && !lines.some(row => branchEvidence.test(row))) return;
  const compactControl = /^\s*(?:[:|]|(?:start|stop|end|fork|split|repeat|kill|detach)\s*$|(?:if|while|switch)\s*\(|(?:repeat|backward)\s*:)/i;
  const hasCompactControls = lines.some(row => compactControl.test(row));
  let family: Family = 'activity';
  let declared = false;
  for (const raw of lines) {
    const value = raw.trim();
    if (!value || value.startsWith("'") || header.test(value) || sheetDirection.test(value) ||
      isUmlEditionDeclaration(value) || isPageStyleDirective(value) || isMainframeDirective(value) || isExportSizingDirective(value)) continue;
    const selection = explicitFamily.exec(value)?.[1]?.toLowerCase();
    if (selection === 'activity' || selection === 'flowchart') {
      family = selection;
      declared = true;
      continue;
    }
    if (partitionStart.test(value) || classicWorkflowNoteWord.test(value) || workflowNoteCloser.test(value) || value === '}') continue;
    if (boundary.test(value) || synchronization.test(value)) return family;
    if (branchStart.test(value)) {
      const caption = value.slice(2).trimStart();
      // PlantUML compact Activity uses parentheses for its predicates.
      // A bare classic condition can establish the arrow reader when the
      // source has no compact action or flow controls.
      // https://plantuml.com/activity-diagram-beta
      const quoted = caption.startsWith('"');
      if (hasMarkers || (!caption.startsWith('(') && (quoted || (!declared && !hasCompactControls)))) return family;
      return;
    }
    const arrow = arrowAt(value);
    if ((!declared || hasMarkers) && namedBranch(value, arrow)) return family;
    if (!arrow) return;
    const from = slice(value, 0, arrow.offset);
    const { target } = arrowReceiver(value, arrow.offset + arrow.text.length);
    if (boundary.test(from.text) || boundary.test(target.text) ||
        synchronization.test(from.text) || synchronization.test(target.text)) return family;
    const receiver = endpoint(target);
    if ((from.text && !endpoint(from, 'source')) || !receiver) return;
    if (receiver.branch && (!declared || hasMarkers)) return family;
  }
}

export function compileLegacyWorkflow(lines: readonly string[], type: Family): TextCompilation {
  const nodes: WorkflowNode[] = [];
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
    const standalone = branchEndpoint({ text: value, offset: 0 });
    const named = standalone ? undefined : namedBranch(value, arrow);
    const tokens = standalone ? [standalone] : named ? [named.source, named.condition] : arrow
      ? [endpoint(slice(value, 0, arrow.offset), 'source'), endpoint(arrowReceiver(value, arrow.offset + arrow.text.length).target)]
      : [];
    for (const token of tokens) if (token?.alias) aliases.add(token.alias);
  }

  const branches: { id: string; at: SourceLocation }[] = [];
  const partitions = new Map<string, { node: WorkflowNode; index: number }>();
  const scopes: { id: string; at: SourceLocation }[] = [];
  let current: string | undefined;
  let direction: Direction | undefined;
  let umlVersion: string | undefined;
  let serial = 0;
  let opened = false, closed = false;

  const where = (at: SourceLocation, offset: number) => ({ ...at, column: at.column + offset });
  const fail = (location: SourceLocation, message: string, hint: string, code = 'text-syntax'): TextCompilation =>
    ({ ok: false, diagnostics: [...diagnostics, withSourceContext({ severity: 'error', code, path: '$', location, message, hint }, lines)], sourceMap });

  function literalBackground(value: string, at: SourceLocation): BackgroundPaint | TextCompilation {
    const hint = 'Use a CSS color or a two-stop gradient after #.';
    try {
      return parseBackgroundPaint(value, true) ??
        fail(at, 'Unknown classic background color.', hint, 'text-unsupported');
    } catch (error) {
      if (!(error instanceof PaintError)) throw error;
      return fail(where(at, error.offset), error.message, hint, error.unsupported ? 'text-unsupported' : 'text-syntax');
    }
  }

  function allocateId(): string {
    let id: string;
    do { id = '_legacy_' + ++serial; } while (aliases.has(id));
    return id;
  }

  function identify(token: Endpoint, end: 'source' | 'target', location: SourceLocation): string {
    const marker = boundary.test(token.text);
    const at = where(location, token.offset);
    const captionAt = token.branch ? where(location, token.branch.captionOffset) : at;
    const display = marker || token.bar ? undefined
      : readInlineDisplay(token.label, captionAt, token.branch?.quoted ?? token.label.startsWith('"'));
    // PlantUML legacy Activity “Synchronization” addresses one bar by
    // its code. A matching action caption has its own identity.
    // https://plantuml.com/activity-diagram-legacy#454c65346b592d2a
    const key = token.bar ? '\0synchronization:' + token.bar : marker ? '\0' + end
      : token.alias ?? (token.branch ? undefined : display!.text);
    const aliasLocation = token.aliasOffset === undefined ? undefined : where(location, token.aliasOffset);
    if (token.alias?.startsWith('_')) diagnostics.push(withSourceContext({
      severity: 'warning', code: 'legacy-alias-extension', path: '$', location: aliasLocation!,
      message: 'A leading underscore uses the classic source alias extension.',
      hint: 'Use a letter or number first for portable source.',
    }, lines));
    const existing = key === undefined ? undefined : references.get(key);
    if (existing) return existing;
    // Pinned PlantUML 1.2026.8 accepts literal dotted, numeric and Unicode
    // source identities. Preserve their single segment while assigning a
    // safe endpoint ID. A dot here has no port or namespace meaning.
    // https://github.com/plantuml/plantuml/releases/tag/v1.2026.8
    const id = token.alias && backendId.test(token.alias) ? token.alias : allocateId();
    if (key !== undefined) references.set(key, id);
    const kind = token.branch ? 'decision' : token.bar ? 'synchronization' : marker ? type === 'flowchart' ? 'terminator' : end === 'source' ? 'initial' : 'final'
      : type === 'flowchart' ? 'process' : 'action';
    const label = token.bar ? '' : marker ? type === 'flowchart' ? end === 'source' ? 'Start' : 'End' : '' : display!.text;
    const path = `nodes.${nodes.length}`;
    sourceMap[path] = at;
    const qualifiedName = token.alias && token.alias !== id ? [token.alias] : undefined;
    if (aliasLocation) sourceMap[path + (qualifiedName ? '.qualifiedName.0' : '.id')] = aliasLocation;
    if (display) mapInlineDisplayOrigins(sourceMap, path + '.label', display);
    const owner = scopes.at(-1);
    nodes.push({ id, kind, label, ...(qualifiedName && { qualifiedName }), ...(owner && { parent: owner.id }) });
    return id;
  }

  function checkBranch(token: Endpoint, location: SourceLocation): TextCompilation | undefined {
    if (token.branch?.issue !== undefined) return fail(where(location, token.branch.issue),
      'Malformed classic branch condition.', 'Write if "Condition" then and put each transition on its own line.');
    if (token.branch && branches.length >= 20) return fail(where(location, token.offset),
      'Use at most 20 nested activity branches.', 'Finish a branch with endif before opening another.');
  }

  function link(from: string, to: string, at: SourceLocation, caption?: Slice, captionLine = at) {
    const display = caption && readInlineDisplay(caption.text, where(captionLine, caption.offset));
    const path = `edges.${edges.length}`;
    sourceMap[path] = at;
    if (display) mapInlineDisplayOrigins(sourceMap, path + '.label', display);
    edges.push({ from, to, kind: 'control-flow', ...(display && { label: display.text }) });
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

    if (partitionStart.test(value)) {
      const header = readPartition(value);
      if (!header.name) return fail(where(at, header.issue), 'Malformed classic partition.',
        'Write partition "Title" {, followed by activities and a closing brace.');
      if (scopes.length >= 20) return fail(at, 'Use at most 20 nested partitions.',
        'Close the current partition before opening another.');
      const display = readInlineDisplay(header.name.text, where(at, header.name.offset), header.quoted);
      const parent = scopes.at(-1)?.id;
      // PlantUML legacy Activity “Partition” opens a lexical container.
      // Reopening it uses the same parent and name. Endpoints are global
      // and keep the owner from their first appearance. UML 2.5.1
      // §15.6.4.1 uses partition notation to show groups of activity nodes.
      // https://plantuml.com/activity-diagram-legacy#3349300356cb3141
      const key = JSON.stringify([parent, display.text]);
      let record = partitions.get(key);
      if (!record) {
        const node: WorkflowNode = { id: allocateId(), kind: 'group', label: display.text,
          containerShape: 'partition', ...(parent && { parent }) };
        record = { node, index: nodes.length };
        nodes.push(node);
        partitions.set(key, record);
        sourceMap[`nodes.${record.index}`] = at;
        mapInlineDisplayOrigins(sourceMap, `nodes.${record.index}.label`, display);
      }
      if (header.paint) {
        const colorAt = where(at, header.paint.offset);
        const background = literalBackground(header.paint.text, colorAt);
        if (typeof background !== 'string' && 'ok' in background) return background;
        record.node.style = { background, fill: 'solid' };
        sourceMap[`nodes.${record.index}.style.background`] = colorAt;
      }
      scopes.push({ id: record.node.id, at });
      continue;
    }
    if (value === '}') {
      if (!scopes.pop()) return fail(at, 'Closing brace has no open classic partition.',
        'Open a partition with partition "Title" {.');
      continue;
    }

    if (classicWorkflowNoteWord.test(value)) {
      const note = readClassicWorkflowNote(lines, index, value, at);
      if ('severity' in note) return { ok: false, diagnostics: [...diagnostics, note], sourceMap };
      // OMG UML 2.5.1 §7.2.3.2 gives a Comment an annotatedElement.
      // In classic Activity that element is the current endpoint.
      // A note before any transition selects the shared initial node.
      // The comment itself leaves the transition cursor at that node.
      // https://www.omg.org/spec/UML/2.5.1/PDF
      current ??= identify({ text: '(*)', label: '', offset: 0 }, 'source', at);
      const parent = scopes.at(-1)?.id;
      const path = `nodes.${nodes.length}`;
      const node: WorkflowNode = { id: allocateId(), kind: 'note', label: note.caption,
        attachment: { of: current, position: note.side, floating: false }, ...(parent && { parent }) };
      sourceMap[path] = at;
      const rows = note.rows.flatMap(display => display.rows);
      const columns = note.rows.flatMap(display => display.columns);
      mapInlineDisplayOrigins(sourceMap, path + '.label', { text: note.caption, location: rows[0] ?? at, rows, columns });
      if (note.paint) {
        const colorAt = where(at, note.paint.offset);
        const background = literalBackground(note.paint.value, colorAt);
        if (typeof background !== 'string' && 'ok' in background) return background;
        node.style = { background, fill: 'solid' };
        sourceMap[path + '.style.background'] = colorAt;
      }
      nodes.push(node);
      index = note.end;
      continue;
    }
    if (/^else$/i.test(value)) {
      const branch = branches.at(-1);
      if (!branch) return fail(at, 'else has no open classic branch.', 'Open a branch with if "Condition" then.');
      current = branch.id;
      continue;
    }
    if (/^end\s*if$/i.test(value)) {
      // PlantUML legacy Activity “More on Branches”. The decision is the
      // origin of each alternative. Closing the scope preserves the last
      // endpoint, so a shared continuation needs authored transitions.
      // https://plantuml.com/activity-diagram-legacy#1f752f140f1c0406
      if (!branches.pop()) return fail(at, 'endif has no open classic branch.', 'Open a branch with if "Condition" then.');
      continue;
    }
    const arrow = arrowAt(value);
    const standalone = branchEndpoint({ text: value, offset: 0 });
    const named = standalone ? undefined : namedBranch(value, arrow);
    const opener = standalone ?? named?.condition;
    if (opener) {
      const conditionAt = where(at, opener.offset);
      const problem = checkBranch(opener, at);
      if (problem) return problem;
      if (named && !named.spaced && !named.detached) return fail(conditionAt,
        'A named classic condition requires spaces around if.', 'Use ASCII spaces or connect to if with an explicit arrow.');
      if (opener.nameIssue !== undefined) return fail(where(at, opener.nameIssue),
        'Malformed classic branch alias.', 'Use letters, numbers, underscores and dots in an alias.');
      const from = named ? identify(named.source, 'source', at) : current;
      const to = identify(opener, 'target', at);
      if (from) link(from, to, conditionAt);
      current = to;
      branches.push({ id: to, at: conditionAt });
      if (named) {
        // PlantUML's same-line else if treats else as a literal sender.
        // Separate commands reset to the outer decision before opening
        // the next test. Keep the native topology and locate the warning.
        // https://plantuml.com/activity-diagram-legacy#1f752f140f1c0406
        diagnostics.push(withSourceContext({
          severity: 'warning', code: named.detached ? 'legacy-else-if' : 'legacy-source-if', path: '$', location: at,
          message: named.detached ? 'Same-line else if creates a detached action named else.'
            : 'The leading endpoint is the sender of a new classic decision.',
          hint: named.detached ? 'Put else and if on separate lines to branch from the previous decision.'
            : 'Use an explicit arrow from the named activity to the condition.',
        }, lines));
        if (!named.spaced) diagnostics.push(withSourceContext({
          severity: 'warning', code: 'legacy-if-spacing-extension', path: '$', location: conditionAt,
          message: 'Whitespace around this test uses the classic source extension.',
          hint: 'Use ASCII spaces around if for native portability.',
        }, lines));
      }
      continue;
    }
    if (boundary.test(value) || synchronization.test(value)) {
      current = identify(endpoint({ text: value, offset: 0 })!, 'source', at);
      continue;
    }
    // Native note and partition keywords retain command precedence
    // before a dot in an unquoted sender. Quotes select the literal name.
    if (/^partition\./i.test(value)) {
      return fail(where(at, arrow ? arrow.offset + 1 : 0), 'Expected a classic partition declaration.',
        'Quote the endpoint if partition is part of its literal name.');
    }
    if (/^(?:[:|]|start$|stop$|end$|(?:fork|partition|if|else|endif|note)(?=\s|$)|note\.)/i.test(value))
      return fail(at, 'This instruction is outside the supported classic Activity source.', 'Use a classic Activity arrow or the canonical workflow model.', 'text-unsupported');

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
    const problem = checkBranch(target, at);
    if (problem) return problem;
    const incompleteName = source?.nameIssue ?? target.nameIssue;
    if (incompleteName !== undefined) return fail(where(at, incompleteName), 'Malformed classic endpoint name.',
      'Use letters, numbers, underscores and dots in a name. Put descriptive captions in quotes.');
    if (!source && !current) return fail(where(at, receiver.target.offset), 'A leading arrow has no previous endpoint.', 'Start the workflow with (*) --> "Action".');
    const parsedArrow = structuralArrowWithDirection(arrow.text);
    if (parsedArrow.issue) return fail(where(at, arrow.offset + parsedArrow.issue.offset),
      'Unknown Activity arrow direction.', 'Use left, right, up or down in the shaft.');
    const from = source ? identify(source, 'source', at) : current!;
    const to = identify(target, 'target', at);
    // PlantUML legacy Activity “Changing arrow direction”. Relative
    // placement is resolved after the sheet direction. The transition
    // continues to connect the written sender and receiver.
    // https://plantuml.com/activity-diagram-legacy#4c639519b740f443
    const requested = parsedArrow.placement ?? (arrow.text === '->' ? 'right' : undefined);
    if (requested) requestedDirections.set(edges.length,
      { direction: requested, at: where(at, arrow.offset + (parsedArrow.directionOffset ?? 0)) });
    link(from, to, where(at, arrow.offset), receiver.label, at);
    current = to;
    if (target.branch) branches.push({ id: to, at: where(at, target.offset) });
  }
  if (opened && !closed) return fail({ line: lines.length, column: (lines.at(-1)?.length ?? 0) + 1 },
    'Expected @enduml.', 'Close the @startuml envelope.');
  for (const [index, request] of requestedDirections) {
    edges[index]!.layout = { direction: direction === 'right' ? lateralHint[request.direction] : request.direction };
    sourceMap[`edges.${index}.layout.direction`] = request.at;
  }
  const unclosed = scopes.at(-1);
  if (unclosed) return fail(unclosed.at, 'Unclosed classic partition.', 'Add a closing brace for this partition.');
  for (const branch of branches) diagnostics.push(withSourceContext({
    severity: 'warning', code: 'legacy-open-branch', path: '$', location: branch.at,
    message: 'The classic Activity branch is still open.', hint: 'Add endif to make the scope explicit.',
  }, lines));
  const document = styles.finish(type, annotations.fields, sizing.finish());
  diagnostics.push(...sizing.diagnostics, ...styles.diagnostics);
  if (styles.error) return { ok: false, diagnostics: [...diagnostics, styles.error], sourceMap };
  return { ok: true, input: { version: 1, type, nodes, edges, ...annotations.fields, ...mainframe.fields, ...document,
    ...(umlVersion !== undefined && { umlVersion }), ...(direction && { direction }) },
    diagnostics, sourceMap, sourceStyleFamily: type, sourceActivityDialect: 'legacy' };
}
