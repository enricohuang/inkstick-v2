import { graphNoteOpening } from './text-graph-notes.js';
import { readNamespaceSeparator } from './text-namespace-separators.js';
import { outsidePageStyleBlocks, TextPageStyles } from './text-page-style.js';
import { hasDocumentAnnotations } from './document-annotations.js';
import { mapInlineDisplay, mapInlineDisplayOrigins, matchDisplaySyntax, readDisplayBody, readInlineDisplay, type InlineDisplay } from './text-display.js';
import { sequenceGroupCaption, sequenceGroupOpener } from './text-sequence-group-labels.js';
import { selectsCreole } from './display-text.js';
import { closesSequenceAnnotation, readSequenceAnnotationHeader } from './text-sequence-annotations.js';
import { readSequenceAnchorLine } from './text-sequence-anchors.js';
import { readSequenceBoxTitle, sequenceBoxClose } from './text-sequence-boxes.js';
import { participantIdentifier, readSequenceParticipant, sequenceParticipantHeaderBracket } from './text-sequence-names.js';
import { readSequenceNumbering } from './text-sequence-numbering.js';
import { readActivationPaint, readSequenceBackground } from './text-sequence-paints.js';
import { readSequenceArrowOptions } from './text-sequence-arrow-options.js';
import { readSequenceFramePaints } from './text-sequence-frame-paints.js';
import { participantStereotypeLabels, readParticipantStereotypes, type ParticipantStereotype } from './text-sequence-stereotypes.js';
import { readLinkStyleClasses, type LinkClassIssue, type LinkStyleClasses } from './text-link-style-classes.js';
import { lowerSequenceMessageStyles } from './text-sequence-style-snapshots.js';
import { outsideDocumentAnnotations, TextDocumentAnnotations } from './text-document-annotations.js';
import { isMainframeDirective, TextMainframe } from './text-mainframe.js';
import { TextExportSizing } from './text-export-size.js';
import { readUmlEditionDeclaration } from './text-uml-edition.js';
import { withSourceContext, type Diagnostic, type SourceLocation } from './diagnostics.js';
import { fragmentOperators, participantKinds, ParticipantSchema, SequenceSchema, type BackgroundPaint, type Hyperlink, type MessageEndpoint, type Participant, type SequenceArrow, type SequenceEventInput, type SequenceNote, type SequenceView, type Style } from './model.js';
import { resolveSequenceLifetimes } from './sequence-lifetimes.js';
import { defaultUmlVersion, getUmlBackend, isSupportedUmlVersion } from './uml.js';
import { reorderIndexedLocations, sourceIdentity, sourceLocation, type SourceMap, type TextCompilation, type TextDiagramInput } from './text-source.js';
import { padHyperlinkClause, readSourceHyperlink, readSourceUrlDirective, sourceHyperlinkOpening } from './text-hyperlinks.js';

const identifier = participantIdentifier;
const validIdentifier = new RegExp('^' + identifier + '$');
// PlantUML Sequence, “Declaring participant”. The shape word is a
// display choice on the same Lifeline declaration. https://plantuml.com/sequence-diagram
const participantKindWords = participantKinds.join('|');
const participantHead = new RegExp(String.raw`^(?:${participantKindWords})\b`, 'i');
const sequenceTypeMarker = /^sequence(?=$|\s)/;
const lifelineDirective = /^(activate|deactivate|destroy)(?:\s+|$)/i;
const creationDirective = /^create(?:\s+|$)/i;
const returnDirective = /^return(?:\s+(.*))?$/di;
const autoactivationDirective = /^autoactivate(?:\s+(.*))?$/di;
const numberingDirective = /^autonumber(?:\s+(.*))?$/di;
const lifecycleMessage = /^(create|destroy)\s+/i;
const creationKind = new RegExp(`^(?:${participantKindWords})\\s+`, 'i');
const sequenceViewDirective = /^(hide|show)\s+(footbox|@?unlinked|stereotypes?)(?:\s+|$)/id;
const stereotypePositionDirective = /^skinparam\s+stereotypePosition(?:\s+(.*))?$/i;
const quotedName = String.raw`"(?:[^"\\]|\\.)*"`;
// PlantUML Sequence, “Use non-letters in participants”. Bare display
// names and quoted names feed the same participant identity mapping.
// https://plantuml.com/sequence-diagram
const bareDisplayName = String.raw`[\p{L}\p{N}_.@]+`;
const bareParticipantName = `(?:${identifier}|${bareDisplayName})`;
const participantShape = `(?<kind>${participantKindWords})\\s+`;
const participantFields = `(?:(?<quoted>${quotedName})(?:\\s+as\\s+(?<alias>${bareParticipantName}))?|` +
  `(?<name>${bareParticipantName})(?:\\s+as\\s+(?:(?<reverse>${quotedName})|(?<bareAlias>${bareParticipantName})))?)` +
  String.raw`(?=$|\s|<<|\[\[|#)`;
const declaration = new RegExp(`^${participantShape}${participantFields}`, 'idu');
const creationHeader = new RegExp(`^${participantFields}`, 'idu');
type ExecutionAction = 'activate' | 'deactivate';
const executionShortcuts: Readonly<Record<string, readonly ExecutionAction[]>> = {
  '++': ['activate'], '--': ['deactivate'], '++--': ['activate', 'deactivate'], '--++': ['deactivate', 'activate'],
};
const messageShortcut = String.raw`(?:\+\+|--|\*\*|!!)`;
// PlantUML Sequence, “Change arrow style”. An adjacent dashed arrow
// starts at the first dash that can complete the arrow token.
// https://plantuml.com/sequence-diagram
const messageName = `${quotedName}|${identifier}?|${bareDisplayName}`;
const arrowOptions = String.raw`\[[^\[\]\r\n]*\]`;
const arrowShaft = `(?:-+(?:${arrowOptions}-*)?|${arrowOptions}-+)`;
const messageArrowBody = String.raw`[</\\]+${arrowShaft}[>/\\]*|${arrowShaft}[>/\\]+`;
const leadingDecoration = String.raw`(?<![\p{L}\p{N}_.@-])[ox]`;
const trailingBoundary = String.raw`(?=[\[\]?(]|\s+[^:\s])`;
const trailingDecoration = `[ox]${trailingBoundary}`;
const messageArrowToken = [
  `(?:${leadingDecoration})?(?:${messageArrowBody})(?:${trailingDecoration})?`,
  String.raw`(?<![\p{L}\p{N}_.@-])x` + `${arrowShaft}(?:${trailingDecoration})?`,
  `(?:${leadingDecoration})?${arrowShaft}x${trailingBoundary}`,
].join('|');
const messageArrowParts = /^([ox]?)([</\\]*)(-*)(?:\[([^\[\]\r\n]*)\])?(-*)([>/\\]*)([ox]?)$/;
const strayArrowOption = new RegExp(String.raw`^(?:${messageName}|[\[?])?\s*((?:${leadingDecoration})?[</\\]*-*)(\s*)(\[)(?!\[)`, 'du');

// The enclosing message pattern owns the endpoint tokens. A trailing
// o or x needs a following operand, and a glued letter in an identity
// belongs to that identity. See PlantUML “Change arrow style”.
// https://plantuml.com/sequence-diagram
const compactDecoration = (value: string) => value === 'o' ? 'circle' as const : value === 'x' ? 'cross' as const : undefined;

function compactHead(value: string, leftOfShaft: boolean): NonNullable<SequenceArrow['targetHead']> {
  const shape = value.length === 2 ? 'open' : 'filled';
  if (value[0] !== '/' && value[0] !== '\\') return { shape };
  // PlantUML “Change arrow style” mirrors slash and backslash across
  // the sender and receiver. Resolve the visible wing in drawing space.
  // https://plantuml.com/sequence-diagram
  const slash = value[0] === '/';
  const half = slash ? (leftOfShaft ? 'top' : 'bottom') : (leftOfShaft ? 'bottom' : 'top');
  return { shape, half };
}
const slantToken = String.raw`\([^()\r\n]*\)`;
const leftMessageEndpoint = String.raw`(?:${messageName}|[\[?])`;
const rightMessageEndpoint = String.raw`(?:${messageName}|[\]?])`;
const signal = new RegExp(String.raw`^(?<left>${leftMessageEndpoint})?\s*(?<leftSlant>${slantToken})?` +
  String.raw`(?<arrow>${messageArrowToken})(?<rightSlant>${slantToken})?\s*(?<right>${rightMessageEndpoint})?` +
  String.raw`(?:\s*(?<shortcut>${messageShortcut}+))?` +
  String.raw`(?:\s*(?<paint>#[^\s:]*)(?:\s+(?<paintTail>[^\s:].*?))?)?(?:\s*:\s*(?<label>.*))?$`, 'du');
const isolatedMessageArrow = new RegExp(`^(?:${messageArrowToken})$`, 'u');
export function isSequenceArrowToken(value: string): boolean {
  return isolatedMessageArrow.test(value);
}

export function isCompactSequenceMessage(value: string): boolean {
  return signal.test(value);
}

const strayRightSlant = new RegExp(String.raw`^${leftMessageEndpoint}?\s*(?:${messageArrowToken})(\s*)(\()`, 'du');
const detachedLeftSlant = new RegExp(String.raw`^${leftMessageEndpoint}?\s*${slantToken}\s+([</\\-])`, 'du');

// PlantUML Sequence, “Participant creation”. Create uses the same
// participant header as a declaration, with an optional shape word.
// https://plantuml.com/sequence-diagram
function participantDeclaration(line: string) {
  const offset = creationDirective.exec(line)?.[0].length ?? 0;
  const header = line.slice(offset);
  // Resolve the shape first so a malformed typed name still reports its
  // own token, even when the shape word is also a valid plain identity.
  const syntax = offset && !creationKind.test(header) ? creationHeader : declaration;
  const match = matchDisplaySyntax(syntax, header);
  return match ? { match, offset } : undefined;
}

interface MessageSignal {
  tokens: RegExpExecArray;
  start: number;
  kind?: 'create' | 'destroy';
  classes?: LinkStyleClasses;
  classIssue?: LinkClassIssue;
}

function readBareMessageSignal(line: string): MessageSignal | undefined {
  const ordinary = signal.exec(line);
  if (ordinary) return { tokens: ordinary, start: 0 };
  const prefix = lifecycleMessage.exec(line);
  if (!prefix) return;
  const kind = prefix[1]!.toLowerCase() === 'create' ? 'create' : 'destroy';
  const start = prefix[0].length;
  const body = line.slice(start);
  if (kind === 'create' && creationKind.test(body)) return;
  const tokens = signal.exec(body);
  const left = tokens?.groups?.left;
  if (left && left !== '[' && left !== '?') return { tokens: tokens!, start, kind };
}

/** Mask the trailing class groups before measuring the endpoint and
 * label spans. The same slots hold their physical offsets when a link
 * or timing anchor is also present on the source row. */
function readMessageSignal(line: string): MessageSignal | undefined {
  const ordinary = readBareMessageSignal(line);
  if (!line.includes('<<') || (ordinary?.tokens.groups?.label !== undefined && !ordinary.tokens.groups.paintTail)) return ordinary;
  for (const { index } of line.matchAll(/<<+/g)) {
    const head = readBareMessageSignal(line.slice(0, index).trimEnd());
    if (!head || head.tokens.groups?.label !== undefined || head.tokens.groups?.paintTail !== undefined) continue;
    const classes = readLinkStyleClasses(line, index);
    if ('message' in classes) return { ...head, classIssue: classes };
    const padded = padHyperlinkClause(line, classes.start, classes.end);
    return { ...(readBareMessageSignal(padded) ?? head), classes };
  }
  return ordinary;
}

const parallelStatements = ['message', 'note', 'return', 'frame'];

/** The ampersand is a view qualifier at the start of the statement.
 * Keep its width so endpoint, caption and anchor columns remain physical.
 * PlantUML Sequence, “Parallel messages (with teoz)”.
 * https://plantuml.com/sequence-diagram */
function sequenceParallelPrefix(line: string): number {
  if (!line.startsWith('&')) return 0;
  return line.length - line.slice(1).trimStart().length;
}

export function isSequenceConversationLine(line: string): boolean {
  line = line.slice(sequenceParallelPrefix(line));
  return Boolean(readMessageSignal(line) ?? messageLinkPrefix(line));
}

function messageLinkPrefix(line: string) {
  if (!line.includes('[[')) return;
  const opening = sourceHyperlinkOpening(line, true);
  if (opening === undefined) return;
  const prefix = readMessageSignal(line.slice(0, opening).trimEnd());
  if (prefix && prefix.tokens.groups?.label === undefined && prefix.tokens.groups?.paintTail === undefined) return { prefix, opening };
}

type Fragment = Extract<SequenceEventInput, { type: 'fragment' }>;
type SourceMessage = Extract<SequenceEventInput, { type: 'message' }>;
interface MessageOrigin {
  message: SourceMessage;
  path: string;
}
interface ActiveCall {
  participant: string;
  origin?: MessageOrigin;
}
interface OperandEntry {
  calls: readonly ActiveCall[];
  executions: ReadonlyMap<string, number>;
  message?: MessageOrigin;
  participants: string[];
}
interface PendingCreation {
  participant: string;
  location: SourceLocation;
}
interface SourceOperandFrame {
  kind: 'fragment';
  event: Fragment;
  path: string;
  location: SourceLocation;
  executions: Map<string, number>;
  creation?: PendingCreation;
  entry?: OperandEntry;
}
interface SourceGroupFrame {
  kind: 'group';
  event: Extract<SequenceEventInput, { type: 'group' }>;
  path: string;
  location: SourceLocation;
}
type SourceFrame = SourceOperandFrame | SourceGroupFrame;

interface SourceParticipantBox {
  caption: InlineDisplay;
  style?: Style;
  location: SourceLocation;
  members: Set<string>;
}

// PlantUML Sequence “Grouping message”, https://plantuml.com/sequence-diagram.
// Lower nested authored regions into the same ordered operands as canonical
// CombinedFragment input (OMG UML 2.5.1 §§17.6.3 and 17.6.4).
const openFrame = new RegExp(`^(${[...fragmentOperators, 'par2'].join('|')})(?=[#\\s]|$)`, 'i');
const historicalParTab = /^par2(?=[#\s]|$)/i;
const nextOperand = /^else(?=\s|$)/i;
const closeFrame = /^end(?:\s+(.*))?$/i;


function replyEndpoint(endpoint: MessageEndpoint): MessageEndpoint {
  if (typeof endpoint === 'string') return endpoint;
  const kind = endpoint.kind === 'found' ? 'lost' : endpoint.kind === 'lost' ? 'found' : 'boundary';
  return { kind, side: endpoint.side };
}

function executionFlow(events: readonly SequenceEventInput[]): unknown[] {
  return events.flatMap<unknown>(event => {
    if (event.type === 'group') return executionFlow(event.events);
    if (event.type === 'fragment') return [event.operands.map(operand => executionFlow(operand.events))];
    return event.type === 'activate' || event.type === 'deactivate' || event.type === 'destroy' ? [event] : [];
  });
}

function firstSourceFragment(events: readonly SequenceEventInput[], parent = 'events'): string | undefined {
  for (const [index, event] of events.entries()) {
    const path = parent + '.' + index;
    if (event.type === 'fragment') return path;
    if (event.type === 'group') {
      const fragment = firstSourceFragment(event.events, path + '.events');
      if (fragment) return fragment;
    }
  }
}

function displayExecutionWarning(lines: readonly string[], location: SourceLocation): Diagnostic {
  return withSourceContext({
    severity: 'warning', code: 'sequence-display-executions', path: 'executionOrder', location,
    message: 'Execution spans follow the displayed event order across fragment boundaries.',
    hint: 'This is execution-bar presentation; guards and conditional lifetime traces remain independent. Keep each operand balanced for branch-local executions.',
  }, lines);
}

export function compileSequence(lines: readonly string[]): TextCompilation {
  const readOperandContexts = lines.some(raw => {
    const line = raw.trim();
    return returnDirective.test(line.slice(sequenceParallelPrefix(line))) || autoactivationDirective.test(line);
  }) &&
    lines.some(raw => {
      const line = raw.trim();
      return openFrame.test(line.slice(sequenceParallelPrefix(line)));
    });
  if (!readOperandContexts) return readSequence(lines, 'direct');

  // UML 2.5.1 §§17.6.3–17.6.4 define ordered InteractionOperands.
  // PlantUML's compact execution controls can follow the displayed order
  // when operand entry contexts cannot account for the authored spans.
  // https://plantuml.com/sequence-diagram
  const ordinary = readSequence(lines, 'operand');
  const displayed = readSequence(lines, 'display');
  if (!displayed.ok || displayed.input.type !== 'sequence') return ordinary;
  const firstFrame = firstSourceFragment(displayed.input.events);
  if (!firstFrame) return ordinary;
  if (ordinary.ok && ordinary.input.type === 'sequence' && displayed.input.executionOrder !== 'display' &&
      JSON.stringify(executionFlow(ordinary.input.events)) === JSON.stringify(executionFlow(displayed.input.events))) return ordinary;
  if (displayed.input.executionOrder === 'display') return displayed;

  const location = displayed.sourceMap[firstFrame] ?? displayed.sourceMap.$!;
  return {
    ...displayed, input: { ...displayed.input, executionOrder: 'display' },
    sourceMap: { ...displayed.sourceMap, executionOrder: location },
    diagnostics: [displayExecutionWarning(lines, location), ...displayed.diagnostics],
  };
}

function readSequence(lines: readonly string[], mode: 'direct' | 'operand' | 'display'): TextCompilation {
  const nodes: Participant[] = [];
  const participantOrder = new Set<number>();
  const boxes: SourceParticipantBox[] = [];
  const openBoxes: SourceParticipantBox[] = [];
  const membership = new Map<string, SourceParticipantBox[]>();

  // PlantUML 1.2026.8 puts the first appearance into every open box.
  // An explicit redeclaration moves that lifeline into the current
  // scope. Messages using an existing ID retain its earlier membership.
  // See “Participants encompass” and “Declaring participant”.
  // https://plantuml.com/sequence-diagram
  const assignBoxMembership = (id: string) => {
    for (const box of membership.get(id) ?? []) box.members.delete(id);
    for (const box of openBoxes) box.members.add(id);
    if (openBoxes.length) membership.set(id, [...openBoxes]);
    else membership.delete(id);
  };
  const events: SequenceEventInput[] = [];
  const acrossNotes: SequenceNote[] = [];
  const frames: SourceFrame[] = [];
  const storedStereotypes = new Map<number, { groups: ParticipantStereotype[]; location: SourceLocation }>();
  const sourceWarnings: (Diagnostic | ((angle: boolean) => Diagnostic | undefined))[] = [];
  const ids = new Map<string, number>();
  const reservedIds = new Set<string>();
  let explicitParticipant = false;
  for (const raw of outsidePageStyleBlocks(outsideDocumentAnnotations(lines))) {
    const source = raw.trim();
    const written = source.slice(sequenceParallelPrefix(source));
    const anchored = readSequenceAnchorLine(written);
    if (anchored && (!('kind' in anchored) || anchored.kind === 'duration')) continue;
    const line = anchored ? written.slice(anchored.body) : written;
    if (isMainframeDirective(line)) continue;
    if (/^participant(?:\s|$)/i.test(line)) explicitParticipant = true;
    const bracket = sequenceParticipantHeaderBracket(line);
    const participant = participantDeclaration(bracket === undefined ? line : line.slice(0, bracket).trimEnd())?.match.groups;
    const name = participant?.alias ?? participant?.bareAlias ?? participant?.name ?? participant?.quoted;
    if (name && validIdentifier.test(sourceIdentity(name))) reservedIds.add(sourceIdentity(name));
    const send = readMessageSignal(line) ?? messageLinkPrefix(line)?.prefix;
    if (send) {
      for (const token of [send.tokens.groups!.left, send.tokens.groups!.right])
        if (token && validIdentifier.test(sourceIdentity(token))) reservedIds.add(sourceIdentity(token));
    }
    const header = readSequenceAnnotationHeader(line);
    if (header && 'participants' in header)
      for (const participant of header.participants)
        if (validIdentifier.test(participant.name)) reservedIds.add(participant.name);
    const execution = !send && lifelineDirective.exec(line);
    if (execution) {
      const participant = readSequenceParticipant(line, execution[0].length, true);
      if ('name' in participant && validIdentifier.test(participant.name)) reservedIds.add(participant.name);
    }
  }
  const generatedIds = new Map<string, string>();
  let generatedCount = 0;
  const participantId = (display: string) => {
    if (validIdentifier.test(display)) return display;
    const prior = generatedIds.get(display);
    if (prior !== undefined) return prior;
    // Reserve IDs written later in source before assigning a display-only
    // name. Each occurrence of that same display name retains the alias.
    let id: string;
    do { id = '_participant_' + ++generatedCount; } while (reservedIds.has(id));
    generatedIds.set(display, id);
    return id;
  };
  // Interaction-wide diagnostics such as open executions describe the
  // state at the end of the source. Individual events retain token origins.
  const sourceMap: SourceMap = { $: { line: 1, column: 1 }, events: { line: lines.length, column: 1 } };
  const failAt = (location: SourceLocation, message: string, hint?: string, details: Partial<Diagnostic> = {}): TextCompilation => ({
    ok: false,
    diagnostics: [withSourceContext({
      severity: 'error', code: 'text-syntax', path: '$', location, message,
      ...(hint !== undefined && { hint }), ...details,
    }, lines)],
    ...(sourceMap.type && { sourceMap }),
  });
  const rejectAnchor = (point: SourceLocation, message: string, hint: string, length = 1): TextCompilation => {
    const issue = failAt(point, message, hint, { endLocation: { ...point, column: point.column + length } });
    return events.length ? { ...issue, sourceMap } : issue;
  };
  const sizing = new TextExportSizing(lines, sourceMap, true);
  const pageStyles = new TextPageStyles(lines, sourceMap, { sequence: true });
  const annotations = new TextDocumentAnnotations(lines, sourceMap);
  const mainframe = new TextMainframe(lines, sourceMap);

  const append = (event: SequenceEventInput, location: SourceLocation): string => {
    const frame = frames.at(-1);
    let bucket = events;
    let parent = 'events';
    if (frame?.kind === 'fragment') {
      const operand = frame.event.operands.length - 1;
      bucket = frame.event.operands[operand]!.events;
      parent = `${frame.path}.operands.${operand}.events`;
    } else if (frame) {
      bucket = frame.event.events;
      parent = frame.path + '.events';
    }
    const path = parent + '.' + bucket.length;
    bucket.push(event);
    sourceMap[parent] ??= location;
    sourceMap[path] = location;
    return path;
  };
  let umlVersion: string | undefined;
  let ignoreNewpages = false;
  let opening: number | undefined;
  let closing: number | undefined;
  let view: SequenceView | undefined;
  let stereotypePosition: { value: 'top' | 'bottom'; at: SourceLocation } | undefined;
  let previousMessageParticipants: string[] = [];
  let lastMessage: MessageOrigin | undefined;
  const responseMessages = new Map<SourceMessage, string>();
  const responseEffects: string[] = [];
  let activeCalls: ActiveCall[] = [];
  const rememberMessage = (message: SourceMessage, path: string) => {
    lastMessage = { message, path };
    // PlantUML “Notes on messages” uses semantic endpoint order and
    // retains the last message through page and operand boundaries.
    // https://plantuml.com/sequence-diagram
    previousMessageParticipants = [message.from, message.to].filter((endpoint, index): endpoint is string =>
      typeof endpoint === 'string' && (index === 0 || endpoint !== message.from));
  };
  let interactionAnchor = false;
  let hasDestruction = false;
  let hasCreation = false;
  let autoactivate = false;
  let numbering: boolean | undefined;
  let hasNumberingControl = false;
  let groupCreole = false;
  let pendingCreation: PendingCreation | undefined;
  const duplicateCreation = (location: SourceLocation, pending: PendingCreation) => failAt(location,
    'A create directive already awaits its receiving message.',
    `Send the first message to ${pending.participant} before declaring another creation.`);
  const finishCreationOperand = (frame: SourceOperandFrame) => {
    // A new operand starts with the enclosing request. A request
    // introduced inside the completed operand needs a receiver there.
    const unfinished = pendingCreation;
    if (mode !== 'display') pendingCreation = frame.creation;
    if (unfinished && unfinished !== frame.creation) return failAt(unfinished.location,
      'A create directive has no receiving message in this operand.', 'Place the receiving message before the operand ends.');
  };
  let activeExecutions = new Map<string, number>();
  const restoreOperand = (frame: SourceOperandFrame, sibling: boolean) => {
    if (!frame.entry) return;
    activeCalls = [...frame.entry.calls];
    activeExecutions = new Map(frame.entry.executions);
    if (sibling) {
      lastMessage = frame.entry.message;
      previousMessageParticipants = frame.entry.participants;
    }
  };
  const updateExecution = (participant: string, delta: number) => {
    const depth = (activeExecutions.get(participant) ?? 0) + delta;
    if (depth) activeExecutions.set(participant, depth);
    else activeExecutions.delete(participant);
    for (const frame of frames) {
      if (frame.kind === 'group') continue;
      const balance = (frame.executions.get(participant) ?? 0) + delta;
      if (balance) frame.executions.set(participant, balance);
      else frame.executions.delete(participant);
    }
  };
  const endOperandExecutions = (frame: SourceOperandFrame) => {
    if (!frame.executions.size || mode === 'operand') return;
    // One unbalanced operand exposes the source's displayed execution
    // order for the drawing. Anchor that choice at the outermost group.
    // UML 2.5.1 §§17.5.3 and 17.12.8 define actual execution occurrences.
    // Compact positioning follows PlantUML “Lifeline Activation and
    // Destruction”, https://plantuml.com/sequence-diagram.
    const at = frames[0]?.location ?? frame.location;
    if (!sourceMap.executionOrder || at.line < sourceMap.executionOrder.line) sourceMap.executionOrder = at;
    frame.executions.clear();
  };
  let presentation: SourceLocation | undefined;
  const recordPresentation = (location: SourceLocation) => {
    if (opening !== undefined) presentation ??= location;
  };

  const add = (id: string, location: SourceLocation,
    { label, kind, deferred, move }: { label?: string; kind?: Participant['kind']; deferred?: boolean; move?: boolean } = {}) => {
    const index = ids.get(id);
    if (index !== undefined) {
      // PlantUML Sequence, “Declaring participant”. An explicit later
      // declaration moves the existing lifeline. Its first caption,
      // kind and source origin still belong to that identity.
      // https://plantuml.com/sequence-diagram
      if (!deferred) {
        if (move) {
          participantOrder.delete(index);
          assignBoxMembership(id);
        }
        participantOrder.add(index);
      }
      return;
    }
    const created = nodes.length;
    sourceMap[`participants.${created}`] = location;
    ids.set(id, created);
    assignBoxMembership(id);
    if (!deferred) participantOrder.add(created);
    nodes.push({ id, ...(label !== undefined && { label }), kind: kind ?? 'participant' });
    return created;
  };

  const setParticipantCaption = (index: number, caption: ReturnType<typeof readInlineDisplay>) => {
    const path = `participants.${index}`;
    mapInlineDisplay(sourceMap, path + '.label', caption);
    if (caption.alignment) {
      nodes[index]!.style = { text: { alignment: caption.alignment.value } };
      sourceMap[path + '.style.text.alignment'] = caption.alignment.location;
    }
  };

  for (let index = 0; index < lines.length; index++) {
    const raw = lines[index]!;
    let line = raw.trim();
    if (!line || line.startsWith("'")) continue;
    let location = { line: index + 1, column: raw.length - raw.trimStart().length + 1 };
    const fail = (message: string, hint?: string, details?: Partial<Diagnostic>) => failAt(location, message, hint, details);
    if (/^@startuml$/i.test(line) && !opening && nodes.length === 0) {
      opening = location.line;
      continue;
    }
    if (/^@enduml$/i.test(line) && opening && !closing) {
      closing = location.line;
      continue;
    }
    if (closing) return fail('Unexpected text after @enduml.', 'Keep one diagram in this source.');
    const parallelPrefix = sequenceParallelPrefix(line);
    const parallelAt = parallelPrefix ? location : undefined;
    if (parallelAt) {
      line = line.slice(parallelPrefix);
      if (!line || line.startsWith('&')) return {
        ...failAt(parallelAt, 'Use one & before a message, note, return or frame.',
          'Put a single & before the statement to align it with a preceding row.', { expected: [...parallelStatements] }), sourceMap,
      };
      location = { ...location, column: location.column + parallelPrefix };
    }
    const at = (offset: number) => ({ ...location, column: location.column + offset });
    const unsuitableParallel = () => ({
      ...failAt(parallelAt ?? location, '& applies to a message, note, return or frame.',
        'Remove & from this command, or put it before the next visible occurrence.', { expected: [...parallelStatements] }), sourceMap,
    });
    const separator = parallelAt ? undefined : readNamespaceSeparator(line);
    if (separator) {
      const position = at(separator.offset);
      if ('issue' in separator) return fail(separator.issue, 'Write set separator . or set separator none.', { location: position });
      sourceWarnings.push(withSourceContext({ severity: 'warning', code: 'sequence-namespace-separator-noop', path: '$',
        message: 'Sequence participant names remain flat when a namespace separator is set.',
        hint: 'Write dotted participant names directly.', location: position }, lines));
      continue;
    }
    const anchored = readSequenceAnchorLine(line);
    if (anchored && 'message' in anchored)
      return rejectAnchor(at(anchored.column), anchored.message, anchored.hint, anchored.length);
    if (anchored?.kind === 'duration') {
      if (parallelAt) return unsuitableParallel();
      const { caption, from, to, toColumn } = anchored;
      const label = caption && readInlineDisplay(caption.text, at(caption.column));
      const path = append({ type: 'duration', from, to, label: label?.text ?? '' }, location);
      sourceMap[path + '.from'] = location;
      sourceMap[path + '.to'] = at(toColumn);
      if (label) mapInlineDisplay(sourceMap, path + '.label', label);
      continue;
    }
    const anchorAt = anchored && location;
    if (anchored) {
      if (anchored.body === line.length) return rejectAnchor(location, 'An anchor must prefix a message.',
        'Write {start} caller -> worker: request.');
      line = line.slice(anchored.body);
      location = at(anchored.body);
    }
    const markPaints = (path: string, origins: Partial<Record<'headerStyle' | 'style', number>>) => {
      for (const [slot, column] of Object.entries(origins)) sourceMap[`${path}.${slot}.background`] = at(column);
    };
    let match = readMessageSignal(line);
    let messageLink: { link: Hyperlink; location: SourceLocation } | undefined;
    const classLink = match?.classes && line.startsWith('[[', match.classes.end);
    const prefix = !match || match.tokens.groups?.paintTail || classLink ? messageLinkPrefix(line) : undefined;
    if (prefix) {
      // PlantUML “Links in sequence diagram” gives the message a
      // whole-element URL before the colon. The padded clause lets the
      // signal reader keep original columns for its endpoints and label.
      // https://plantuml.com/link
      const parsed = readSourceHyperlink(line, prefix.opening, at);
      if ('issue' in parsed) return fail(parsed.issue.message, parsed.issue.hint, parsed.issue);
      const tail = line.slice(parsed.end).trimStart();
      const linked = readMessageSignal(padHyperlinkClause(line, prefix.opening, parsed.end));
      if (linked?.classes && prefix.opening < linked.classes.start)
        return fail('Place a sequence hyperlink after its message selectors.',
          'Write caller -> service <<style>> [[URL]] : caption.', { location: at(prefix.opening) });
      if (tail && !tail.startsWith(':') && !(tail.startsWith('#') && linked)) {
        const message = tail.startsWith('[[') ? 'A message has two element links.'
          : 'Expected : followed by a message label, or the end of the line.';
        return fail(message, 'Supply one [[URL]] after the second endpoint, followed by an optional : label.', {
          location: at(line.length - tail.length),
        });
      }
      match = linked;
      messageLink = { link: parsed.link, location: at(prefix.opening) };
    }
    if (anchorAt && !match) return rejectAnchor(anchorAt, 'A sequence anchor must prefix a message.',
      'Use {start} caller -> worker: request; anchors do not prefix declarations, notes, frames or return directives.');
    // PlantUML Sequence, “Slanted or odd arrows”, illustrates & note
    // beside other rows. The note parser owns all remaining fields.
    // https://plantuml.com/sequence-diagram
    const parallelNote = parallelAt && /^(?:\/\s*)?(?:note|rnote|hnote)\b/i.test(line);
    // PlantUML 1.2026.8 admits historical par2 as a standalone tab.
    // Its ampersand frame command uses the ordinary par spelling.
    const parallelFrame = parallelAt && (sequenceGroupOpener.test(line) || openFrame.test(line) && !historicalParTab.test(line));
    if (parallelAt && !match && !parallelNote && !parallelFrame && !returnDirective.test(line)) return unsuitableParallel();
    const marker = !match && sequenceTypeMarker.exec(line);
    if (marker) {
      // The compact type marker supplies an authored location after the
      // reader has selected Sequence. A message may also use that ID.
      const earlier = sourceMap.type;
      if (earlier) return fail('Duplicate type declaration.',
        `Keep one declaration; the first is at ${earlier.line}:${earlier.column}.`);
      sourceMap.type = location;
      const trailing = line.slice(marker[0].length).trimStart();
      if (trailing) return fail('Use sequence on its own; declare the language with uml 2.5.1.', undefined,
        { location: at(line.length - trailing.length) });
      continue;
    }
    const url = !match ? readSourceUrlDirective(line, at, validIdentifier) : undefined;
    if (url && 'issue' in url) return fail(url.issue.message, url.issue.hint, url.issue);
    if (url) {
      const identity = sourceIdentity(url.target);
      const target = ids.get(generatedIds.get(identity) ?? identity);
      if (target === undefined) return fail('A URL directive needs an earlier participant declaration or reference.',
        'Declare or reference this participant before setting its URL.', { location: url.targetAt });
      nodes[target]!.link = url.link;
      pageStyles.bindHyperlink(`participants.${target}.link`, url.link, url.linkAt);
      continue;
    }
    const uml = !match ? readUmlEditionDeclaration(line, location, lines, sourceMap) : undefined;
    if (uml) {
      if ('diagnostic' in uml) return { ok: false, diagnostics: [uml.diagnostic] };
      umlVersion = uml.edition;
      continue;
    }

    if (!match && sequenceBoxClose.test(line)) {
      if (!openBoxes.length) return fail('end box requires an open participant box.',
        'Use end box for participant boxes and end for combined fragments.');
      openBoxes.pop();
      continue;
    }
    const boxTitle = !match ? readSequenceBoxTitle(line, location) : undefined;
    if (boxTitle) {
      if (openBoxes.length >= 20) return fail('Participant boxes may nest at most 20 levels.');
      if ('code' in boxTitle) return fail(boxTitle.message, boxTitle.hint,
        { code: boxTitle.code, location: at(boxTitle.column) });
      const { literalCaption, ...presentation } = boxTitle;
      if (literalCaption) sourceWarnings.push(withSourceContext({
        severity: 'warning', code: 'sequence-box-caption-literal', path: '$', location: literalCaption,
        message: 'This participant box retains the quotes in its caption.',
        hint: 'Use a complete quoted caption followed by an optional #color.',
      }, lines));
      const box = { ...presentation, location, members: new Set<string>() };
      boxes.push(box);
      openBoxes.push(box);
      continue;
    }

    if (sizing.read(line, location)) {
      recordPresentation(location);
      continue;
    }
    const position = !match && stereotypePositionDirective.exec(line);
    if (position && position[1] !== '{') {
      const value = position[1]?.toLowerCase();
      if (!value) return fail('A skinparam property needs a value; blocks need separate closing lines.',
        'Write skinparam Property value, or open a multiline block with { and put its closing } on a separate line.');
      if (value !== 'top' && value !== 'bottom') sourceWarnings.push(withSourceContext({
        severity: 'warning', code: 'text-style-noop', path: '$', location,
        message: 'This stereotypePosition value uses the native top fallback. Use top or bottom explicitly.',
      }, lines));
      // PlantUML Sequence, “Position of the stereotypes”. The first
      // introduced Lifeline fixes this setting for the written view.
      // https://plantuml.com/sequence-diagram
      if (nodes.length) sourceWarnings.push(withSourceContext({
        severity: 'warning', code: 'sequence-stereotype-position-late', path: 'view.stereotypePosition', location,
        message: 'The native sequence stereotype position is fixed when the first participant is introduced.',
        hint: 'Move stereotypePosition before every participant declaration or participant reference. The earlier position remains in effect.',
      }, lines));
      else stereotypePosition = { value: value === 'bottom' ? 'bottom' : 'top', at: location };
      recordPresentation(location);
      continue;
    }
    // PlantUML Sequence, “Partition across the entire width”, uses the
    // teoz pragma to choose its own renderer. Inkstick selects its backend
    // through the render options. https://plantuml.com/sequence-diagram
    if (/^!pragma\s+teoz(?=\s|$)/i.test(line)) continue;
    const styleEnd = pageStyles.readBlock(index, location);
    if (styleEnd !== undefined) {
      if (pageStyles.error) return { ok: false, diagnostics: [...pageStyles.diagnostics, pageStyles.error] };
      recordPresentation(location);
      index = styleEnd;
      continue;
    }
    if (!match && (pageStyles.readTheme(line, location) || pageStyles.read(line, location))) {
      if (pageStyles.error) return { ok: false, diagnostics: [pageStyles.error] };
      recordPresentation(location);
      continue;
    }
    const annotationEnd = !match ? annotations.read(index, location) : undefined;
    if (annotationEnd !== undefined) {
      if (annotations.error) return { ok: false, diagnostics: [annotations.error] };
      index = annotationEnd;
      continue;
    }
    // A spaced command owns its whole label, even when it starts with
    // an arrow. A joined sender such as mainframe->Dock is a message.
    if (mainframe.read(line, location)) {
      if (mainframe.error) return { ok: false, diagnostics: [mainframe.error] };
      continue;
    }

    // PlantUML Sequence, “With newpage” and “Ignore newpage”.
    // https://plantuml.com/sequence-diagram
    // A boundary carries a title for the next view of the same Interaction.
    if (/^ignore\s+newpage$/i.test(line)) {
      ignoreNewpages = true;
      continue;
    }
    const page = !match && /^newpage(?=$|[\s:])(?:\s*:)?\s*(.*)$/id.exec(line);
    if (page) {
      if (!ignoreNewpages) {
        const display = readInlineDisplay(page[1]!, { ...location, column: location.column + page.indices![1]![0] });
        const path = append({ type: 'page-break', ...(display.text && { title: display.text }) }, location);
        if (display.text) mapInlineDisplay(sourceMap, path + '.title', display);
      }
      continue;
    }
    const bracket = match ? undefined : sequenceParticipantHeaderBracket(line);
    if (bracket !== undefined) line = line.slice(0, bracket).trimEnd();
    const participantHeader = match ? undefined : participantDeclaration(line);
    if (participantHeader) {
      const { match: participantMatch, offset: start } = participantHeader;
      const fields = participantMatch.groups!;
      const columns = participantMatch.indices!.groups!;
      const identityField = fields.alias !== undefined ? 'alias' : fields.bareAlias !== undefined ? 'bareAlias'
        : fields.name !== undefined ? 'name' : 'quoted';
      const identity = sourceIdentity(fields[identityField]!);
      const creation = start > 0;
      const nameLocation = creation ? at(start + columns[identityField]![0]) : location;
      // An explicit alias owns the identity. A bare spelling outside
      // the canonical ID grammar also supplies its display caption.
      const explicitLabelField = fields.quoted !== undefined ? 'quoted' : fields.reverse !== undefined ? 'reverse'
        : fields.bareAlias !== undefined ? 'name' : undefined;
      const labelField = explicitLabelField ??
        (fields.name !== undefined && !validIdentifier.test(fields.name) ? 'name' : undefined);
      const labelToken = labelField && fields[labelField];
      const labelAt = at(labelField ? start + columns[labelField]![0] : start);
      if (labelToken === '""') return fail('Participant names cannot be empty.', 'Supply a nonempty name.', { location: labelAt });
      const end = start + participantMatch[0].length;
      const quotedAlias = creation && fields.quoted !== undefined && /^\s+as\s+(?=")/i.exec(line.slice(end));
      if (quotedAlias) return fail('Use an unquoted stable ID as the alias.', undefined, { location: at(end + quotedAlias[0].length) });
      const display = readParticipantStereotypes(line, end);
      if ('message' in display) return fail(display.message, display.hint, {
        location: at(display.column),
        ...(display.endColumn !== undefined && { endLocation: at(display.endColumn) }),
      });
      const spot = display.spot;
      const stereotypes = display.groups;
      const modifierColumn = line.length - line.slice(display.end).trimStart().length;
      if (creation && line[modifierColumn] === '[' && !line.startsWith('[[', modifierColumn)) {
        return fail('This sequence declaration does not accept a bracketed header block.',
          'Use participant ID [ with a standalone ]. Other symbols can use quoted multiline labels or canonical JSON header text.',
          { location: at(modifierColumn) });
      }
      const offset = sourceHyperlinkOpening(line.slice(modifierColumn), true);
      const opening = offset === undefined ? undefined : modifierColumn + offset;
      const modifiers = line.slice(modifierColumn, opening).trimEnd();
      const orderKeyword = /^order(?=$|\s)/i.exec(modifiers);
      let order: number | undefined;
      let backgroundColumn: number | undefined;
      if (orderKeyword) {
        // PlantUML Sequence, “Declaring participant”. The order modifier
        // belongs to the first declaration and precedes its element URL.
        // https://plantuml.com/sequence-diagram
        const value = modifiers.slice(orderKeyword[0].length).trimStart();
        const token = /^\S+/.exec(value)?.[0] ?? '';
        const point = at(modifierColumn + modifiers.length - value.length);
        if (!/^-?\d+$/.test(token)) return fail('Participant order requires a signed integer.',
          'Use order 10, order 0 or order -10.', { location: point });
        order = Number(token);
        if (!ParticipantSchema.shape.order.safeParse(order).success) return fail('Participant order is outside the supported integer range.',
          'Use an integer from -2147483647 to 2147483647.', { location: point });
        const tail = value.slice(token.length).trimStart();
        const tailColumn = modifierColumn + modifiers.length - tail.length;
        if (tail.startsWith('#') && opening === undefined) backgroundColumn = tailColumn;
        else if (tail) return fail(`Unexpected text ${JSON.stringify(tail)}.`,
          'Remove trailing fields; this statement only accepts the documented syntax.', { location: at(tailColumn) });
      } else if (modifiers.startsWith('#') && opening === undefined) {
        backgroundColumn = modifierColumn;
      } else if (modifiers) {
        return fail(`Unexpected text ${JSON.stringify(modifiers)}.`,
          'Remove trailing fields; this statement only accepts the documented syntax.', { location: at(modifierColumn) });
      }
      const parsed = opening === undefined ? undefined : readSourceHyperlink(line, opening, at, 'A participant link needs a URL or tooltip.');
      if (parsed && 'issue' in parsed) return fail(parsed.issue.message, parsed.issue.hint, parsed.issue);
      if (parsed) {
        const tail = line.slice(parsed.end).trimStart();
        if (/^order(?:\s|$)/i.test(tail)) return fail('Participant order must precede its element link.',
          'Use participant A order 3 [[URL]] #color.', { location: at(line.length - tail.length) });
        if (tail.startsWith('<<')) return fail(`Unexpected text ${JSON.stringify(tail)}.`,
          'Remove trailing fields; this statement only accepts the documented syntax.', { location: at(line.length - tail.length) });
        if (tail.startsWith('#')) backgroundColumn = line.length - tail.length;
        else if (tail) return fail(tail.startsWith('[[') ? 'A participant has two element links.' : `Unexpected text "${tail}".`,
          'Supply one URL after the participant name or alias.', { location: at(line.length - tail.length) });
        pageStyles.noteHyperlink();
      }
      let background: BackgroundPaint | undefined;
      let stopOffsets: [number, number] | undefined;
      if (backgroundColumn !== undefined) {
        // PlantUML Sequence, “Declaring participant”, puts the paint
        // after the alias, order and optional element URL.
        // https://plantuml.com/sequence-diagram#declaring-participant
        const token = /^\S+/.exec(line.slice(backgroundColumn))![0];
        const paint = readSequenceBackground(token, backgroundColumn);
        if ('code' in paint) return fail(paint.message, paint.hint, { code: paint.code, location: at(paint.column) });
        const tail = line.slice(backgroundColumn + token.length).trimStart();
        if (tail) return fail(`Unexpected text ${JSON.stringify(tail)} after a participant color.`,
          'Put the stereotype, order and optional URL before the last color.', { location: at(line.length - tail.length) });
        background = paint.paint;
        stopOffsets = paint.stopOffsets;
      }
      const caption = labelToken === undefined ? undefined : readInlineDisplay(labelToken, labelAt, labelField !== 'name');
      const id = participantId(identity);
      const kind = fields.kind?.toLowerCase() as Participant['kind'] | undefined;
      const previous = ids.get(id);
      let header: InlineDisplay | undefined;
      let headerCloser = index;
      if (bracket !== undefined) {
        // PlantUML Sequence, “Declaring participant on multiline”.
        // One physical blank row draws an empty caption. An immediate
        // closer can reuse an existing lifeline, whose first header stays.
        // https://plantuml.com/sequence-diagram#declaring-participant-on-multiline
        const rows: { raw: string; line: number }[] = [];
        while (++headerCloser < lines.length && lines[headerCloser]!.trim() !== ']') {
          const raw = lines[headerCloser]!;
          if (!raw.trimStart().startsWith("'")) rows.push({ raw, line: headerCloser + 1 });
        }
        const location = at(bracket);
        if (headerCloser === lines.length) return fail('Unclosed multiline participant header.',
          'Close the display body with ] on its own line.', { location, expected: [']'] });
        if (!rows.length && previous === undefined) return fail('A first-use participant header needs at least one body line.',
          'Insert a blank line before ] to draw a compact empty caption.', { location });
        const body = readDisplayBody(rows);
        // An escaped CR at the end of a row merges with the physical LF.
        const origins = body.map((display, row) => display.text.endsWith('\r') && row + 1 < body.length
          ? { columns: display.columns.slice(0, -1), rows: display.rows.slice(0, -1) } : display);
        const alignment = body.reduce<InlineDisplay['alignment']>((current, row) => row.alignment ?? current, undefined);
        header = { text: body.map(row => row.text).join('\n'), location,
          columns: origins.flatMap(row => row.columns), rows: origins.flatMap(row => row.rows),
          ...(alignment && { alignment }) };
      }
      // PlantUML's declaration-style create updates roster placement on
      // reuse. A plain name or element URL still schedules its first
      // receiving message. Keep the original participant presentation.
      const modified = kind !== undefined || fields.alias !== undefined || fields.bareAlias !== undefined ||
        fields.reverse !== undefined || spot !== undefined || stereotypes.length > 0 || order !== undefined || background !== undefined;
      const ignoredCreation = creation && previous !== undefined && modified;
      if (creation && !ignoredCreation) {
        if (pendingCreation) return duplicateCreation(location, pendingCreation);
        pendingCreation = { participant: id, location };
      }
      const created = add(id, nameLocation, {
        label: caption?.text, kind, deferred: creation && previous === undefined, move: !creation || ignoredCreation,
      });
      if (created !== undefined) {
        if (caption) setParticipantCaption(created, caption);
        if (header) {
          nodes[created]!.header = header.text;
          const path = 'participants.' + created;
          mapInlineDisplayOrigins(sourceMap, path + '.header', header);
          if (header.alignment) {
            nodes[created]!.style = { ...nodes[created]!.style, text: { alignment: header.alignment.value } };
            sourceMap[path + '.style.text.alignment'] = header.alignment.location;
          }
        }
        if (spot) {
          nodes[created]!.spot = spot.marker;
          sourceMap[`participants.${created}.spot`] = at(spot.column);
        }
        if (stereotypes.length) storedStereotypes.set(created, { groups: stereotypes, location });
        if (order !== undefined) {
          nodes[created]!.order = order;
          sourceMap[`participants.${created}.order`] = at(modifierColumn);
        }
        if (background !== undefined && backgroundColumn !== undefined) {
          nodes[created]!.style = { ...nodes[created]!.style, background, fill: 'solid' };
          const path = `participants.${created}.style.background`;
          sourceMap[path] = at(backgroundColumn);
          stopOffsets?.forEach((offset, index) => {
            sourceMap[`${path}.${index === 0 ? 'from' : 'to'}`] = at(backgroundColumn + offset);
          });
        }
        if (parsed && opening !== undefined) {
          nodes[created]!.link = parsed.link;
          pageStyles.bindHyperlink(`participants.${created}.link`, parsed.link, at(opening));
        }
      } else {
        // A declaration moves an existing Lifeline without replacing its
        // first metadata. An explicit url directive has update semantics.
        // PlantUML “Declaring participant” and “Links in sequence diagram”.
        // https://plantuml.com/sequence-diagram
        // https://plantuml.com/link
        const prior = nodes[previous!]!;
        const priorStereotypes = storedStereotypes.get(previous!)?.groups ?? [];
        // A creation's implicit display name supplies a first-use
        // caption. Redeclaration warnings only report authored captions.
        const changedLabel = caption && (!creation || explicitLabelField !== undefined) && caption.text !== (prior.label ?? identity);
        const changedHeader = header !== undefined && header.text !== prior.header;
        const changedKind = kind !== undefined && kind !== prior.kind;
        const changedLink = parsed && (prior.link?.href !== parsed.link.href || prior.link?.tooltip !== parsed.link.tooltip);
        const changedBackground = background !== undefined && JSON.stringify(background) !== JSON.stringify(prior.style?.background);
        const changedSpot = spot && (spot.marker.label !== prior.spot?.label || spot.marker.color !== prior.spot?.color);
        sourceWarnings.push(angle => {
          const changedStereotypes = stereotypes.length && JSON.stringify(participantStereotypeLabels(stereotypes, angle)) !==
            JSON.stringify(participantStereotypeLabels(priorStereotypes, angle));
          const changed = [changedLabel ? 'label' : undefined, changedHeader ? 'header' : undefined,
            changedSpot ? 'spot' : undefined, changedStereotypes ? 'stereotypes' : undefined,
            order !== undefined && order !== prior.order ? 'order' : undefined,
            changedLink ? 'link' : undefined, changedBackground ? 'background' : undefined, changedKind ? 'kind' : undefined].filter(Boolean);
          if (!changed.length) return;
          return withSourceContext({
            severity: 'warning', path: '$', code: 'sequence-redeclaration-ignored', location: nameLocation,
            message: `The first declaration of ${identity} retains its ${changed.join(', ')}.`,
            hint: creation || changedLabel || changedKind || spot || prior.spot || order !== undefined || prior.order !== undefined ||
              stereotypes.length || priorStereotypes.length
              ? 'Put the intended shape, caption and modifiers on the first declaration. Repeated declarations still move the participant and its box membership.'
              : 'Set changed metadata in the first declaration, or update the URL with url of.',
          }, lines);
        });
        if (ignoredCreation) sourceWarnings.push(withSourceContext({
          severity: 'warning', code: 'sequence-create-ignored', path: '$', location,
          message: 'This declaration-style create reuses an existing participant; native source retains its earlier creation state.',
          hint: 'Use create ID without a type, alias, stereotype or order modifier to create an already declared participant. Put its presentation on the first declaration.',
        }, lines));
      }
      index = headerCloser;
      continue;
    }

    if (!match) {
      const selector = sequenceViewDirective.exec(line);
      if (selector) {
        if (selector[0].length < line.length) {
          // An explicit participant declaration selects the Sequence
          // visibility diagnostic, which locates the area token.
          if (explicitParticipant) return fail('Unknown sequence visibility area or trailing text.',
            'Use hide/show footbox, hide/show unlinked, or hide/show stereotype. These are global sequence view controls.',
            { location: at(selector.indices![2]![0]) });
          return fail('Unexpected text after a whole-element selector.',
            'Use a plain stable alias for whole-element hide/show; quoted names are supported for member areas.',
            { location: at(selector[0].length) });
        }
        // PlantUML Sequence, “Removing Foot Boxes” and “Hide unlinked
        // participant”. Selectors apply to the finished Interaction,
        // including all of its logical pages.
        // https://plantuml.com/sequence-diagram
        const action = selector[1]!.toLowerCase() as 'hide' | 'show';
        const name = selector[2]!.toLowerCase();
        const field = name === 'stereotype' ? 'stereotypes' : name === '@unlinked' ? 'unlinked' : name;
        view ??= {};
        if (field === 'footbox') view.footbox = action === 'show';
        else if (field === 'unlinked') view.unlinked = action;
        else view.stereotypes = action === 'show';
        sourceMap.view ??= location;
        sourceMap['view.' + field] = location;
        recordPresentation(location);
        continue;
      }
      const remainingView = /^(hide|show)(?=\s|$)\s*/i.exec(line);
      if (remainingView) {
        const area = /(?:^|\s)(circle|fields|attributes|methods|members)$/i.exec(line)?.[1]?.toLowerCase();
        if (area) {
          // PlantUML Sequence visibility documents the footbox and
          // participants. Class compartment and spot controls have
          // no display effect on a selected Sequence reader.
          // https://plantuml.com/sequence-diagram
          const circle = area === 'circle';
          sourceWarnings.push(withSourceContext({
            severity: 'warning', code: circle ? 'sequence-circle-visibility' : 'sequence-member-visibility', path: '$',
            location: at(line.length - area.length),
            message: circle ? 'Native sequence circle visibility controls have no effect.'
              : 'Native sequence member visibility controls have no effect.',
            hint: 'Use global footbox, unlinked or stereotype visibility for Sequence views.',
          }, lines));
          continue;
        }
        const start = remainingView[0].length;
        return fail(start === line.length ? 'A sequence visibility directive needs a view area.'
          : 'Unknown sequence visibility area or trailing text.',
          'Use hide/show footbox, unlinked or stereotype.', { location: at(start) });
      }
      const numberingLine = numberingDirective.exec(line);
      if (numberingLine) {
        const argumentsText = numberingLine[1] ?? '';
        const start = numberingLine.indices![1]?.[0] ?? line.length;
        const parsed = readSequenceNumbering(argumentsText);
        if ('message' in parsed) return fail(parsed.message, parsed.hint, {
          code: parsed.unsupported ? 'text-unsupported' : 'text-syntax', location: at(start + parsed.offset),
        });
        // The leading bare switch is the diagram flag. After the first
        // control or event, the same spelling affects the next message only.
        if (!hasNumberingControl && !events.length && (argumentsText === '' || argumentsText === 'off')) {
          numbering = argumentsText === '';
          sourceMap.numbering = location;
        } else {
          const path = append(parsed.event, location);
          for (const [field, offset] of Object.entries(parsed.fields)) sourceMap[path + '.' + field] = at(start + offset);
          parsed.displayColumns?.forEach((columns, row) => {
            const displayColumns = columns.map(column => start + column + location.column);
            const fallback = location.column + start + parsed.fields.format! + 1;
            sourceMap[`${path}.format.$display.${row}`] = {
              ...location, column: displayColumns[0] ?? fallback, displayColumns,
              displayOrigins: displayColumns.map((column, offset) => ({ offset, length: 1, location: { ...location, column } })),
            };
          });
        }
        hasNumberingControl = true;
        continue;
      }
      const automatic = autoactivationDirective.exec(line);
      if (automatic) {
        const setting = automatic[1]?.toLowerCase();
        if (setting !== 'on' && setting !== 'off') return fail('autoactivate expects on or off.',
          'Use autoactivate on to expand calls into executions, or autoactivate off to stop automatic expansion.', {
            location: at(automatic.indices![1]?.[0] ?? line.length), expected: ['on', 'off'],
          });
        autoactivate = setting === 'on';
        continue;
      }
      const reply = returnDirective.exec(line);
      if (reply) {
        // PlantUML Sequence, “Return”. A call remembers the message
        // that opened its execution, even if a later message intervenes.
        // UML 2.5.1 §17.4.4.1 denotes the return as a reply Message.
        // https://plantuml.com/sequence-diagram
        const active = activeCalls.at(-1);
        const call = active ? active.origin : lastMessage;
        if (!call) return fail('return needs a preceding message or an active call context.',
          'Send a message first. With an active execution, return uses its call; otherwise it reverses the latest message.');
        if (pendingCreation) return fail('The pending creation needs its first receiving message before return.',
          `Send a message to ${pendingCreation.participant}.`);
        const caption = reply[1] === undefined ? undefined : readInlineDisplay(reply[1], at(reply.indices![1]![0]));
        const message: SourceMessage = {
          type: 'message', from: replyEndpoint(call.message.to), to: replyEndpoint(call.message.from),
          kind: 'reply', label: caption?.text ?? '',
          ...(parallelAt && { parallel: true }),
          // Compact return preserves the written caption, while its reply
          // still moves the displayed sequence counter in event order.
          ...(caption?.text.includes('%autonumber%') && { numberInterpolation: false }),
          ...(call.message.selfLoopSide && { selfLoopSide: call.message.selfLoopSide }),
          ...(call.message.slant !== undefined && { slant: call.message.slant }),
        };
        const path = append(message, parallelAt ?? location);
        if (parallelAt) sourceMap[path + '.parallel'] = parallelAt;
        const loopAt = sourceMap[`${call.path}.selfLoopSide`];
        if (loopAt) sourceMap[`${path}.selfLoopSide`] = loopAt;
        // The compact return reuses its activating call's shift. The
        // return line has no offset token of its own.
        const slantAt = sourceMap[`${call.path}.slant`];
        if (slantAt) sourceMap[`${path}.slant`] = slantAt;
        if (responseMessages.has(call.message)) responseMessages.set(message, path);
        if (caption) mapInlineDisplay(sourceMap, `${path}.label`, caption);
        if (active) {
          activeCalls.pop();
          const participant = typeof message.from === 'string' ? message.from : active.participant;
          if (activeExecutions.has(participant)) {
            updateExecution(participant, -1);
            append({ type: 'deactivate', participant }, location);
          }
        }
        rememberMessage(message, path);
        interactionAnchor = true;
        continue;
      }
      const creation = creationDirective.exec(line);
      if (creation) {
        const head = creation[0].length;
        const kind = creationKind.exec(line.slice(head));
        const column = head + (kind?.[0].length ?? 0);
        const point = at(column);
        if (line[column] === '"') {
          const quoted = readSequenceParticipant(line, column, true);
          if ('message' in quoted) return fail(quoted.message, quoted.hint, { location: point, expected: ['"'] });
        }
        return fail('Expected a participant ID or a double-quoted name.',
          'Use a stable ID such as service, or a quoted display name such as "Payment API".',
          { location: point, expected: ['participant ID', 'quoted name'] });
      }
      const execution = lifelineDirective.exec(line);
      if (execution) {
        const type = execution[1]!.toLowerCase() as 'activate' | 'deactivate' | 'destroy';
        const target = readSequenceParticipant(line, execution[0].length, true);
        if ('message' in target) return fail(target.message, target.hint, { location: at(target.column) });
        const paintColumn = line.length - line.slice(target.end).trimStart().length;
        const paint = type === 'activate' ? readActivationPaint(line, paintColumn) : undefined;
        if (paint && 'message' in paint) return fail(paint.message, paint.hint, { code: paint.code, location: at(paint.column) });
        const tail = line.slice(paint?.end ?? paintColumn).trimStart();
        if (tail) return fail(`Unexpected text ${JSON.stringify(tail)}.`,
          'Remove trailing fields; this statement only accepts the documented syntax.', { location: at(line.length - tail.length) });
        // PlantUML places an explicit destruction at an existing row
        // anchor. Either execution command establishes one, including a
        // closing directive whose execution effect is a no-op.
        // https://plantuml.com/sequence-diagram
        if (type === 'destroy' && !interactionAnchor) {
          const issue = fail('Source destruction needs a preceding interaction anchor.',
            'Place a message, execution, divider or group before destroy. JSON/builders can represent direct lifeline termination.');
          // Earlier view rows remain located even though the interaction
          // has yet to establish an occurrence for this destruction.
          return events.length ? { ...issue, sourceMap } : issue;
        }
        interactionAnchor = true;
        const participant = participantId(target.name);
        const point = at(target.column);
        const caption = target.quoted ? readInlineDisplay(target.token, point, true).text
          : participant === target.name ? undefined : target.name;
        add(participant, point, { label: caption });
        const depth = activeExecutions.get(participant) ?? 0;
        if (type === 'deactivate') activeCalls.pop();
        if (type === 'deactivate' && !depth) {
          sourceWarnings.push(withSourceContext({
            severity: 'warning', code: 'sequence-execution-noop', path: '$', location,
            message: 'This deactivate directive has no active execution to close.',
            hint: 'The native source directive is a no-op here. Use activate before closing an execution.',
          }, lines));
          continue;
        }
        const delta = type === 'destroy' ? -depth : type === 'activate' ? 1 : -1;
        if (type === 'destroy') {
          hasDestruction = true;
          activeCalls = activeCalls.filter(call => call.participant !== participant);
        }
        updateExecution(participant, delta);
        if (type === 'activate') activeCalls.push({ participant, origin: lastMessage });
        const path = append(paint ? { type: 'activate', participant, style: { background: paint.color, fill: 'solid' } }
          : { type, participant }, location);
        sourceMap[path + '.participant'] = point;
        if (paint) sourceMap[path + '.style.background'] = at(paintColumn);
        continue;
      }
      const annotation = readSequenceAnnotationHeader(line);
      if (annotation) {
        if ('message' in annotation) return fail(annotation.message, annotation.hint, {
          location: { ...location, column: location.column + annotation.column },
          ...(annotation.code && { code: annotation.code }),
        });
        const side = annotation.type === 'note' && (annotation.position === 'left' || annotation.position === 'right');
        const over = annotation.participants.map(participant => participantId(participant.name));
        const display = annotation.caption && readInlineDisplay(annotation.caption.text, {
          ...location, column: location.column + annotation.caption.column,
        });
        let label = display?.text;
        const start = index + 1;
        if (label === undefined) {
          let closing = start;
          while (closing < lines.length && !closesSequenceAnnotation(lines[closing]!, annotation)) closing++;
          if (closing === lines.length) {
            const token = annotation.type === 'reference' ? 'ref' : 'note';
            return fail(`Unclosed ${token}; add end ${token}.`, `Add end ${token} after the body.`);
          }
          label = lines.slice(start, closing).map(row => row.trim()).join('\n');
          index = closing;
        }
        if (side && !over.length) {
          if (!previousMessageParticipants.length) return fail('A note on a message needs a preceding message.',
            'Write note left/right of participantId, or put a message before this note.');
          over.push(...previousMessageParticipants);
        }
        const link = annotation.link;
        const fields = { over, label, ...(link && { link: link.value }) };
        const event: SequenceEventInput = annotation.type === 'note'
          ? { type: 'note', ...fields, ...(annotation.position && { position: annotation.position }),
            ...(annotation.shape && { shape: annotation.shape }), ...(annotation.aligned && { aligned: true }),
            ...(parallelNote && { parallel: true }),
            ...(annotation.styleClass && { styleClasses: [annotation.styleClass.value] }),
            ...(annotation.background && { style: { background: annotation.background.value, fill: 'solid' } }) }
          : { type: 'reference', ...fields };
        const path = append(event, parallelAt ?? location);
        if (parallelNote && parallelAt) sourceMap[path + '.parallel'] = parallelAt;
        if (event.type === 'note' && event.position === 'across') acrossNotes.push(event);
        if (link) pageStyles.bindHyperlink(path + '.link', link.value, { ...location, column: location.column + link.column });
        if (annotation.type === 'note') {
          if (annotation.styleClass) sourceMap[path + '.styleClasses.0'] = at(annotation.styleClass.column);
          if (annotation.background) sourceMap[path + '.style.background'] = at(annotation.background.column);
        }
        if (annotation.type === 'reference') {
          sourceMap[path + '.over'] = location;
          for (const column of annotation.extraLinks ?? []) sourceWarnings.push(withSourceContext({
            severity: 'warning', path: '$', code: 'sequence-reference-extra-link',
            location: { ...location, column: location.column + column },
            message: 'A reference frame retains its first whole-frame navigation target.',
            hint: 'Put additional links inside the caption to give each one a clickable label.',
          }, lines));
        }
        for (const [position, participant] of annotation.participants.entries()) {
          const at = { ...location, column: location.column + participant.column };
          const id = over[position]!;
          const caption = ids.has(id) ? undefined : side && participant.quoted
            ? readInlineDisplay(participant.token, at, true).text
            : participant.quoted || (side && participant.name !== id) ? participant.name : undefined;
          add(id, at, { label: caption });
          if (caption) sourceMap[`participants.${ids.get(id)!}.label`] = { ...at, column: at.column + Number(participant.quoted) };
          sourceMap[`${path}.over.${position}`] = at;
        }
        if (display) {
          // An escaped break changes the displayed line while later
          // characters still belong to the physical note header.
          const rows = annotation.type === 'note'
            ? display.rows.map((row, index) => ({ ...row, displayColumns: display.columns[index] }))
            : display.rows;
          mapInlineDisplay(sourceMap, path + '.label', { location: display.location, rows });
        } else {
          for (let row = start; row < index; row++) {
            const raw = lines[row]!;
            const at = { line: row + 1, column: raw.length - raw.trimStart().length + 1 };
            sourceMap[`${path}.label.$display.${row - start}`] = at;
            sourceMap[path + '.label'] ??= at;
          }
        }
        continue;
      }
      if (line.startsWith('==')) {
        if (line.length < 4 || !line.endsWith('==')) return fail(
          'Expected a participant ID or a double-quoted name.', 'Close the divider with ==.',
        );
        // PlantUML Sequence, “Divider or separator”. Only the two outer
        // pairs belong to the delimiter. Match display text inside those
        // pairs without treating its quotes or brackets as participant syntax.
        // https://plantuml.com/sequence-diagram
        const rawLabel = line.slice(2, -2);
        const caption = readInlineDisplay(rawLabel.trim(), at(2 + rawLabel.length - rawLabel.trimStart().length));
        const alignment = caption.alignment;
        const path = append({ type: 'divider', label: caption.text,
          ...(alignment && { style: { text: { alignment: alignment.value } } }),
        }, location);
        pageStyles.noteSequenceCaption('divider');
        mapInlineDisplayOrigins(sourceMap, path + '.label', caption);
        if (alignment) sourceMap[path + '.style.text.alignment'] = alignment.location;
        interactionAnchor = true;
        continue;
      }
      if (line.startsWith('...')) {
        if (!line.endsWith('...')) {
          const issue = fail('A delay uses ... or ...label....',
            'Write ... for a bare pause, or put the caption between ... delimiters.');
          return events.length ? { ...issue, sourceMap } : issue;
        }
        // PlantUML Sequence, “Delay”. A bare dot run has an empty caption
        // even when the opening and closing markers share the same dots.
        // A pause reserves view space and leaves the interaction anchor,
        // open executions and the message counter where they were.
        // https://plantuml.com/sequence-diagram
        const rawLabel = line.slice(3, -3);
        const caption = readInlineDisplay(rawLabel.trim(), at(3 + rawLabel.length - rawLabel.trimStart().length));
        const alignment = caption.alignment;
        const path = append({ type: 'delay', label: caption.text,
          ...(alignment && { style: { text: { alignment: alignment.value } } }),
        }, location);
        pageStyles.noteSequenceCaption('delay');
        mapInlineDisplayOrigins(sourceMap, path + '.label', caption);
        if (alignment) sourceMap[path + '.style.text.alignment'] = alignment.location;
        continue;
      }
      const group = sequenceGroupOpener.exec(line);
      if (group) {
        if (frames.length >= 20) return fail('Message groups/fragments may nest at most 20 levels.');
        const partition = group[0].toLowerCase() === 'partition';
        const paints = readSequenceFramePaints(line, group[0].length, partition);
        if ('issue' in paints) return fail(paints.issue.message, paints.issue.hint, {
          code: paints.issue.code, location: at(paints.issue.column),
        });
        const start = paints.caption;
        const authored = line.slice(start);
        // PlantUML Sequence, “Partition across the entire width”. A
        // partition has one literal heading, including any final brackets.
        // https://plantuml.com/sequence-diagram
        const heading = partition ? undefined : sequenceGroupCaption(authored);
        const label = readInlineDisplay(heading?.label ?? authored, at(start));
        const secondary = heading?.opener === undefined ? undefined
          : readInlineDisplay(heading.secondary, at(start + heading.opener + 1));
        // A double-bracket source suffix can supply one bracket of a
        // link as the visible group enclosure. Detect markup in that
        // complete display caption while preserving the inner payload.
        if (secondary?.text.startsWith('[') && !secondary.text.startsWith('[[')) {
          groupCreole ||= selectsCreole({ label: '[' + secondary.text + ']' });
        }
        const event: SourceGroupFrame['event'] = {
          type: 'group', label: label.text, events: [], ...paints.options,
          ...(partition && { notation: 'partition' }),
          ...(parallelFrame && { parallel: true }),
          ...(secondary && { secondaryLabel: secondary.text, secondaryLabelNotation: 'bracketed' }),
        };
        const path = append(event, parallelAt ?? location);
        if (parallelFrame && parallelAt) sourceMap[path + '.parallel'] = parallelAt;
        markPaints(path, paints.origins);
        mapInlineDisplayOrigins(sourceMap, path + '.label', label);
        if (secondary && heading?.opener !== undefined) {
          mapInlineDisplayOrigins(sourceMap, path + '.secondaryLabel', secondary);
          sourceMap[path + '.secondaryLabelNotation'] = at(start + heading.opener);
        }
        if (partition) {
          sourceMap[path + '.notation'] = location;
          if (!label.text) sourceWarnings.push(withSourceContext({
            severity: 'warning', code: 'sequence-empty-partition', path: '$', location,
            message: 'This partition has no heading; the pinned native renderer fails on the empty form.',
            hint: 'Add a display label after partition. Inkstick will draw an unlabelled full-width partition.',
          }, lines));
        }
        // Groups keep an ordered event list and leave enclosing call and
        // lifetime context intact across the visible frame.
        frames.push({ kind: 'group', event, path, location });
        interactionAnchor = true;
        continue;
      }
      const open = openFrame.exec(line);
      if (open) {
        if (frames.length >= 20) return fail('Combined fragments may nest at most 20 levels.',
          'Close a combined fragment before opening another.');
        const keyword = open[1]!.toLowerCase();
        // The historical PlantUML par2 spelling changes the written tab.
        // Keep UML 2.5.1 §17.6.3.10 Par across execution and interchange.
        // https://forum.plantuml.net/460/parallel-messages-in-sequence-diagram
        // https://www.omg.org/spec/UML/2.5.1/PDF
        const notation = keyword === 'par2' ? 'par2' as const : undefined;
        const operator = notation ? 'par' : keyword as Fragment['operator'];
        interactionAnchor = true;
        const paints = readSequenceFramePaints(line, open[0].length, false);
        if ('issue' in paints) return fail(paints.issue.message, paints.issue.hint, {
          code: paints.issue.code, location: at(paints.issue.column),
        });
        const guardText = line.slice(paints.caption);
        const caption = guardText && readInlineDisplay(guardText, at(paints.caption));
        const guard = caption ? caption.text : undefined;
        const alignment = caption && caption.alignment;
        const event: Fragment = { type: 'fragment', operator, ...paints.options, ...(notation && { notation }),
          ...(parallelFrame && { parallel: true }), operands: [{
          events: [], ...(guard && { guard }), ...(alignment && { style: { text: { alignment: alignment.value } } }),
        }] };
        const path = append(event, parallelAt ?? location);
        if (parallelFrame && parallelAt) sourceMap[path + '.parallel'] = parallelAt;
        if (notation) {
          sourceMap[path + '.notation'] = location;
          sourceMap[path + '.operator'] = location;
        }
        markPaints(path, paints.origins);
        sourceMap[path + '.operands.0'] = location;
        if (caption && guard) mapInlineDisplay(sourceMap, path + '.operands.0.guard', caption);
        if (alignment) sourceMap[path + '.operands.0.style.text.alignment'] = alignment.location;
        const entry = mode === 'operand' ? {
          calls: [...activeCalls], executions: new Map(activeExecutions), message: lastMessage,
          participants: previousMessageParticipants,
        } : undefined;
        frames.push({ kind: 'fragment', event, path, location, executions: new Map(), creation: pendingCreation, entry });
        continue;
      }
      const operand = nextOperand.exec(line);
      if (operand) {
        const frame = frames.at(-1);
        if (!frame) return {
          ...fail('else requires an open combined fragment.', 'Place else inside an open group, partition or combined fragment.'),
          sourceMap,
        };
        // PlantUML Sequence, “Color a group message”. A swatch after
        // else belongs to that band. The space places it in the shared
        // body-paint slot and leaves the next caption's origin intact.
        // https://plantuml.com/sequence-diagram
        const partition = frame.kind === 'group' && frame.event.notation === 'partition';
        const paints = readSequenceFramePaints(line, operand[0].length, partition);
        if ('issue' in paints) return {
          ...fail(paints.issue.message, paints.issue.hint, { code: paints.issue.code, location: at(paints.issue.column) }),
          sourceMap,
        };
        const heading = line.slice(paints.caption);
        const caption = heading && readInlineDisplay(heading, at(paints.caption));
        const bandPaint = paints.options.style;
        if (frame.kind === 'group') {
          // A visual section continues the current call and creation context.
          const path = append({ type: 'section', label: caption ? caption.text : '',
            ...(bandPaint && { style: bandPaint }) }, location);
          markPaints(path, paints.origins);
          if (caption) mapInlineDisplayOrigins(sourceMap, path + '.label', caption);
          continue;
        }
        const creationError = finishCreationOperand(frame);
        if (creationError) return creationError;
        endOperandExecutions(frame);
        restoreOperand(frame, true);
        const path = `${frame.path}.operands.${frame.event.operands.length}`;
        const guard = caption ? caption.text : undefined;
        const alignment = caption && caption.alignment;
        const style = alignment ? { ...bandPaint, text: { alignment: alignment.value } } : bandPaint;
        frame.event.operands.push({ events: [], ...(guard && { guard }), ...(style && { style }) });
        sourceMap[path] = location;
        markPaints(path, paints.origins);
        if (caption && guard) mapInlineDisplay(sourceMap, path + '.guard', caption);
        if (alignment) sourceMap[path + '.style.text.alignment'] = alignment.location;
        const edition = umlVersion && isSupportedUmlVersion(umlVersion) ? umlVersion : defaultUmlVersion;
        if (getUmlBackend(edition).rules.singleOperandFragments.includes(frame.event.operator)) {
          // UML 2.5.1 §17.12.3.7 limits these operators to one semantic
          // operand. Extra compact branches retain visual regions only.
          frame.event.viewOnly = true;
          sourceMap[frame.path + '.viewOnly'] ??= location;
        }
        continue;
      }
      if (/^else#/i.test(line)) return {
        ...fail('Expected a sequence message arrow.', 'Write else with a space before the swatch.', { location: at(4) }),
        sourceMap,
      };
      const close = closeFrame.exec(line);
      if (close && !/^(?:ref|note)$/i.test(close[1] ?? '')) {
        const frame = frames.at(-1);
        if (!frame) return fail('end requires an open combined fragment.', 'Open a combined fragment before closing it.');
        if (frame.kind === 'fragment') {
          const creationError = finishCreationOperand(frame);
          if (creationError) return creationError;
          endOperandExecutions(frame);
          restoreOperand(frame, false);
        }
        frames.pop();
        continue;
      }
    }

    if (match) {
      const { start, tokens, kind, classes, classIssue } = match;
      const { left: leftToken, arrow, right: rightToken, shortcut: shortcutToken, label, leftSlant, rightSlant } = tokens.groups!;
      const { left: leftColumns, arrow: arrowColumns, right: rightColumns, shortcut: shortcutColumns,
        paint: paintColumns, paintTail, label: labelColumns, leftSlant: beforeArrow, rightSlant: afterArrow } = tokens.indices!.groups!;
      const messageAt = (offset: number) => at(start + offset);
      const [, leftDecoration, leftHead, before, options, after, rightHead, rightDecoration] = messageArrowParts.exec(arrow!)!;
      const shaft = before! + after!;
      const shaftOffset = arrowColumns![0] + leftDecoration!.length + leftHead!.length;
      const optionStart = shaftOffset + before!.length + 1;
      if ([leftHead!, rightHead!].some(head => head.length > 2 || head.length === 2 && head[0] !== head[1])) {
        const issue = fail(`Malformed mixed or repeated arrow head in "${arrow}".`,
          'Use one head character or repeat the same character, for example <-> or --//.',
          { location: messageAt(arrowColumns![0]), endLocation: messageAt(arrowColumns![1]) });
        return events.length ? { ...issue, sourceMap } : issue;
      }
      const reverse = Boolean(leftHead && !rightHead);
      const receivingHead = reverse ? leftHead! : rightHead!;
      const slantColumns = beforeArrow ?? afterArrow;
      let slant: number | undefined;
      let slantAt: SourceLocation | undefined;
      if (slantColumns) {
        const optionAt = messageAt(slantColumns[0]);
        // PlantUML Sequence, “Slanted or odd arrows”, attaches one
        // pixel shift to the receiving head in the compact spelling.
        // The JSON slant is still an occurrence offset after lowering.
        // https://plantuml.com/sequence-diagram
        if (beforeArrow && afterArrow) return fail('A message accepts one slant option beside its receiving head.', undefined,
          { location: messageAt(afterArrow[0]) });
        if (reverse !== Boolean(beforeArrow)) return fail('Put the slant beside the receiving head: ->(20) or (20)<-.', undefined,
          { location: optionAt });
        if (!/^(?:<{1,2}|>{1,2})$/.test(receivingHead) || (reverse ? leftDecoration : rightDecoration)) {
          return fail('Slant source syntax requires a full undecorated head beside the option.', undefined, { location: optionAt });
        }
        const digits = (leftSlant ?? rightSlant)!.slice(1, -1);
        slantAt = messageAt(slantColumns[0] + 1);
        if (!/^\d+$/.test(digits)) return fail('A slant option contains unsigned integer digits without spaces.', undefined,
          { location: slantAt });
        slant = Number(digits);
        if (slant > 2147483647) return fail('A slant option must be between 0 and 2147483647.', undefined, { location: slantAt });
      }
      const plainArrow = leftDecoration! + leftHead! + shaft + rightHead! + rightDecoration!;
      if (kind && plainArrow !== '->' && plainArrow !== '<-') {
        return fail('Lifecycle messages use -> or <- after create or destroy.', undefined,
          { location: messageAt(arrowColumns![0]) });
      }
      const arrowPaint = options === undefined ? undefined : readSequenceArrowOptions(options, optionStart);
      if (arrowPaint && 'message' in arrowPaint) return fail(arrowPaint.message,
        arrowPaint.hint ?? (arrowPaint.code === 'text-unsupported' ? 'Use a CSS named color or hexadecimal color.' : undefined),
        { code: arrowPaint.code, location: messageAt(arrowPaint.offset) });
      for (const bold of arrowPaint?.bold ?? []) sourceWarnings.push(withSourceContext({
        severity: 'warning', code: 'sequence-arrow-noop', path: '$', location: messageAt(bold),
        message: 'The sequence bold arrow option is accepted without a stroke change by the pinned native dialect.',
        hint: 'Use a numeric shaft width in canonical JSON for a wider pen.',
      }, lines));
      const shortcutAt = shortcutColumns && messageAt(shortcutColumns[0]);
      const actions = shortcutToken === undefined ? undefined : executionShortcuts[shortcutToken];
      if (shortcutToken && shortcutAt) {
        if (!actions && shortcutToken !== '**' && shortcutToken !== '!!') return fail('Conflicting or duplicated message shortcuts.',
          'Use ++, --, --++/++--, ** or !!; creation/destruction cannot combine with execution shortcuts.',
          { location: shortcutAt, endLocation: messageAt(shortcutColumns[1]) });
        if (kind) return fail('A legacy lifecycle message prefix cannot combine with shortcuts.',
          'Use a standalone create/destroy directive, or one **/!! shortcut.', { location: shortcutAt });
      }
      const paint = paintColumns && readActivationPaint(line, start + paintColumns[0]);
      if (paint && 'message' in paint) return fail(paint.message, paint.hint, { code: paint.code, location: at(paint.column) });
      if (classIssue) return fail(classIssue.message, classIssue.hint,
        { location: at(classIssue.offset), expected: classIssue.expected });
      if (classes && (!leftToken || !rightToken || ['[', '?'].includes(leftToken) || [']', '?'].includes(rightToken)))
        return fail('Trailing message selectors require two participant endpoints.',
          'Name both participants before <<style>>, or style external messages in canonical JSON/builders.',
          { location: at(classes.offsets[0]! - 2) });
      if (classes && classes.end < line.length && line[classes.end] !== ':' && !line.startsWith('[[', classes.end))
        return fail('Unexpected option after message style groups.',
          'Put lifetime shortcuts and execution colors before <<style>>, then optional [[URL]] and : caption.',
          { location: at(classes.end), expected: [':', 'end of line'] });
      if (paintTail) {
        const point = messageAt(paintTail[0]);
        if (messageLink && line.startsWith('[[', start + paintTail[0])) {
          return fail('A message has two element links.', 'Keep one [[URL]] before the caption.', { location: point });
        }
        return fail('Expected : followed by a message label, or the end of the line.',
          'Put a colon between the receiving participant and the label, for example caller -> service: request.',
          { location: point, expected: [':', 'end of line'] });
      }
      const leftLocation = messageAt(leftColumns?.[0] ?? arrowColumns![0]);
      const rightLocation = rightColumns ? messageAt(rightColumns[0]) :
        at(line.length - line.slice(start + (afterArrow?.[1] ?? arrowColumns![1])).trimStart().length);
      // PlantUML Sequence “Incoming and outgoing messages” and “Short
      // arrows”, https://plantuml.com/sequence-diagram. A side describes the
      // drawing edge. UML 2.5.1 §§17.4.3 and 17.4.4.1 leave the other end
      // outside the shown Interaction, so it must not create a Lifeline.
      for (const [token, at] of [[leftToken, leftLocation], [rightToken, rightLocation]] as const)
        if (token === '""') return fail('Participant names cannot be empty.', 'Supply a nonempty name.', { location: at });
      const endpoint = (token: string | undefined, side: 'left' | 'right'): MessageEndpoint => {
        if (!token || token === '[' || token === ']' || token === '?') {
          return { kind: 'boundary', side, ...(token === '?' && { short: true }) };
        }
        return participantId(sourceIdentity(token));
      };
      const left = endpoint(leftToken, 'left');
      const right = endpoint(rightToken, 'right');
      if (typeof left !== 'string' && typeof right !== 'string') {
        return fail('A sequence message needs at least one participant endpoint.',
          'Replace one boundary marker with a participant ID or a quoted participant name.', { location: rightLocation });
      }
      for (const [id, token, point] of [[left, leftToken, leftLocation], [right, rightToken, rightLocation]] as const) {
        if (typeof id !== 'string' || !token) continue;
        // Only inferred display captions need display decoding. Every
        // spelling, including an explicit alias, still resolves by identity.
        const display = validIdentifier.test(token) ? undefined : readInlineDisplay(token, point, token.startsWith('"'));
        const created = add(id, point, { label: display?.text });
        if (created !== undefined && display) setParticipantCaption(created, display);
      }

      // Independently follow PlantUML Sequence “Basic Examples” and “Change
      // arrow style”. Reverse spelling changes which token is the sender.
      // First appearance still determines the order of inferred lifelines.
      // PlantUML Sequence, “Change arrow style”. A bidirectional
      // spelling gives one Message a second head. Its semantic sender
      // remains on the left and its receiving head selects the sort.
      // https://plantuml.com/sequence-diagram
      const async = receivingHead.length === 2;
      const dashed = shaft.length > 1;
      const sourceHead = leftHead && rightHead ? compactHead(leftHead, true) : undefined;
      const wing = receivingHead[0] === '/' || receivingHead[0] === '\\';
      const headlessCross = !leftHead && !rightHead && leftDecoration === 'x' && rightDecoration !== 'x';
      const targetHead = sourceHead || wing ? compactHead(receivingHead, reverse)
        : headlessCross ? { shape: 'filled' as const } : undefined;
      const sourceDecoration = compactDecoration((reverse ? rightDecoration : leftDecoration)!);
      const targetDecoration = compactDecoration((reverse ? leftDecoration : rightDecoration)!);
      const notation: SequenceArrow = {
        ...(sourceHead && { sourceHead }), ...(targetHead && { targetHead }),
        ...(sourceDecoration && { sourceDecoration }), ...(targetDecoration && { targetDecoration }),
        ...(async && dashed && { line: 'dashed' }),
      };
      const messageLabel = labelColumns && readInlineDisplay(label!, messageAt(labelColumns[0]));
      const alignment = messageLabel?.alignment;
      const from = reverse ? right : left;
      const to = reverse ? left : right;
      // PlantUML Sequence, “Message to Self”. Resolve both identities
      // before interpreting the left-facing spelling as a left loop.
      // https://plantuml.com/sequence-diagram
      const leftLoop = reverse && typeof from === 'string' && from === to;
      // PlantUML Sequence, “Shortcut syntax for activation, deactivation,
      // creation”. When the receiver is outside the view, !! ends the
      // known sender after the outgoing message. A boundary ** warns.
      // https://plantuml.com/sequence-diagram
      const shortcut = shortcutToken === '**' ? 'create' : shortcutToken === '!!' ? 'destroy' : undefined;
      const boundaryCreation = shortcut === 'create' && (typeof from !== 'string' || typeof to !== 'string');
      const destroyedSender = shortcut === 'destroy' && typeof from === 'string' && typeof to !== 'string' ? from : undefined;
      const targetLifecycle = boundaryCreation || destroyedSender ? undefined : shortcut;
      const creation = pendingCreation;
      if (creation) {
        if (to !== creation.participant) return fail(`The first message after create must be received by ${creation.participant}.`,
          'Move the create directive immediately before the intended receiving message.');
        if (kind || targetLifecycle) return fail('A message cannot combine a pending create directive with a lifetime shortcut.',
          'Choose a standalone create directive or a single ** shortcut.');
        pendingCreation = undefined;
      }
      if (boundaryCreation && shortcutAt) {
        sourceWarnings.push(withSourceContext({
          severity: 'warning', code: 'sequence-boundary-create-noop', path: '$', location: shortcutAt,
          message: 'A boundary creation shortcut has no creation effect in the pinned source dialect.',
          hint: 'Use create ID before an incoming boundary message, or author canonical lifecycle: "create" on a message received by that participant.',
        }, lines));
      }
      const lifecycle = creation ? 'create' : targetLifecycle;
      const destruction = kind === 'destroy' || lifecycle === 'destroy';
      const destroyed = destroyedSender ?? (destruction && typeof to === 'string' ? to : undefined);
      hasCreation ||= kind === 'create' || lifecycle === 'create';
      hasDestruction ||= destruction || destroyedSender !== undefined;
      if (destroyed) {
        // A destruction ends every execution on that Lifeline.
        // OMG UML 2.5.1 §§17.4.3.4 and 17.4.4.2.
        activeExecutions.delete(destroyed);
        activeCalls = activeCalls.filter(call => call.participant !== destroyed);
        for (const frame of frames) if (frame.kind === 'fragment') frame.executions.delete(destroyed);
      }
      interactionAnchor = true;
      const style = { ...arrowPaint?.paint, ...(alignment && { text: { alignment: alignment.value } }) };
      const message: SourceMessage = {
        type: 'message', from, to,
        // Inkstick lifecycle prefixes select the canonical message kind.
        // OMG UML 2.5.1 §17.4.4.1 puts the occurrence at the receiver.
        label: messageLabel?.text ?? '', kind: kind ?? (async ? 'async' : dashed ? 'reply' : 'sync'),
        // UML 2.5.1 §17.4.4.1 ties creation to the receiving MessageEnd.
        // Keep the compact arrow style independent of the lifetime change.
        ...(lifecycle && { lifecycle }),
        ...(slant !== undefined && { slant }),
        ...(anchored && { anchor: anchored.name }),
        ...(parallelAt && { parallel: true }),
        ...(classes && { styleClasses: classes.names }),
        ...(leftLoop && { selfLoopSide: 'left' as const }),
        ...(messageLink && { link: messageLink.link }),
        ...(Object.keys(notation).length && { notation }),
        ...(Object.keys(style).length && { style }),
      };
      const key = append(message, parallelAt ?? anchorAt ?? location);
      if (parallelAt) sourceMap[key + '.parallel'] = parallelAt;
      if (classes) {
        sourceMap[key + '.styleClasses'] = at(classes.offsets[0]!);
        for (const [index, offset] of classes.offsets.entries()) sourceMap[`${key}.styleClasses.${index}`] = at(offset);
      }
      if (slantAt) {
        sourceMap[key + '.slant'] = slantAt;
        if (typeof from !== 'string' || typeof to !== 'string') {
          return { ...fail('Slant source syntax requires two participant endpoints.', undefined, { location: slantAt }), sourceMap };
        }
      }
      rememberMessage(message, key);
      // The compact switch follows the written reverse head. Forward
      // dashed replies, self loops and external ends keep their usual side.
      if (reverse && typeof from === 'string' && typeof to === 'string' && from !== to)
        responseMessages.set(message, key);
      for (const [field, offset] of Object.entries(arrowPaint?.offsets ?? {}))
        sourceMap[`${key}.style.${field}`] = messageAt(offset);
      if (sourceHead || targetHead || sourceDecoration || targetDecoration) {
        const [arrowStart, arrowEnd] = arrowColumns!;
        const first = messageAt(arrowStart), last = messageAt(arrowEnd - 1);
        const left = messageAt(arrowStart + leftDecoration!.length);
        const right = messageAt(arrowEnd - rightDecoration!.length - rightHead!.length);
        sourceMap[key + '.notation'] = first;
        if (sourceHead) {
          sourceMap[key + '.notation.sourceHead.shape'] = left;
          if (sourceHead.half) sourceMap[key + '.notation.sourceHead.half'] = left;
        }
        if (targetHead) {
          const headAt = headlessCross ? first : reverse ? left : right;
          sourceMap[key + '.notation.targetHead.shape'] = headAt;
          if ('half' in targetHead && targetHead.half) sourceMap[key + '.notation.targetHead.half'] = headAt;
        }
        if (sourceDecoration) sourceMap[key + '.notation.sourceDecoration'] = reverse ? last : first;
        if (targetDecoration) sourceMap[key + '.notation.targetDecoration'] = reverse ? first : last;
        if (notation.line) sourceMap[key + '.notation.line'] = messageAt(before!.length ? shaftOffset : optionStart + options!.length + 1);
      }
      if (anchorAt) sourceMap[key + '.anchor'] = anchorAt;
      sourceMap[`${key}.from`] = reverse ? rightLocation : leftLocation;
      sourceMap[`${key}.to`] = reverse ? leftLocation : rightLocation;
      if (leftLoop) sourceMap[`${key}.selfLoopSide`] = messageAt(arrowColumns![0]);
      const lifecycleAt = creation?.location ?? shortcutAt;
      if (lifecycle && lifecycleAt) sourceMap[`${key}.lifecycle`] = lifecycleAt;
      if (shortcutAt) sourceMap[`${key}.shortcuts`] = shortcutAt;
      if (messageLink) pageStyles.bindHyperlink(`${key}.link`, messageLink.link, messageLink.location);
      if (messageLabel) mapInlineDisplay(sourceMap, `${key}.label`, messageLabel);
      if (alignment) sourceMap[`${key}.style.text.alignment`] = alignment.location;
      // PlantUML Sequence, “Lifeline Activation and Destruction”. The
      // authored dash distinguishes automatic call and reply behavior.
      // Paint and theme cannot change that execution decision.
      // https://plantuml.com/sequence-diagram
      const automatic = autoactivate && !kind && !lifecycle && !destroyedSender && !actions?.length;
      const effectiveActions: readonly ExecutionAction[] = automatic ? [dashed ? 'deactivate' : 'activate'] : actions ?? [];
      if (shortcutAt || effectiveActions.length) {
        const effectAt = shortcutAt ?? location;
        const appendShortcut = (type: ExecutionAction | 'destroy', participant: string) => {
          // PlantUML Sequence allows a literal fill beside ++. Reuse
          // the standalone activation color reader for the same span.
          // https://plantuml.com/sequence-diagram
          const style = type === 'activate' && paint && { background: paint.color, fill: 'solid' as const };
          const path = append({ type, participant, ...(style && { style }) }, effectAt);
          if (responseMessages.has(message)) responseEffects.push(path);
          // Derived events retain the originating message's endpoint
          // and shortcut positions, including an authored element link.
          sourceMap[`${path}.from`] = sourceMap[`${key}.from`]!;
          sourceMap[`${path}.to`] = sourceMap[`${key}.to`]!;
          if (messageLabel) mapInlineDisplay(sourceMap, `${path}.label`, messageLabel);
          if (shortcutAt) sourceMap[`${path}.shortcuts`] = shortcutAt;
          if (slantAt) sourceMap[`${path}.slant`] = slantAt;
          if (leftLoop) sourceMap[`${path}.selfLoopSide`] = sourceMap[`${key}.selfLoopSide`]!;
          if (messageLink) sourceMap[`${path}.link`] = messageLink.location;
          if (style && paintColumns) sourceMap[`${path}.style.background`] = messageAt(paintColumns[0]);
          return path;
        };
        if (destroyedSender) {
          const path = appendShortcut('destroy', destroyedSender);
          sourceMap[`${path}.participant`] = effectAt;
        }
        // PlantUML Sequence execution shortcuts follow authored order.
        // UML 2.5.1 §17.5.3 places the resulting span on a Lifeline.
        // For a boundary message both actions use its sole known end.
        for (const action of effectiveActions) {
          const activate = action === 'activate';
          const main = activate ? to : from;
          const participant = typeof main === 'string' ? main : activate ? from : to;
          if (typeof participant !== 'string') continue;
          if (!activate) activeCalls.pop();
          if (!activate && !activeExecutions.has(participant)) {
            if (automatic) continue;
            sourceWarnings.push(withSourceContext({
              severity: 'warning', code: 'sequence-execution-noop', path: '$', location: effectAt,
              message: 'This deactivation shortcut has no active execution to close.',
              hint: 'The native source shortcut is a no-op here. Use ++ or activate before closing an execution.',
            }, lines));
            continue;
          }
          updateExecution(participant, activate ? 1 : -1);
          if (activate) activeCalls.push({ participant, origin: lastMessage });
          appendShortcut(action, participant);
        }
      }
      continue;
    }

    const participant = participantHead.exec(line);
    if (participant) {
      const start = line.length - line.slice(participant[0].length).trimStart().length;
      if (line[start] === '"') {
        const token = readSequenceParticipant(line, start, true);
        if ('message' in token) return fail(token.message, token.hint, { location: at(token.column), expected: ['"'] });
      }
      return fail('Expected a participant ID or a double-quoted name.',
        'Use a stable ID such as service, or a quoted display name such as "Payment API".', {
          location: at(start),
          expected: ['participant ID', 'quoted name'],
        });
    }
    if (parallelNote || graphNoteOpening(line)) return fail('Expected over, left, right or across after a note; ref uses over.',
      'Write note over A: text, note left of A: text, or ref over A, B: interaction.',
      { expected: ['over', 'left', 'right', 'across'] });
    if (/^(?:alt|opt|loop|note|title)\b/i.test(line)) {
      return fail('This statement is outside the supported Sequence text subset.',
        'Use participant declarations and message arrows.', { code: 'text-unsupported' });
    }
    const unparsedSlant = strayRightSlant.exec(line);
    if (unparsedSlant) {
      const bracket = unparsedSlant.indices![2]![0];
      if (unparsedSlant[1]) return fail('Expected a participant ID or a double-quoted name.',
        'Put (20) immediately beside the receiving head.', { location: at(bracket) });
      if (!line.slice(bracket + 1).includes(')')) return fail('Unclosed slant option; use (20) immediately beside the receiving head.',
        'Close the offset with ) before the participant name.', { location: at(bracket) });
    }
    // Person is a PlantUML Deployment stencil. With a Sequence
    // participant already in scope, the next token is read as a shaft.
    // https://plantuml.com/deployment-diagram
    const personName = /^person\s+(?=\S)/i.exec(line);
    if (personName) return fail('Expected a sequence message arrow.',
      'Use one or two matching head characters at each end, optional o/x decorations and one [#color,dashed/dotted/hidden/bold] list. A slant belongs beside a full receiving head: ->(20) or (20)<-.',
      { location: at(personName[0].length) });
    const detachedSlant = detachedLeftSlant.exec(line);
    if (detachedSlant) return fail('Expected a sequence message arrow.',
      'Put (20) immediately beside the receiving head.', { location: at(detachedSlant.indices![1]![0]) });
    const malformedOptions = strayArrowOption.exec(line);
    if (malformedOptions) {
      const bracket = malformedOptions.indices![3]![0];
      if (/^[#a-z]/i.test(line.slice(bracket + 1)) && !line.slice(bracket + 1).includes(']')) return fail('Unclosed arrow options; close the bracket with ].',
        'Place a closing ] before the receiving endpoint.', { location: at(bracket), expected: [']'] });
      const shaft = malformedOptions[1]!;
      if (shaft && malformedOptions[2]) return fail(`Malformed message arrow ${JSON.stringify(shaft)}.`,
        'Place arrow options directly against the shaft.', { location: at(malformedOptions.indices![1]![0]) });
    }
    return fail('Expected a message with a sender and receiver.', 'Write an arrow such as Reader -> Library: lookup.');
  }

  if (opening && !closing) {
    return { ok: false, diagnostics: [withSourceContext({
      severity: 'error', code: 'text-syntax', path: '$', message: 'Expected @enduml.',
      hint: 'Close the @startuml envelope.',
      location: { line: lines.length, column: (lines.at(-1)?.length ?? 0) + 1 },
    }, lines)] };
  }
  for (const frame of [...frames].reverse()) {
    if (frame.kind === 'group') continue;
    const creationError = finishCreationOperand(frame);
    if (creationError) return creationError;
  }
  if (pendingCreation) return failAt(pendingCreation.location, 'A create directive has no receiving message.',
    `Follow create with the first message to ${pendingCreation.participant}.`);
  const exportOptions = sizing.finish();
  if (sizing.diagnostics.some(row => row.severity === 'error')) return { ok: false, diagnostics: sizing.diagnostics };
  const documentStyle = pageStyles.finish('sequence', annotations.fields, exportOptions);
  pageStyles.finishFrameShadows(events);
  const angleLabels = documentStyle.stereotypeDelimiters === 'angle';
  // A later skinparam can change the display spelling of an earlier tag.
  // Settle the labels and their field origins before reordering the roster.
  for (const [participant, { groups, location }] of storedStereotypes) {
    const labels = participantStereotypeLabels(groups, angleLabels);
    nodes[participant]!.stereotypes = labels;
    for (const [index, label] of labels.entries()) {
      const path = `participants.${participant}.stereotypes.${index}`;
      const at = { ...location, column: location.column + groups[index]!.column };
      sourceMap[path] = at;
      if (typeof label === 'string') continue;
      const inner = { ...at, column: at.column + 2 };
      sourceMap[path + '.name'] = inner;
      if (label.label !== undefined) sourceMap[path + '.label'] = inner;
      if (label.delimiters !== undefined) sourceMap[path + '.delimiters'] = at;
    }
  }
  if (!pageStyles.error) pageStyles.finishParticipantTypography(nodes, view?.stereotypes !== false, events,
    boxes.some(box => box.caption.text && box.members.size && box.style?.text?.size === undefined));
  for (const frame of frames) if (frame.kind === 'fragment') endOperandExecutions(frame);
  if (sourceMap.executionOrder) sourceWarnings.unshift(displayExecutionWarning(lines, sourceMap.executionOrder));
  const warnings = sourceWarnings.flatMap(warning => {
    const resolved = typeof warning === 'function' ? warning(angleLabels) : warning;
    return resolved ? [resolved] : [];
  });
  const diagnostics = sizing.diagnostics.concat(pageStyles.diagnostics, warnings, frames.reverse().map(({ event, path, location }) =>
    {
      const scope = event.type === 'fragment' ? `${event.operator} fragment`
        : event.notation === 'partition' ? 'partition' : 'visual group';
      const kind = event.type === 'fragment' ? 'fragment' : event.notation ?? 'group';
      return withSourceContext({
        severity: 'warning', code: `sequence-implicit-${kind}-end`, path, location,
        message: `The ${scope} closes implicitly at the diagram end.`,
        hint: 'Add an explicit end for each open visual block before appending more messages.',
      }, lines);
    }));
  if (pageStyles.error) return { ok: false, diagnostics: [...diagnostics, pageStyles.error] };
  pageStyles.finishSourceLinks();
  const responseCaptionAt = pageStyles.responseCaptionBelowAt;
  if (responseCaptionAt) {
    for (const [message, path] of responseMessages) {
      message.labelPosition = 'below';
      sourceMap[path + '.labelPosition'] = responseCaptionAt;
    }
    for (const path of responseEffects) sourceMap[path + '.labelPosition'] = responseCaptionAt;
  }
  const order = [...participantOrder];
  reorderIndexedLocations(sourceMap, 'participants', order);
  const participants = order.map(index => nodes[index]!);
  const firstBox = boxes[0];
  if (firstBox && !participants.length) return failAt(firstBox.location,
    'Participant boxes need a participant declaration or reference.',
    'Declare a participant or add a message. Empty boxes are omitted when other participants exist.');
  const boxIndices = new Map<SourceParticipantBox, number>();
  const visibleBoxes = boxes.flatMap(box => {
    const { caption, style, location, members } = box;
    if (!members.size) {
      diagnostics.push(withSourceContext({
        severity: 'warning', code: 'sequence-empty-box', path: '$', location,
        message: 'This participant box has no members and is omitted.',
        hint: 'Declare or first reference a participant inside the box.',
      }, lines));
      return [];
    }
    const index = boxIndices.size;
    boxIndices.set(box, index);
    const path = 'boxes.' + index;
    sourceMap[path] = location;
    if (caption.text) mapInlineDisplay(sourceMap, path + '.label', caption);
    return [{ participants: [...members], ...(caption.text && { label: caption.text }), ...(style && { style }) }];
  });
  for (const box of openBoxes.reverse()) {
    const index = boxIndices.get(box);
    if (index === undefined) continue;
    diagnostics.push(withSourceContext({
      severity: 'warning', code: 'sequence-implicit-box-end', path: 'boxes.' + index, location: box.location,
      message: 'The participant box closes implicitly at the diagram end.',
      hint: 'Add end box to make the membership boundary explicit.',
    }, lines));
  }
  const boxBoundaryPadding = pageStyles.finishBoxBoundaryPadding(visibleBoxes.length > 0, diagnostics);
  const underline = pageStyles.participantUnderlineAt;
  if (underline) participants.forEach((participant, index) => {
    participant.headerUnderline = true;
    sourceMap['participants.' + index + '.headerUnderline'] = underline;
  });
  // PlantUML Sequence, "Note over all participants", includes identities
  // introduced after the note and retains the final displayed order.
  // https://plantuml.com/sequence-diagram
  for (const note of acrossNotes) note.over = participants.map(participant => participant.id);
  // Adjacent markers after PlantUML Sources envelope extraction express
  // an intentional empty drawing. Retained physical blank rows have a
  // distinct native reader outcome. Edition declarations are model metadata.
  // https://plantuml.com/sources
  if (opening && closing && !participants.length && !events.length) {
    const firstBodyLine = opening + 1;
    const body = lines.slice(opening, closing - 1).filter((row, index) =>
      !row.trimStart().startsWith("'") && sourceMap.umlVersion?.line !== firstBodyLine + index &&
      sourceMap.type?.line !== firstBodyLine + index);
    if (!body.length) sourceMap.emptyView = { line: opening, column: 1 };
    else if (body.every(row => !row.trim())) return {
      ok: false, ...(sourceMap.type && { sourceMap }), diagnostics: [...diagnostics, withSourceContext({
        severity: 'error', code: 'text-syntax', path: '$', location: { line: firstBodyLine, column: 1 },
        message: 'An empty UML envelope contains retained blank body rows.',
        hint: 'Remove the blank rows between @startuml and @enduml, or add diagram content. JSON/builders can use emptyView: true.',
      }, lines)],
    };
    // PlantUML Common commands and Skinparam. A successfully read style
    // or output size can fill an otherwise empty canvas. Use the first
    // presentation row for navigation and keep visible headings separate.
    // https://plantuml.com/commons
    // https://plantuml.com/skinparam
    else if (presentation && !ignoreNewpages && !mainframe.fields.mainframe && !hasDocumentAnnotations(annotations.fields))
      sourceMap.emptyView = presentation;
  }
  if (stereotypePosition && participants.length) {
    (view ??= {}).stereotypePosition = stereotypePosition.value;
    sourceMap['view.stereotypePosition'] = stereotypePosition.at;
    sourceMap.view ??= stereotypePosition.at;
  }
  const input: Extract<TextDiagramInput, { type: 'sequence' }> = {
    version: 1, type: 'sequence', participants, events, ...annotations.fields, ...mainframe.fields, ...documentStyle,
    ...(view && { view }),
    ...(visibleBoxes.length && { boxes: visibleBoxes }),
    ...(boxBoundaryPadding !== undefined && { boxBoundaryPadding }),
    ...(umlVersion !== undefined && { umlVersion }),
    ...(numbering !== undefined && { numbering }),
    ...(groupCreole && { textFormat: 'creole' }),
    ...(sourceMap.emptyView && { emptyView: true }),
    ...(sourceMap.executionOrder && { executionOrder: 'display' }),
  };
  if (hasDestruction || hasCreation) {
    // UML 2.5.1 §17.4.4 defines creation and termination occurrences.
    // Use canonical branch analysis before choosing a displayed lifetime
    // so an ordinary independent operand retains its own lifetime.
    const canonical = SequenceSchema.safeParse(input);
    const invalid = canonical.success && resolveSequenceLifetimes(canonical.data).diagnostics.find(
      row => row.severity === 'error' && (row.code === 'destroyed-lifeline' ||
        (hasCreation && (row.code === 'uncreated-lifeline' || row.code === 'duplicate-create'))));
    if (invalid) {
      input.lifetimePolicy = 'display';
      sourceMap.lifetimePolicy = sourceLocation(sourceMap, invalid.path) ?? sourceMap.$!;
    }
  }
  const snapshotIssue = lowerSequenceMessageStyles(input, sourceMap, lines);
  if (snapshotIssue) return { ok: false, sourceMap, diagnostics: [...diagnostics, snapshotIssue] };
  return { ok: true, input, sourceMap, diagnostics, sourceStyleFamily: 'sequence' };
}
