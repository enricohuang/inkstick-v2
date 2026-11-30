import { withSourceContext, type Diagnostic, type SourceLocation } from './diagnostics.js';
import type { BackgroundPaint, Direction, GraphInput, ViewRule } from './model.js';
import { PaintError, parseBackgroundPaint } from './paint.js';
import { mapInlineDisplayOrigins, maskDisplayPunctuation, matchDisplaySyntax, readInlineDisplay } from './text-display.js';
import { TextDocumentAnnotations } from './text-document-annotations.js';
import { isExportSizingDirective, TextExportSizing } from './text-export-size.js';
import { isMainframeDirective, TextMainframe } from './text-mainframe.js';
import { isPageStyleDirective, TextPageStyles } from './text-page-style.js';
import { readGraphArrowOptions } from './text-graph-arrow-options.js';
import { compactDirection } from './text-qualified-association.js';
import { lateralHint } from './text-sheet-direction.js';
import type { SourceMap, TextCompilation } from './text-source.js';
import { isUmlEditionDeclaration, readUmlEditionDeclaration } from './text-uml-edition.js';
import { classicWorkflowNoteWord, readClassicWorkflowNote, workflowNoteCloser } from './text-workflow-notes.js';

type WorkflowNode = GraphInput['nodes'][number];
type Family = 'activity' | 'flowchart';
interface Slice { text: string; offset: number }
interface ArrowToken extends Slice { issue?: { offset: number; unclosed: boolean } }
type Locate = (offset: number) => SourceLocation;
interface Endpoint extends Slice {
  label: string;
  alias?: string;
  aliasOffset?: number;
  nameIssue?: number;
  suffixIssue?: number;
  bar?: string;
  bare?: true;
  paint?: Slice;
  background?: BackgroundPaint;
  stereotype?: Slice;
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
const shaftLetters = /^[a-z.-]*/i;
const completeShaft = /^([-.]+)([a-z]+)?[-.]*>$/i;
const quotedEndpoint = /^("(?:[^"\\]|\\.)*")(?:\s+as\s+(.+))?$/diu;
const bareName = /^[\p{L}\p{N}_][\p{L}\p{N}_.]*/u;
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

function actionSuffix(token: Endpoint, start: number, quoted: boolean): Endpoint {
  let rest = slice(token.text, start);
  while (rest.text) {
    const begin = rest.offset;
    if (/^as(?=\s|$)/i.test(rest.text)) {
      if (!quoted) return { ...token, suffixIssue: token.offset + begin };
      if (token.paint || token.stereotype) return { ...token, suffixIssue: token.offset + begin + 2 };
      const name = slice(token.text, begin + 2);
      const alias = namePrefix.exec(name.text)?.[0];
      if (!alias || token.alias) return { ...token, suffixIssue: token.offset + name.offset };
      token.alias = alias;
      token.aliasOffset = token.offset + name.offset;
      rest = slice(token.text, name.offset + alias.length);
    } else if (rest.text.startsWith('<<')) {
      const close = rest.text.indexOf('>>', 2);
      if (close === -1) return { ...token, suffixIssue: token.offset + begin };
      const group = slice(rest.text, 2, close);
      token.stereotype = { text: group.text, offset: token.offset + begin + group.offset };
      rest = slice(token.text, begin + close + 2);
    } else if (rest.text.startsWith('#')) {
      const color = /^#[^\s<>]+/.exec(rest.text)?.[0];
      if (!color) return { ...token, suffixIssue: token.offset + begin };
      token.paint = { text: color, offset: token.offset + begin };
      rest = slice(token.text, begin + color.length);
    } else {
      return { ...token, suffixIssue: token.offset + begin };
    }
  }
  return token;
}

function bareReceiver(token: Slice): Endpoint {
  let label = token.text;
  const color = /\s+(#[^\s<>]+)$/.exec(label);
  const paint = color && { text: color[1]!, offset: token.offset + label.length - color[1]!.length };
  if (color) label = label.slice(0, color.index);
  let stereotype: Slice | undefined;
  // In a bare receiver only a terminal angle group selects a stereotype.
  // Earlier angle groups remain display prose and keep their own identity.
  if (label.endsWith('>>')) {
    const begin = label.indexOf('<<'), end = label.indexOf('>>', begin + 2);
    if (begin >= 0) {
      const group = slice(label, begin + 2, end);
      if (group.text) {
        stereotype = { text: group.text, offset: token.offset + group.offset };
        label = label.slice(0, begin).trimEnd();
      }
    }
  }
  return { ...token, label, bare: true, paint: paint ?? undefined, stereotype };
}

function endpoint(token: Slice, side: 'source' | 'target' = 'target'): Endpoint | undefined {
  if (boundary.test(token.text)) return { ...token, label: '' };
  if (side === 'target') {
    const branch = branchEndpoint(token);
    if (branch) return branch;
  }
  const bar = synchronization.exec(token.text)?.[1];
  if (bar) return { ...token, label: '', bar };
  const quote = matchDisplaySyntax(quotedCaption, token.text)?.[1];
  if (quote !== undefined) return actionSuffix({ ...token, label: quote }, quote.length, true);
  const name = bareName.exec(token.text)?.[0];
  if (name) return side === 'target' ? bareReceiver(token) : actionSuffix({ ...token, label: name }, name.length, false);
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
    if (!source || source.nameIssue !== undefined || source.suffixIssue !== undefined || source.paint || source.stereotype || source.bar || boundary.test(source.text) ||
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
function arrowAt(value: string): ArrowToken | undefined {
  const syntax = maskDisplayPunctuation(value);
  let quoted = false;
  for (let offset = 0; offset < value.length; offset++) {
    const char = syntax[offset];
    if (quoted && char === '\\') {
      offset++;
    } else if (char === '"') {
      quoted = !quoted;
    } else if (!quoted && (char === '-' || char === '.')) {
      // Dots inside an unquoted sender participate in its literal name.
      if (char === '.' && /[\p{L}\p{N}_.]/u.test(syntax[offset - 1] ?? '') && syntax[offset + 1] !== '>') continue;
      let end = offset + shaftLetters.exec(syntax.slice(offset))![0].length;
      let styled = false;
      while (syntax[end] === '[') {
        const close = syntax.indexOf(']', end + 1);
        if (styled || close === -1) return { text: value.slice(offset), offset, issue: { offset: end, unclosed: close === -1 } };
        styled = true;
        end = close + 1 + shaftLetters.exec(syntax.slice(close + 1))![0].length;
      }
      if (syntax[end] === '>') return { text: value.slice(offset, end + 1), offset };
      offset = end - 1;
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

function quotedSlots(value: string): number[] {
  const startOfCaption = (token: Slice): number[] => {
    const branch = branchStart.exec(token.text);
    const body = branch ? slice(token.text, branch[0].length) : { text: token.text, offset: 0 };
    return body.text.startsWith('"') ? [token.offset + body.offset] : [];
  };
  if (partitionStart.test(value)) return startOfCaption(slice(value, 'partition'.length));
  if (branchStart.test(value)) return startOfCaption({ text: value, offset: 0 });
  const result = value.startsWith('"') ? [0] : [];
  const arrow = arrowAt(value);
  const named = namedBranch(value, arrow);
  const receiver = named?.condition ?? (arrow && arrowReceiver(value, arrow.offset + arrow.text.length).target);
  if (receiver) result.push(...startOfCaption(receiver));
  return result;
}

/** PlantUML legacy Activity “Long action description” permits physical
 * rows inside quotes. The statement's opening margin is structural.
 * Additional indentation belongs to the display text. Track each row
 * so closing aliases, transition captions and display units retain
 * their own physical source locations.
 * https://plantuml.com/activity-diagram-legacy#210baebc58d1cd3b */
function readClassicStatement(lines: readonly string[], first: number, physical = lines) {
  const raw = lines[first]!;
  const margin = raw.slice(0, raw.length - raw.trimStart().length);
  const origins = [{ offset: 0, line: first + 1, column: margin.length + 1 }];
  let text = raw.trim(), end = first;
  const locate: Locate = offset => {
    let lo = 0, hi = origins.length;
    while (lo + 1 < hi) {
      const mid = Math.floor((lo + hi) / 2);
      if (origins[mid]!.offset <= offset) lo = mid;
      else hi = mid;
    }
    const row = origins[lo]!;
    return { line: row.line, column: row.column + offset - row.offset };
  };

  let scanned = 0;
  for (let start = quotedSlots(text).find(offset => offset >= scanned);
    start !== undefined; start = quotedSlots(text).find(offset => offset >= scanned)) {
    const close = maskDisplayPunctuation(text).indexOf('"', start + 1);
    if (close >= 0) {
      if (text[close - 1] === '\\') return { text, end, locate, quoteIssue: { offset: close, escaped: true } };
      scanned = close + 1;
      continue;
    }
    const chunks = [text];
    let length = text.length;
    while (end + 1 < physical.length && !/^@enduml$/i.test(physical[end + 1]!.trim())) {
      const next = physical[++end]!;
      const indent = next.startsWith(margin) ? margin.length : 0;
      const body = next.slice(indent);
      const offset = length + 1;
      origins.push({ offset, line: end + 1, column: indent + 1 });
      chunks.push(body);
      length += 1 + body.length;
      const closing = maskDisplayPunctuation(body).indexOf('"');
      if (closing < 0) continue;
      text = chunks.join('\n');
      if (body[closing - 1] === '\\')
        return { text, end, locate, quoteIssue: { offset: offset + closing, escaped: true } };
      scanned = offset + closing + 1;
      break;
    }
    if (scanned <= start) return { text, end, locate, quoteIssue: { offset: start, escaped: false } };
  }
  return { text, end, locate };
}

const logicalDisplay = (text: string, offset: number, quoted = false) =>
  readInlineDisplay(text, { line: 1, column: offset }, quoted);

function showAngleProse(display: ReturnType<typeof logicalDisplay>) {
  const columns = display.columns.map(row => [...row]);
  const text = display.text.split('\n').map((line, row) => {
    const groups = [...line.matchAll(/<<([^<>]+)>>/g)];
    // Each glyph keeps one of the original angle delimiters' positions.
    for (const group of groups.reverse()) {
      columns[row]!.splice(group.index + group[0].length - 1, 1);
      columns[row]!.splice(group.index + 1, 1);
    }
    return line.replace(/<<([^<>]+)>>/g, '«$1»');
  }).join('\n');
  return { ...display, text, columns };
}

/** Isolate the source dialect from ordinary sequence messages and Use Case
 * parentheses. A bare or connected classic endpoint supplies the signal.
 * A preceding plausible arrow can acquire its meaning from a later endpoint.
 * https://plantuml.com/activity-diagram-legacy#caf5d1bdc45131ae */
export function legacyWorkflowFamily(lines: readonly string[], physical = lines): Family | undefined {
  const hasMarkers = lines.some(row => boundaryEvidence.test(row) || barEvidence.test(row));
  if (!hasMarkers && !lines.some(row => branchEvidence.test(row) || /^\s*"/.test(row))) return;
  const compactControl = /^\s*(?:[:|]|(?:start|stop|end|fork|split|repeat|kill|detach)\s*$|(?:if|while|switch)\s*\(|(?:repeat|backward)\s*:)/i;
  const hasCompactControls = lines.some(row => compactControl.test(row));
  let family: Family = 'activity';
  let declared = false;
  for (let index = 0; index < lines.length; index++) {
    const row = lines[index]!.trim();
    if (!row || row.startsWith("'") || header.test(row) || sheetDirection.test(row) ||
      isUmlEditionDeclaration(row) || isPageStyleDirective(row) || isMainframeDirective(row) || isExportSizingDirective(row)) continue;
    if (classicWorkflowNoteWord.test(row)) {
      const note = readClassicWorkflowNote(lines, index, row, { line: index + 1, column: 1 });
      if (!('severity' in note)) index = note.end;
      continue;
    }
    // The detector masks independent note and document bodies. Once
    // a quoted caption starts, its continuation still belongs to it.
    const { text: value, end } = readClassicStatement(lines, index, physical);
    index = end;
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
  const styles = new TextPageStyles(lines, sourceMap, { classicActivity: true });
  const sizing = new TextExportSizing(lines, sourceMap);
  const references = new Map<string, { node: WorkflowNode; index: number }>();
  const hiddenStereotypes = new Map<string, ViewRule>();
  const requestedDirections = new Map<number, { direction: Direction; at: SourceLocation }>();
  // Keep generated IDs disjoint from every authored identifier,
  // including future aliases and identifier-like text in literal bodies.
  const reservedIds = new Set(lines.flatMap(row => row.match(/[a-z_][a-z0-9_]*/gi) ?? []));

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
    do { id = '_legacy_' + ++serial; } while (reservedIds.has(id));
    return id;
  }

  function identify(token: Endpoint, end: 'source' | 'target', locate: Locate): string {
    const marker = boundary.test(token.text);
    const at = locate(token.offset);
    const captionOffset = token.branch?.captionOffset ?? token.offset;
    const display = marker || token.bar ? undefined
      : logicalDisplay(token.label, captionOffset, token.branch?.quoted ?? token.label.startsWith('"'));
    // PlantUML legacy Activity “Synchronization” addresses one bar by
    // its code. A matching action caption has its own identity.
    // https://plantuml.com/activity-diagram-legacy#454c65346b592d2a
    const key = token.bar ? '\0synchronization:' + token.bar : marker ? '\0' + end
      : token.alias ?? (token.branch ? undefined : display!.text);
    const aliasLocation = token.aliasOffset === undefined ? undefined : locate(token.aliasOffset);
    if (token.alias?.startsWith('_')) diagnostics.push(withSourceContext({
      severity: 'warning', code: 'legacy-alias-extension', path: '$', location: aliasLocation!,
      message: 'A leading underscore uses the classic source alias extension.',
      hint: 'Use a letter or number first for portable source.',
    }, lines));
    let record = key === undefined ? undefined : references.get(key);
    if (!record) {
      // PlantUML 1.2026.8 treats dotted, numeric and Unicode source
      // names as one identity segment. Allocate a safe endpoint ID
      // while preserving that single authored name.
      // https://github.com/plantuml/plantuml/releases/tag/v1.2026.8
      const id = token.alias && backendId.test(token.alias) ? token.alias : allocateId();
      const kind = token.branch ? 'decision' : token.bar ? 'synchronization' : marker
        ? type === 'flowchart' ? 'terminator' : end === 'source' ? 'initial' : 'final'
        : type === 'flowchart' ? 'process' : 'action';
      const caption = display && (token.bare ? showAngleProse(display) : display);
      const label = caption?.text ?? (marker && type === 'flowchart' ? end === 'source' ? 'Start' : 'End' : '');
      const qualifiedName = token.alias && token.alias !== id ? [token.alias] : undefined;
      const owner = scopes.at(-1);
      const node: WorkflowNode =
        { id, kind, label, ...(qualifiedName && { qualifiedName }), ...(owner && { parent: owner.id }) };
      const index = nodes.length, path = `nodes.${index}`;
      sourceMap[path] = at;
      if (aliasLocation) sourceMap[path + (qualifiedName ? '.qualifiedName.0' : '.id')] = aliasLocation;
      if (caption) mapInlineDisplayOrigins(sourceMap, path + '.label', caption, row => locate(row.column));
      record = { node, index };
      nodes.push(node);
      if (key !== undefined) references.set(key, record);
    }
    const { node, index } = record;
    const path = `nodes.${index}`;
    if (display?.alignment) {
      node.headerTextStyle = { alignment: display.alignment.value };
      sourceMap[path + '.headerTextStyle.alignment'] = locate(display.alignment.location.column);
    }
    // The first declaration owns the endpoint and caption. Later
    // decorations may update its paint and its hidden stereotype.
    // The PlantUML 1.2026.8 presentation convention leaves this
    // selector hidden. UML 2.5.1 §12.3.3.3 defines Profile application.
    // https://github.com/plantuml/plantuml/releases/tag/v1.2026.8
    // https://www.omg.org/spec/UML/2.5.1/PDF
    if (token.stereotype?.text) {
      node.stereotype = logicalDisplay(token.stereotype.text, token.stereotype.offset).text;
      sourceMap[path + '.stereotype'] = locate(token.stereotype.offset);
      if (!hiddenStereotypes.has(node.id)) {
        sourceMap[`viewRules.${hiddenStereotypes.size}`] = at;
        hiddenStereotypes.set(node.id, { action: 'hide', area: 'stereotype', selector: { kind: 'id', value: node.id } });
      }
    }
    if (token.background && token.paint) {
      node.style = { background: token.background, fill: 'solid' };
      sourceMap[path + '.style.background'] = locate(token.paint.offset);
    }
    return node.id;
  }

  function checkEndpoint(token: Endpoint, locate: Locate): TextCompilation | undefined {
    if (token.branch?.issue !== undefined) return fail(locate(token.branch.issue),
      'Malformed classic branch condition.', 'Write if "Condition" then and put each transition on its own line.');
    if (token.branch && branches.length >= 20) return fail(locate(token.offset),
      'Use at most 20 nested activity branches.', 'Finish a branch with endif before opening another.');
    const issue = token.suffixIssue ?? token.nameIssue;
    if (issue !== undefined) return fail(locate(issue), 'Malformed classic endpoint or decoration.',
      'Quote descriptive captions. Put the alias before a stereotype and background color.');
    if (token.paint) {
      const background = literalBackground(token.paint.text, locate(token.paint.offset));
      if (typeof background !== 'string' && 'ok' in background) return background;
      token.background = background;
    }
  }

  function link(from: string, to: string, offset: number, locate: Locate, caption?: Slice) {
    const display = caption && logicalDisplay(caption.text, caption.offset);
    const path = `edges.${edges.length}`;
    sourceMap[path] = locate(offset);
    if (display) mapInlineDisplayOrigins(sourceMap, path + '.label', display, row => locate(row.column));
    const edge: NonNullable<GraphInput['edges']>[number] =
      { from, to, kind: 'control-flow', ...(display && { label: display.text }) };
    edges.push(edge);
    return edge;
  }

  for (let index = 0; index < lines.length; index++) {
    const raw = lines[index]!;
    let value = raw.trim();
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

    const statement = readClassicStatement(lines, index);
    const { locate, quoteIssue } = statement;
    if (quoteIssue) return fail(locate(quoteIssue.offset),
      quoteIssue.escaped ? 'Classic Activity captions use entities for embedded quotes.' : 'Unclosed classic Activity caption.',
      quoteIssue.escaped ? 'Write &quot; inside the caption.' : 'Close the caption with a double quote.');
    value = statement.text;
    index = statement.end;

    if (partitionStart.test(value)) {
      const header = readPartition(value);
      if (!header.name) return fail(locate(header.issue), 'Malformed classic partition.',
        'Write partition "Title" {, followed by activities and a closing brace.');
      if (scopes.length >= 20) return fail(at, 'Use at most 20 nested partitions.',
        'Close the current partition before opening another.');
      const display = logicalDisplay(header.name.text, header.name.offset, header.quoted);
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
        mapInlineDisplayOrigins(sourceMap, `nodes.${record.index}.label`, display, row => locate(row.column));
      }
      if (header.paint) {
        const colorAt = locate(header.paint.offset);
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
      current ??= identify({ text: '(*)', label: '', offset: 0 }, 'source', locate);
      const parent = scopes.at(-1)?.id;
      const path = `nodes.${nodes.length}`;
      const node: WorkflowNode = { id: allocateId(), kind: 'note', label: note.caption,
        attachment: { of: current, position: note.side, floating: false }, ...(parent && { parent }) };
      sourceMap[path] = at;
      const rows = note.rows.flatMap(display => display.rows);
      const columns = note.rows.flatMap(display => display.columns);
      mapInlineDisplayOrigins(sourceMap, path + '.label', { text: note.caption, location: rows[0] ?? at, rows, columns });
      if (note.paint) {
        const colorAt = locate(note.paint.offset);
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
      const conditionAt = locate(opener.offset);
      const problem = checkEndpoint(opener, locate);
      if (problem) return problem;
      if (named && !named.spaced && !named.detached) return fail(conditionAt,
        'A named classic condition requires spaces around if.', 'Use ASCII spaces or connect to if with an explicit arrow.');
      const from = named ? identify(named.source, 'source', locate) : current;
      const to = identify(opener, 'target', locate);
      if (from) link(from, to, opener.offset, locate);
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
      current = identify(endpoint({ text: value, offset: 0 })!, 'source', locate);
      continue;
    }
    // Native note and partition keywords retain command precedence
    // before a dot in an unquoted sender. Quotes select the literal name.
    if (/^partition\./i.test(value)) {
      return fail(locate(arrow ? arrow.offset + 1 : 0), 'Expected a classic partition declaration.',
        'Quote the endpoint if partition is part of its literal name.');
    }
    if (/^(?:[:|]|start$|stop$|end$|(?:fork|partition|if|else|endif|note)(?=\s|$)|note\.)/i.test(value))
      return fail(at, 'This instruction is outside the supported classic Activity source.', 'Use a classic Activity arrow or the canonical workflow model.', 'text-unsupported');

    if (!arrow) return fail(locate(value.startsWith('"') ? value.length : 0),
      'A classic Activity action needs a transition.', 'Write (*) --> "Action" or connect a named endpoint.');
    if (arrow.issue) return fail(locate(arrow.issue.offset),
      arrow.issue.unclosed ? 'Unclosed classic arrow style.' : 'A classic arrow has one style block.',
      'Use one [#color,dashed] style block before the arrow head.');
    const options = readGraphArrowOptions(arrow.text, 'classic-activity');
    if (options && 'code' in options) return fail(locate(arrow.offset + options.offset), options.message, options.hint, options.code);
    const shape = options?.shape ?? arrow.text;
    const shaft = completeShaft.exec(shape);
    const namedDirection = shaft?.[2] && compactDirection(shaft[2]);
    if (!shaft || (shaft[2] && !namedDirection)) return fail(locate(arrow.offset),
      'Invalid classic Activity arrow.', 'Use left, right, up or down in the shaft.');
    const left = slice(value, 0, arrow.offset);
    const receiver = arrowReceiver(value, arrow.offset + arrow.text.length);
    const malformedBar = [left, receiver.target].find(token => token.text.startsWith('==') && !synchronization.test(token.text));
    if (malformedBar) return fail(locate(malformedBar.offset), 'Malformed synchronization bar.',
      'Use at least two equals signs on each side of one code, for example ===release===.');
    if (receiver.unclosed !== undefined)
      return fail(locate(receiver.unclosed), 'Unclosed transition caption.', 'Close the arrow caption with ].');
    const source = left.text ? endpoint(left, 'source') : undefined;
    const target = endpoint(receiver.target);
    if (left.text && !source) return fail(locate(left.offset), 'Malformed source endpoint.', 'Use a quoted action, a name or (*).');
    if (!target) return fail(locate(receiver.target.offset), 'Malformed target endpoint.', 'Use a quoted action, a name or (*).');
    const problem = (source && checkEndpoint(source, locate)) ?? checkEndpoint(target, locate);
    if (problem) return problem;
    if (!source && !current) return fail(locate(receiver.target.offset), 'A leading arrow has no previous endpoint.', 'Start the workflow with (*) --> "Action".');
    const from = source ? identify(source, 'source', locate) : current!;
    const to = identify(target, 'target', locate);
    // PlantUML's classic Activity “Changing arrow direction” changes
    // placement after the sheet direction resolves. A dot paints a
    // dotted shaft unless an explicit pen option overrides its line.
    // Brackets before the head belong to the shaft. Caption brackets
    // after the head label the existing directed transition.
    // https://plantuml.com/activity-diagram-legacy#4c639519b740f443
    // https://plantuml.com/activity-diagram-legacy#f04310689c151364
    const requested = namedDirection || (shape.length === 2 ? 'right' : undefined);
    const edgeIndex = edges.length;
    const path = `edges.${edgeIndex}`;
    if (requested) {
      const shapeOffset = shaft[1]!.length;
      const opening = arrow.text.indexOf('[');
      const optionsWidth = options && opening < shapeOffset ? arrow.text.indexOf(']', opening) - opening + 1 : 0;
      requestedDirections.set(edgeIndex, { direction: requested, at: locate(arrow.offset + (namedDirection ? shapeOffset + optionsWidth : 0)) });
    }
    const edge = link(from, to, arrow.offset, locate, receiver.label);
    if (options || shape.includes('.')) {
      edge.style = { ...(shape.includes('.') && { line: 'dotted' }), ...options?.paint };
      for (const [field, offset] of Object.entries(options?.offsets ?? {}))
        sourceMap[path + '.style.' + field] = locate(arrow.offset + offset);
    }
    if (options?.rankOffset !== undefined) {
      edge.rankConstraint = false;
      sourceMap[path + '.rankConstraint'] = locate(arrow.offset + options.rankOffset);
    }
    if (options?.nodeOffset !== undefined) diagnostics.push(withSourceContext({
      severity: 'warning', code: 'text-label-placement-noop', path: '$',
      location: locate(arrow.offset + options.nodeOffset),
      message: 'Inline node captions have no effect in classic Activity source.',
      hint: 'Use State source or canonical labelPlacement for a caption waypoint.',
    }, lines));
    current = to;
    if (target.branch) branches.push({ id: to, at: locate(target.offset) });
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
  styles.applyClassicActivityShapes(nodes);
  const document = styles.finish(type, annotations.fields, sizing.finish(), false, nodes);
  diagnostics.push(...sizing.diagnostics, ...styles.diagnostics);
  if (styles.error) return { ok: false, diagnostics: [...diagnostics, styles.error], sourceMap };
  return { ok: true, input: { version: 1, type, nodes, edges, ...annotations.fields, ...mainframe.fields, ...document,
    ...(umlVersion !== undefined && { umlVersion }), ...(direction && { direction }),
    ...(hiddenStereotypes.size && { viewRules: [...hiddenStereotypes.values()] }) },
    diagnostics, sourceMap, sourceStyleFamily: type, sourceActivityDialect: 'legacy' };
}
