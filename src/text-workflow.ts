import { colorHex, normalizeColor } from './colors.js';
import { PaintError, parseBackgroundPaint } from './paint.js';
import { clearInlineGraphArrowGradients } from './text-graph-arrow-gradients.js';
import { activityArrowGap, activityLinkPaint, activityPaintedArrow, readActivityArrowPaint, type ActivityArrowPaint } from './text-activity-arrow-paint.js';
import { TextPageStyles, isPageStyleDirective } from './text-page-style.js';
import { TextDocumentAnnotations } from './text-document-annotations.js';
import { isMainframeDirective, TextMainframe } from './text-mainframe.js';
import { TextExportSizing, isExportSizingDirective } from './text-export-size.js';
import { isUmlEditionDeclaration, readUmlEditionDeclaration } from './text-uml-edition.js';
import { withSourceContext, type Diagnostic, type SourceLocation } from './diagnostics.js';
import type { Direction, GraphInput, NodeKind, ViewRule } from './model.js';
import { classifierVisibility, type SourceMap, type TextCompilation } from './text-source.js';
import { isWorkflowListMarker, readWorkflowAction, readWorkflowListAction, workflowActionKind,
  type WorkflowActionSource } from './text-workflow-actions.js';
import { isCompactSequenceMessage } from './text-sequence.js';
import { isCompleteDashDottedPath, isImplicitDashRelationship } from './text-structural.js';
import { mapInlineDisplayOrigins, readInlineDisplay, type InlineDisplay } from './text-display.js';
import { elseHead, ifCloseHead, ifCloser, ifHead, readRepeatCondition, readWhileCondition, readWhileExit, readWorkflowConditional,
  readSwitchCaption, readWorkflowElse, repeatClose, repeatHead, switchCase, switchCloseHead, switchHead, whileClose, whileHead, workflowElseIf, type RepeatClosure } from './text-workflow-controls.js';
import { WorkflowPositions, workflowPositionHead, type WorkflowArrow, type WorkflowTail } from './text-workflow-positions.js';
import { readWorkflowContainer, workflowContainerClose, workflowContainerHead } from './text-workflow-containers.js';
import { readWorkflowNote, workflowNoteCloser, workflowNoteWord } from './text-workflow-notes.js';
import { readWorkflowLane } from './text-workflow-lanes.js';

type WorkflowFamily = 'flowchart' | 'activity';
const workflowHeader = /^diagram\s+(flowchart|activity)$/id;
const boundaryWord = /^(start|stop|end)$/i;
const terminationWord = /^(?:detach|kill)$/i;
const activityBoundaries = { start: 'initial', stop: 'final', end: 'flow-final' } as const;
const backwardHead = /^backward\s*:/i;
const connectorMarker = /^(?:#([A-Za-z0-9]+)\s*:\s*)?\((.*)\)$/du;
const connectorPaintHead = /^#[^\s:]+\s*:\s*\(/u;
const parallelHead = /^(fork|split)$/i;
const parallelAgain = /^(fork|split) again$/i;
const parallelClose = /^end\s*(fork|merge|split)(?:\s+\{([^{}]+)\})?$/id;
const parallelCloseHead = /^end\s*(?:fork|merge|split)(?=\s|;|$)/i;
const directions = new Map<string, Direction>([
  ['left to right direction', 'right'], ['right to left direction', 'left'],
  ['top to bottom direction', 'down'], ['bottom to top direction', 'up'],
]);

interface Conditional {
  kind: 'if';
  predicates: { id: string; location: SourceLocation }[];
  location: SourceLocation;
  branches: WorkflowTail[];
  terminations: WorkflowTermination[];
  hasElse: boolean;
}

interface WorkflowTermination {
  target: string;
  condition?: Conditional;
  detached: boolean;
  arrow?: WorkflowArrow;
  paintLocation?: SourceLocation;
}

interface WorkflowLoop {
  kind: 'while' | 'repeat';
  entry: string;
  location: SourceLocation;
  breaks: WorkflowTail[];
  returnAction?: string;
}

interface WorkflowSlice { id: string; index: number; }

interface WorkflowScope {
  kind: 'scope';
  owner: string;
  index: number;
  enclosing?: string;
  slices: Map<string, WorkflowSlice>;
  group?: string;
  shape: string;
  location: SourceLocation;
}

interface WorkflowSwitch {
  kind: 'switch';
  decision: string;
  branches: WorkflowTail[];
  cases: Set<string>;
  location: SourceLocation;
}

type ParallelKind = 'fork' | 'split';
interface WorkflowParallel {
  kind: 'parallel';
  mode: ParallelKind;
  entry: string;
  branches: WorkflowTail[];
  location: SourceLocation;
}

type WorkflowFrame = Conditional | WorkflowLoop | WorkflowScope | WorkflowSwitch | WorkflowParallel;

function branchTail(id: string, fallback: 'true' | 'false', location: SourceLocation, label?: string): WorkflowTail {
  const text = label?.trim();
  return { id, guard: text || fallback, guardDisplay: text ? 'plain' : 'hidden', location };
}

function selectsWorkflowList(value: string, structuralRelationship: boolean): boolean {
  if (!isWorkflowListMarker(value) || isCompactSequenceMessage(value)) return false;
  // A dash can also qualify classifier visibility or start a name.
  // The enclosing Activity reader still owns list rows after selection.
  return !classifierVisibility(value) && !structuralRelationship;
}

export function workflowFamily(lines: readonly string[]): WorkflowFamily | undefined {
  let container = false, activityContainer = false;
  for (const raw of lines) {
    const value = raw.trim();
    if (!value || value.startsWith("'") || /^@(?:start|end)uml$/i.test(value) || isUmlEditionDeclaration(value) ||
        isExportSizingDirective(value) || isPageStyleDirective(value) || isMainframeDirective(value) ||
        directions.has(value.toLowerCase()) || activityArrowGap.test(value) || workflowNoteWord(value) || workflowNoteCloser.test(value)) continue;
    const explicit = workflowHeader.exec(value)?.[1]?.toLowerCase();
    if (explicit === 'flowchart' || explicit === 'activity') return explicit;
    // Parentheses alone also declare a Use Case. Color identifies the
    // modern Activity marker directly. A plain marker waits for the
    // surrounding source to choose its reader.
    if (value.startsWith('|')) return 'activity';
    const marker = connectorMarker.exec(value);
    if (connectorPaintHead.test(value)) return 'activity';
    if (marker) continue;
    const scope = workflowContainerHead.exec(value)?.[1]?.toLowerCase();
    if (scope) {
      container = true;
      activityContainer ||= scope === 'group' || scope === 'partition';
      continue;
    }
    if (container && workflowContainerClose.test(value)) continue;
    // PlantUML Activity “Goto and Label Processing” and Deployment
    // “Declaring element” share label. Wait for an Activity statement
    // before giving a simple leading label to the workflow reader.
    // https://plantuml.com/activity-diagram-beta#2f8a92e645aba14f
    // https://plantuml.com/deployment-diagram#e5cec68ef9127fc4
    const position = workflowPositionHead(value);
    if (position) {
      if (position.command === 'label' && position.name === undefined) return undefined;
      continue;
    }
    // A leading colon followed by an actor delimiter can start a Use Case
    // declaration or link. Only action text selects the Activity reader.
    const action = value.startsWith(':') && !/^:[^:]+:\/?(?:$|\s+(?:as\b|[-.<]))/i.test(value);
    const annotation = activityPaintedArrow.test(value) || activityLinkPaint.test(value) || /^->\s*.*;$/.test(value);
    // A list-looking relationship at the beginning can be followed by
    // an unambiguous modern Activity token. The Activity then owns it.
    const structuralRelationship = isImplicitDashRelationship(value) || isCompleteDashDottedPath(value);
    if (structuralRelationship && lines.some(row => {
      const statement = row.trim();
      return boundaryWord.test(statement) || workflowHeader.test(statement) || statement.startsWith(':') && statement.endsWith(';');
    })) return 'activity';
    if (boundaryWord.test(value) || terminationWord.test(value) || action || whileHead.test(value) || whileClose.test(value) || repeatHead.test(value) || repeatClose.test(value) || backwardHead.test(value) || ifHead.test(value) || elseHead.test(value) || ifCloseHead.test(value) || workflowElseIf(value) || /^switch\s*\(/i.test(value) || parallelHead.test(value) || /^break\b/i.test(value) ||
      annotation && lines.some(line => boundaryWord.test(line.trim())) || selectsWorkflowList(value, structuralRelationship)) return 'activity';
    return undefined;
  }
  if (activityContainer) return 'activity';
}

export function compileWorkflow(lines: readonly string[], type: WorkflowFamily): TextCompilation {
  const nodes: GraphInput['nodes'] = [];
  const edges: NonNullable<GraphInput['edges']> = [];
  const sourceMap: SourceMap = { $: { line: 1, column: 1 } };
  const sizing = new TextExportSizing(lines, sourceMap);
  const pageStyles = new TextPageStyles(lines, sourceMap, { workflowMargin: true });
  const annotations = new TextDocumentAnnotations(lines, sourceMap);
  const mainframe = new TextMainframe(lines, sourceMap);
  let tails: WorkflowTail[] = [];
  const frames: WorkflowFrame[] = [];
  const populated = new Set<string>();
  let owner: string | undefined;
  let selectedLane: string | undefined;
  const laneAliases = new Map<string, { id: string; index: number; location: SourceLocation }>();
  const partitionGroups: NonNullable<GraphInput['partitionGroups']> = [];
  const containerNotices: { text: string; at: SourceLocation }[] = [];
  let lastVertex: string | undefined;
  const conditionalChains: NonNullable<GraphInput['conditionalChains']> = [];
  const fixedConditionViews = new Set<string>();
  const conditionalMerges = new Map<string, { chain: boolean; location: SourceLocation }>();
  const diagnostics: Diagnostic[] = [];
  const stereotypeViews = new Map<string, ViewRule>();
  const positions = new WorkflowPositions(lines, sourceMap, diagnostics);
  const exitCaptions = new Map<string, InlineDisplay>();
  let pendingArrow: WorkflowArrow | undefined;
  let terminal: WorkflowTermination | undefined;
  let arrowGap: { width: number; location: SourceLocation } | undefined;
  let umlVersion: string | undefined;
  let direction: Direction | undefined;
  let envelope: 'none' | 'open' | 'closed' = 'none';

  const appendEdge = (tail: WorkflowTail, target: string, location: SourceLocation, arrow = tail.arrow) => {
    const key = `edges.${edges.length}`;
    const edge: typeof edges[number] = {
      from: tail.id, to: target, kind: 'control-flow',
      ...(tail.guard !== undefined && { guard: tail.guard, guardDisplay: tail.guardDisplay }),
      ...(arrow?.label !== undefined && { label: arrow.label }),
      ...(arrow?.paint && { style: arrow.paint.style }),
    };
    edges.push(edge);
    sourceMap[key] = location;
    if (tail.location) sourceMap[key + '.guard'] = tail.location;
    if (tail.guardSource) mapInlineDisplayOrigins(sourceMap, key + '.guard', tail.guardSource);
    const exitCaption = exitCaptions.get(tail.id);
    if (exitCaption && tail.guard === exitCaption.text) mapInlineDisplayOrigins(sourceMap, key + '.guard', exitCaption);
    exitCaptions.delete(tail.id);
    if (arrow?.label !== undefined) sourceMap[key + '.label'] = arrow.location;
    if (arrow?.paint) {
      sourceMap[key + '.style'] = arrow.location;
      for (const [field, origin] of Object.entries(arrow.paint.origins))
        sourceMap[key + '.style.' + field] = origin;
    }
    return edge;
  };

  const scopeFrames = () => frames.filter((frame): frame is WorkflowScope => frame.kind === 'scope');

  const selectedOwner = () => {
    if (!selectedLane) return owner;
    let parent = selectedLane;
    for (const frame of scopeFrames()) {
      let slice = frame.slices.get(selectedLane);
      if (!slice) {
        // A lane selection can leave this scope empty. Real vertices and
        // label positions bring a slice into the selected lane on demand.
        // UML 2.5.1 §§15.6.3.1 and 15.6.4.1 describe nested partitions.
        // https://www.omg.org/spec/UML/2.5.1/PDF
        const authored = nodes[frame.index]!;
        const id = `_text_${authored.kind}_${nodes.length + 1}`;
        const index = nodes.length;
        nodes.push({ ...authored, id, parent, partitionGroup: frame.group });
        slice = { id, index };
        populated.add(parent);
        frame.slices.set(selectedLane, slice);
        const template = `nodes.${frame.index}`;
        const path = `nodes.${index}`;
        for (const [key, origin] of Object.entries(sourceMap)) {
          if (key === template || key.startsWith(template + '.')) sourceMap[path + key.slice(template.length)] = origin;
        }
      }
      parent = slice.id;
    }
    return parent;
  };

  const createNode = (kind: NodeKind, label: string | undefined, location: SourceLocation, predicate = false, root = false,
    placement?: { parent?: string }) => {
    if (kind !== 'note') finishTerminal();
    const parent = root ? undefined : placement ? placement.parent : selectedOwner();
    const id = `_text_${kind}_${nodes.length + 1}`;
    const path = `nodes.${nodes.length}`;
    sourceMap[path] = location;
    if (parent) {
      populated.add(parent);
      sourceMap[path + '.parent'] = location;
    }
    nodes.push({ id, kind, ...(label !== undefined && { label }), ...(parent && { parent }),
      ...(predicate && { style: { conditionStyle: 'inside' } }) });
    if (kind !== 'group' && kind !== 'swimlane' && kind !== 'note') lastVertex = id;
    return id;
  };

  const append = (kind: NodeKind, label: string | undefined, location: SourceLocation, terminal = false, predicate = false) => {
    const id = createNode(kind, label, location, predicate);
    positions.continueAt(id, tails);
    for (const tail of tails) appendEdge(tail, id, location, pendingArrow);
    tails = terminal ? [] : [{ id }];
    pendingArrow = undefined;
    return id;
  };

  const warnArrow = (message: string, location: SourceLocation) => diagnostics.push(withSourceContext({
    severity: 'warning', code: 'text-arrow-noop', path: '$', message, location,
    hint: 'Put the annotation before a following continuing action to display its caption and paint.',
  }, lines));

  const controlFrame = () => frames.slice().reverse().find(candidate => candidate.kind !== 'scope');

  const finishTerminal = (keepForCondition = false) => {
    if (!terminal) return;
    if (keepForCondition && terminal.condition) terminal.condition.terminations.push(terminal);
    else if (terminal.arrow) warnArrow('Arrow annotation has no continuing edge and is omitted.', terminal.arrow.location);
    terminal = undefined;
  };

  const applyTerminalPaint = (frame: Conditional, continuing: boolean) => {
    // PlantUML “Conditional with stop on an action” and “Arrows”
    // provide the source forms. A simple arm can finish its existing
    // entry stroke with late paint. The branch guard and caption are
    // still authored at entry and its termination has no outgoing flow.
    // https://plantuml.com/activity-diagram-beta#d7b1027a512b4d7b
    // https://plantuml.com/activity-diagram-beta#4e05974b02cc4aa9
    const predicate = frame.predicates[0]!.id;
    const owner = nodes.find(node => node.id === predicate)?.parent;
    for (const { target, detached, arrow, paintLocation } of frame.terminations) {
      const index = edges.findIndex(edge => edge.from === predicate && edge.to === target);
      const wrapped = nodes.find(node => node.id === target)?.parent !== owner || nodes.some(node =>
        node.attachment && 'of' in node.attachment && node.attachment.of === target);
      if (!continuing || frame.predicates.length !== 1 || index < 0 || wrapped) {
        if (arrow) warnArrow('Arrow annotation has no continuing edge and is omitted.', arrow.location);
        continue;
      }
      if (arrow?.paint || detached) {
        const edge = edges[index]!;
        const path = `edges.${index}.style`;
        for (const key of Object.keys(sourceMap)) if (key === path || key.startsWith(path + '.')) delete sourceMap[key];
        if (arrow?.paint) {
          edge.style = arrow.paint.style;
          sourceMap[path] = paintLocation ?? arrow.location;
          for (const [field, origin] of Object.entries(arrow.paint.origins)) sourceMap[path + '.' + field] = origin;
        } else delete edge.style;
      }
      if (arrow?.label) warnArrow('The terminated branch caption has no outgoing edge and is omitted.', arrow.location);
    }
  };

  const parkWorkflowArm = (frame: { branches: WorkflowTail[] }) => {
    finishTerminal(true);
    frame.branches.push(...tails.map(tail => pendingArrow ? { ...tail, arrow: pendingArrow } : tail));
    pendingArrow = undefined;
    positions.nextBranch();
  };

  const closeConditional = (frame: Conditional, location: SourceLocation) => {
    finishTerminal(true);
    // One conditional owns all of its continuing branch ends. A
    // terminated branch contributes none; an omitted else contributes
    // the most recent predicate's false path. UML 2.5.1 §§15.3.3.5–6.
    // https://www.omg.org/spec/UML/2.5.1/PDF
    const last = frame.predicates.at(-1)!;
    if (frame.predicates.length > 1) {
      const path = `conditionalChains.${conditionalChains.length}`;
      conditionalChains.push({ decisions: frame.predicates.map(predicate => predicate.id) });
      sourceMap[path] = frame.location;
      frame.predicates.forEach((predicate, index) => { sourceMap[`${path}.decisions.${index}`] = predicate.location; });
    }
    const finishing = tails.map(tail => pendingArrow ? { ...tail, arrow: pendingArrow } : tail);
    pendingArrow = undefined;
    tails = [...frame.branches, ...finishing, ...(!frame.hasElse ? [branchTail(last.id, 'false', last.location)] : [])];
    applyTerminalPaint(frame, tails.length > 0);
    if (tails.length) {
      const id = append(type === 'activity' ? 'merge' : 'decision', '', location);
      conditionalMerges.set(id, { chain: frame.predicates.length > 1, location });
    }
  };

  const closeScope = (frame: WorkflowScope) => {
    const slices = frame.slices.size ? frame.slices.values() : [{ id: frame.owner, index: frame.index }];
    for (const slice of slices) if (!populated.has(slice.id)) {
      nodes[slice.index]!.container = true;
      sourceMap[`nodes.${slice.index}.container`] = frame.location;
    }
    owner = frame.enclosing;
  };

  const mergeKind = type === 'activity' ? 'merge' : 'decision';

  const finishParallel = (frame: WorkflowParallel, closeAsMerge: boolean, location: SourceLocation, specification?: InlineDisplay) => {
    // UML 2.5.1 §§15.3.3.3–15.3.3.5 distinguish the Fork, Join and
    // Merge. PlantUML “Parallel processing” chooses the closing kind.
    // PlantUML “Split processing” has its own paired thin junctions.
    // Carry only live tails into either construct’s closing node.
    // https://www.omg.org/spec/UML/2.5.1/PDF
    // https://plantuml.com/activity-diagram-beta#7452578bfebedd2d
    // https://plantuml.com/activity-diagram-beta#39d488a91ed5c8d2
    parkWorkflowArm(frame);
    tails = frame.branches;
    if (tails.length) {
      append(frame.mode === 'split' ? 'split-merge' : closeAsMerge ? mergeKind : 'join', '', location);
      if (specification) {
        nodes[nodes.length - 1]!.constraints = [specification.text];
        mapInlineDisplayOrigins(sourceMap, `nodes.${nodes.length - 1}.constraints.0`, specification);
      }
    }
  };


  const finishSwitch = (frame: WorkflowSwitch, location: SourceLocation): Diagnostic | undefined => {
    if (!frame.cases.size) return withSourceContext({
      severity: 'error', code: 'text-unsupported', path: '$', location: frame.location,
      message: 'A switch without cases cannot render in the native dialect.',
      hint: 'Add a case (value) and close the switch with endswitch.',
    }, lines);
    // PlantUML Activity, “Switch and case”. Both a case containing
    // actions and a case containing only its guard can reach the merge.
    // A final node empties that branch's continuing frontier.
    // https://plantuml.com/activity-diagram-beta#537b5a761669087b
    parkWorkflowArm(frame);
    tails = frame.branches;
    if (tails.length) fixedConditionViews.add(append(mergeKind, '', location, false, true));
  };

  const leaveLoop = (loop: WorkflowLoop, decision: string, location: SourceLocation, label?: string, labelLocation = location) => {
    // UML 2.5.1 §§15.3.3.5–15.3.3.6 distinguish merge and decision.
    // A break contributes an exit branch. It does not share the loop's
    // body return or implicitly synchronize multiple incoming paths.
    // https://www.omg.org/spec/UML/2.5.1/PDF
    const caption = label ? readInlineDisplay(label, labelLocation) : undefined;
    if (caption?.text.trim()) exitCaptions.set(decision, caption);
    tails = [branchTail(decision, 'false', labelLocation, caption?.text), ...loop.breaks];
    if (tails.length > 1) append(mergeKind, '', location);
  };

  const closeWhile = (loop: WorkflowLoop, location: SourceLocation, label?: string, labelLocation = location) => {
    const target = loop.returnAction ?? loop.entry;
    positions.bindTails(target, tails);
    for (const tail of tails) appendEdge(tail, target, location, pendingArrow ?? tail.arrow);
    if (loop.returnAction) appendEdge({ id: loop.returnAction }, loop.entry, location);
    pendingArrow = undefined;
    leaveLoop(loop, loop.entry, location, label, labelLocation);
  };

  const closeRepeat = (loop: WorkflowLoop, location: SourceLocation, data?: RepeatClosure, paint?: ActivityArrowPaint) => {
    const at = (offset: number) => ({ ...location, column: location.column + offset });
    const condition = data ? readInlineDisplay(data.condition.value, at(data.condition.offset)) : undefined;
    const decision = append('decision', condition?.text ?? '', location, false, true);
    if (condition) mapInlineDisplayOrigins(sourceMap, `nodes.${nodes.length - 1}.label`, condition);
    const passing = data?.passing ? readInlineDisplay(data.passing.value, at(data.passing.offset)) : undefined;
    const caption = data?.caption ? readInlineDisplay(data.caption.value, at(data.caption.offset)) : undefined;
    const returning = branchTail(decision, 'true', passing?.location ?? location, passing?.text);
    const edgeIndex = edges.length;
    const arrow = caption || paint ? { label: caption?.text, paint, location: caption?.location ?? location } : undefined;
    appendEdge(returning, loop.returnAction ?? loop.entry, location, arrow);
    if (data?.paint) sourceMap[`edges.${edgeIndex}.style`] = at(data.paint.offset);
    if (caption) mapInlineDisplayOrigins(sourceMap, `edges.${edgeIndex}.label`, caption);
    if (passing) mapInlineDisplayOrigins(sourceMap, `edges.${edgeIndex}.guard`, passing);
    if (loop.returnAction) appendEdge({ id: loop.returnAction }, loop.entry, location);
    leaveLoop(loop, decision, location, data?.exit?.value, data?.exit ? at(data.exit.offset) : location);
  };

  const setAction = (index: number, action: WorkflowActionSource, location: SourceLocation) => {
    const node = nodes[index]!;
    const path = `nodes.${index}`;
    node.kind = workflowActionKind(type, action);
    node.label = action.text;
    if (action.display) mapInlineDisplayOrigins(sourceMap, path + '.label', action.display);
    delete node.activityShape;
    delete node.actionType;
    delete node.objectNodeNotation;
    delete node.stereotype;
    delete node.style;
    sourceMap[path + '.kind'] = action.shape?.location ?? location;
    if (action.stereotype) {
      node.stereotype = action.stereotype.value;
      sourceMap[path + '.stereotype'] = action.stereotype.location;
      stereotypeViews.set(node.id, { action: 'hide', area: 'stereotype', selector: { kind: 'id', value: node.id } });
    }
    for (const color of action.colors ?? []) {
      try {
        const background = parseBackgroundPaint(color.value);
        if (!background) throw new PaintError(`Background color "${color.value.slice(0, 80)}" is not implemented.`, 0, true);
        node.style = { background };
        sourceMap[path + '.style'] = color.location;
      } catch (error) {
        if (!(error instanceof PaintError)) throw error;
        diagnostics.push(withSourceContext({
          severity: 'error', code: error.unsupported ? 'text-unsupported' : 'text-syntax', path: path + '.style',
          message: error.message, location: { ...color.location, column: color.location.column + error.offset },
          hint: 'Use a CSS color name, hex shorthand, or a two-stop gradient such as #red/blue.',
        }, lines));
      }
    }
    const shape = action.shape?.value;
    if (!shape) return;
    const at = action.shape!.location;
    if (node.kind === 'object-node') {
      if (shape === 'object-signal') {
        node.objectNodeNotation = 'signal';
        sourceMap[path + '.objectNodeNotation'] = at;
      }
    } else if (type === 'activity' && (shape === 'send-signal' || shape === 'accept-event' || shape === 'time-event')) {
      node.actionType = shape === 'time-event' ? 'accept-time-event' : shape;
      sourceMap[path + '.actionType'] = at;
    } else {
      node.activityShape = shape;
      sourceMap[path + '.activityShape'] = at;
    }
  };
  const appendAction = (action: WorkflowActionSource, location: SourceLocation) => {
    const id = append(workflowActionKind(type, action), action.text, location);
    setAction(nodes.length - 1, action, location);
    return id;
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
    const uml = readUmlEditionDeclaration(value, location, lines, sourceMap, frames.length !== 0);
    if (uml) {
      if ('diagnostic' in uml) return { ok: false, diagnostics: [uml.diagnostic] };
      umlVersion = uml.edition;
      continue;
    }

    const gap = activityArrowGap.exec(value);
    if (gap) {
      const rawWidth = gap[1] ?? '';
      const width = /^\d+$/.test(rawWidth) ? Number(rawWidth) : 0;
      if (width > 256) return fail('Parallel-arrow separation exceeds 256.', 'Use a gap from 0 through 256.',
        { code: 'text-unsupported' });
      arrowGap = { width, location };
      continue;
    }
    if (frames.length === 0 && sizing.read(value, location)) continue;
    const styleEnd = pageStyles.readBlock(index, location);
    if (styleEnd !== undefined) {
      if (pageStyles.error) return { ok: false, diagnostics: [...pageStyles.diagnostics, pageStyles.error] };
      index = styleEnd;
      continue;
    }
    if (pageStyles.readTheme(value, location) || pageStyles.read(value, location)) {
      if (pageStyles.error) return { ok: false, diagnostics: [pageStyles.error] };
      continue;
    }
    const annotationEnd = annotations.read(index, location);
    if (annotationEnd !== undefined) {
      if (annotations.error) return { ok: false, diagnostics: [annotations.error] };
      index = annotationEnd;
      continue;
    }
    if (mainframe.read(value, location)) {
      if (mainframe.error) return { ok: false, diagnostics: [mainframe.error] };
      continue;
    }
    const header = workflowHeader.exec(value);
    if (header && header[1]?.toLowerCase() === type && !sourceMap.type) {
      sourceMap.type = { ...location, column: location.column + header.indices![1]![0] };
      continue;
    }
    const requested = directions.get(value.toLowerCase());
    if (requested) {
      direction = requested;
      sourceMap.direction = location;
      continue;
    }
    if (value.startsWith('|')) {
      const lane = readWorkflowLane(value);
      if (!lane) return fail('Malformed swimlane declaration.',
        'Write |Lane|, |#blue|alias| Display title, or |#red|blue|alias| for a horizontal gradient.');
      if (!selectedLane && nodes.length) return fail('The first swimlane must be declared before any workflow elements.',
        'Move the first |Lane| declaration before start or the first action.');
      const at = (offset: number) => ({ ...location, column: location.column + offset });
      let record = laneAliases.get(lane.name.text);
      const caption = lane.caption.text ? readInlineDisplay(lane.caption.text, at(lane.caption.offset)) : undefined;
      if (!record) {
        const index = nodes.length;
        const id = createNode('swimlane', caption?.text ?? lane.name.text, location, false, true);
        record = { id, index, location };
        sourceMap[`swimlanes.${laneAliases.size}`] = location;
        laneAliases.set(lane.name.text, record);
        sourceMap[`nodes.${index}.label`] = at(lane.name.offset);
      }
      const node = nodes[record.index]!;
      const path = `nodes.${record.index}`;
      if (caption) {
        node.label = caption.text;
        mapInlineDisplayOrigins(sourceMap, path + '.label', caption);
      }
      if (lane.paint) {
        const { offset, text } = lane.paint;
        if (text === '#') return fail('Swimlane color is empty.', 'Write a CSS color or a two-stop gradient after #.',
          { location: at(offset), expected: ['color'] });
        try {
          const background = parseBackgroundPaint(text);
          if (!background) return fail(`Color ${JSON.stringify(text)} is not implemented.`,
            'Use a CSS color or a two-stop gradient.', { code: 'text-unsupported', location: at(offset) });
          node.style = { background, fill: 'solid' };
          sourceMap[path + '.style.background'] = at(offset);
        } catch (error) {
          if (!(error instanceof PaintError)) throw error;
          return fail(error.message, 'Use two color stops with one leading # and no spaces.',
            { ...(error.unsupported && { code: 'text-unsupported' }), location: at(offset + error.offset) });
        }
      }
      if (selectedLane !== record.id) {
        // The scope's first slice supplies its group identity. A nested
        // group records the logical parent separately from its lane-local
        // owner. PlantUML Activity “Grouping or partition” and “Swimlanes”.
        // https://plantuml.com/activity-diagram-beta#772273da3919bcd1
        // https://plantuml.com/activity-diagram-beta#dadd115c61036c7a
        let parent: string | undefined;
        for (const frame of scopeFrames()) {
          if (!frame.group) {
            frame.group = frame.owner;
            sourceMap[`partitionGroups.${partitionGroups.length}`] = frame.location;
            sourceMap[`nodes.${frame.index}.partitionGroup`] = frame.location;
            partitionGroups.push({ id: frame.group, ...(parent && { parent }) });
            nodes[frame.index]!.partitionGroup = frame.group;
          }
          parent = frame.group;
        }
        owner = record.id;
      }
      selectedLane = record.id;
      continue;
    }
    const note = readWorkflowNote(lines, index, value, location);
    if (note) {
      if ('severity' in note) return { ok: false, diagnostics: [...diagnostics, note], sourceMap };
      let target = nodes.find(node => node.id === lastVertex);
      const scope = scopeFrames().at(-1);
      if (!note.side && scope && target) {
        // A side-free note in a newly opened container starts in that
        // container. After closing one, a note follows its last real
        // instruction, including its lane-local partition slice.
        const slices = new Set([scope.owner, ...[...scope.slices.values()].map(slice => slice.id)]);
        let ancestor: typeof target | undefined = target;
        while (ancestor && !slices.has(ancestor.id)) ancestor = nodes.find(node => node.id === ancestor!.parent);
        if (!ancestor) target = undefined;
      }
      createNode('note', note.caption, location, false, false, target && { parent: target.parent });
      const node = nodes.at(-1)!;
      const path = `nodes.${nodes.length - 1}`;
      if (target) {
        node.attachment = { of: target.id, position: note.side ?? 'left', floating: note.floating };
        node.noteShape = note.floating ? 'folded' : 'callout';
        sourceMap[path + '.attachment'] = location;
      }
      const at = (offset: number) => ({ ...location, column: location.column + offset });
      if (note.styleClass) {
        node.styleClasses = [note.styleClass.value];
        sourceMap[path + '.styleClasses.0'] = at(note.styleClass.offset);
      }
      if (note.style) {
        node.style = note.style;
        for (const [field, origin] of Object.entries(note.origins ?? {})) sourceMap[path + '.style.' + field] = origin;
      }
      for (const warning of note.warnings) diagnostics.push(withSourceContext({
        severity: 'warning', code: 'text-note-qualifier-noop', path,
        message: warning.message, hint: warning.hint, location: at(warning.offset),
      }, lines));
      const rows = note.rows.flatMap(display => display.rows);
      const columns = note.rows.flatMap(display => display.columns);
      mapInlineDisplayOrigins(sourceMap, path + '.label', { text: note.caption, location: rows[0] ?? location, rows, columns });
      index = note.end;
      continue;
    }
    const openingParallel = parallelHead.exec(value);
    if (openingParallel) {
      const kind = openingParallel[1]!.toLowerCase() as ParallelKind;
      const entry = append(kind, undefined, location);
      frames.push({ kind: 'parallel', mode: kind, entry, branches: [], location });
      continue;
    }
    const closingParallel = parallelClose.exec(value);
    const followingParallel = parallelAgain.exec(value);
    if (closingParallel || followingParallel) {
      const command = (closingParallel ?? followingParallel)![1]!.toLowerCase();
      const kind = command === 'split' ? 'split' : 'fork';
      const frame = frames.at(-1);
      if (frame?.kind !== 'parallel' || frame.mode !== kind)
        return fail(`Unexpected ${value}; expected an open ${kind} block.`, `Open a ${kind} and place each alternative on its own branch.`);
      if (followingParallel) {
        parkWorkflowArm(frame);
        tails = [{ id: frame.entry }];
      } else {
        const raw = closingParallel![2];
        if (kind === 'split' && raw !== undefined)
          return fail('Split has no UML join specification.',
            'Use end split without a specification or end fork {condition} for synchronization.', { code: 'text-unsupported' });
        frames.pop();
        const offset = closingParallel!.indices![2]?.[0] ?? 0;
        const specification = raw === undefined ? undefined : readInlineDisplay(raw.trim(), {
          ...location, column: location.column + offset + raw.length - raw.trimStart().length,
        });
        finishParallel(frame, command === 'merge', location, specification);
      }
      continue;
    }
    if (parallelCloseHead.test(value)) return fail('This parallel closer is outside the supported compact syntax.',
      'Write end fork, end merge or end split on its own line.', { code: 'text-unsupported' });
    const choice = switchHead.exec(value);
    const arm = switchCase.exec(value);
    const activeSwitch = frames.at(-1);
    if (activeSwitch?.kind === 'switch' && !activeSwitch.cases.size && !arm && !switchCloseHead.test(value))
      return fail('Put a case before the first switch flow node.', 'Write case (value) before the branch body.');
    if (choice || arm) {
      if (arm && activeSwitch?.kind !== 'switch')
        return fail(`Unexpected ${value}; expected an open switch block.`, 'Open a switch before declaring a case.');
      const data = readSwitchCaption(value, (choice ?? arm)![0].length);
      if ('message' in data) return fail(data.message, data.hint, {
        location: { ...location, column: location.column + data.offset }, expected: data.expected,
      });
      const caption = readInlineDisplay(data.value, { ...location, column: location.column + data.offset });
      if (choice) {
        const decision = append('decision', caption.text, location, false, true);
        fixedConditionViews.add(decision);
        mapInlineDisplayOrigins(sourceMap, `nodes.${nodes.length - 1}.label`, caption);
        frames.push({ kind: 'switch', decision, cases: new Set(), branches: [], location });
        tails = [];
      } else if (activeSwitch?.kind === 'switch') {
        if (activeSwitch.cases.has(caption.text)) return fail(`Duplicate switch case "${caption.text}".`,
          'Give each case a distinct written guard.');
        if (activeSwitch.cases.size) parkWorkflowArm(activeSwitch);
        activeSwitch.cases.add(caption.text);
        tails = [{ id: activeSwitch.decision, guard: caption.text, guardDisplay: 'plain',
          location: caption.location, guardSource: caption }];
      }
      continue;
    }
    if (switchCloseHead.test(value)) {
      if (/^end\s+switch/i.test(value))
        return fail('A switch closes with the single word endswitch.', 'Write endswitch without a space or semicolon.');
      if (!/^endswitch$/i.test(value))
        return fail('This activity notation or directive is not implemented.', 'Write endswitch without a semicolon.', { code: 'text-unsupported' });
      if (activeSwitch?.kind !== 'switch')
        return fail('endswitch requires an open switch block.', 'Open a switch before its closer.');
      frames.pop();
      const issue = finishSwitch(activeSwitch, location);
      if (issue) return { ok: false, diagnostics: [...diagnostics, issue], sourceMap };
      continue;
    }
    const scope = readWorkflowContainer(value);
    if (scope) {
      const at = (offset: number) => ({ ...location, column: location.column + offset });
      const title = readInlineDisplay(scope.title.value, at(scope.title.offset));
      if (type === 'activity' && scope.noticeTitle !== undefined) containerNotices.push({
        text: `You should use a bracket ({) when defining your container '${scope.shape}' ${scope.noticeTitle}`,
        at: location,
      });
      // A local boundary only supplies parentage. The same live
      // actions and conditions connect across opening and closing it.
      // UML 2.5.1 §15.6.3.1 describes ActivityPartition membership.
      // https://www.omg.org/spec/UML/2.5.1/PDF
      const id = createNode(scope.shape === 'partition' ? 'swimlane' : 'group', title.text, location);
      const index = nodes.length - 1;
      const path = `nodes.${index}`;
      const node = nodes[index]!;
      if (scope.shape !== 'partition') {
        node.containerShape = scope.shape;
        sourceMap[path + '.containerShape'] = location;
      }
      mapInlineDisplayOrigins(sourceMap, path + '.label', title);
      for (const [position, color] of scope.colors.entries()) {
        const paintAt = at(color.offset);
        try {
          const background = parseBackgroundPaint(color.value, true);
          if (!background) return fail(`Background color ${JSON.stringify(color.value)} is not implemented.`,
            'Use one named, hexadecimal or two-stop gradient color.', { code: 'text-unsupported', location: paintAt });
          if (position === 0) {
            node.style = { background, fill: 'solid' };
            sourceMap[path + '.style.background'] = paintAt;
          } else if (position > 0) diagnostics.push(withSourceContext({
            severity: 'warning', code: 'text-container-color-noop', path: path + '.style.background', location: paintAt,
            message: 'The leading container color takes precedence over the trailing color.',
            hint: 'Use one background color for the boundary.',
          }, lines));
        } catch (error) {
          if (!(error instanceof PaintError)) throw error;
          return fail(error.message, 'Use one named, hexadecimal or two-stop gradient color.', {
            ...(error.unsupported && { code: 'text-unsupported' }), location: at(color.offset + error.offset),
          });
        }
      }
      if (scope.literalQuote !== undefined) diagnostics.push(withSourceContext({
        severity: 'warning', code: 'text-container-caption-literal', path: path + '.label', location: at(scope.literalQuote),
        message: 'This container title uses the native literal-caption fallback; quote characters remain display text.',
        hint: 'Use a complete quoted title with an optional color.',
      }, lines));
      const slices = new Map<string, WorkflowSlice>(selectedLane ? [[selectedLane, { id, index }]] : []);
      frames.push({ kind: 'scope', owner: id, index, enclosing: owner, slices, shape: scope.shape, location });
      owner = id;
      continue;
    }
    if (workflowContainerClose.test(value)) {
      const active = frames.at(-1);
      if (active?.kind !== 'scope') return fail('A container closer needs an open local workflow scope.',
        'Close Activity conditions and loops with their own delimiters before ending the container.');
      frames.pop();
      closeScope(active);
      continue;
    }
    const opening = ifHead.exec(value);
    const nextPredicate = workflowElseIf(value);
    if (opening || nextPredicate) {
      const at = (offset: number) => ({ ...location, column: location.column + offset });
      const command = at(nextPredicate?.start ?? 0);
      const active = frames.at(-1);
      if (nextPredicate && (active?.kind !== 'if' || active.hasElse))
        return fail(active?.kind === 'if' ? 'elseif cannot follow else.' : 'elseif requires an open if block.',
          'Place elseif between if and the final else.', { location: command });
      const data = readWorkflowConditional(value, opening?.[0].length ?? nextPredicate!.end);
      if ('message' in data) return fail(data.message, data.hint, {
        ...(data.code && { code: data.code }), location: at(data.offset), expected: data.expected,
      });
      const displayTail = (id: string, outcome: 'true' | 'false', caption?: { value: string; offset: number }) => {
        const display = caption ? readInlineDisplay(caption.value, at(caption.offset)) : undefined;
        return { ...branchTail(id, outcome, display?.location ?? command, display?.text), ...(display && { guardSource: display }) };
      };
      const frame: Conditional = opening
        ? { kind: 'if', predicates: [], location: command, branches: [], terminations: [], hasElse: false }
        : active as Conditional;
      if (nextPredicate) {
        parkWorkflowArm(frame);
        tails = [displayTail(frame.predicates.at(-1)!.id, 'false', nextPredicate.fallback)];
      } else frames.push(frame);
      const predicate = readInlineDisplay(data.condition.value, at(data.condition.offset));
      const id = append('decision', predicate.text, command, false, true);
      mapInlineDisplayOrigins(sourceMap, `nodes.${nodes.length - 1}.label`, predicate);
      frame.predicates.push({ id, location: command });
      tails = [displayTail(id, 'true', data.branch)];
      continue;
    }
    const otherwise = elseHead.exec(value);
    if (otherwise) {
      const frame = frames.at(-1);
      if (frame?.kind !== 'if' || frame.hasElse) return fail(frame?.kind === 'if' ? 'Duplicate else branch.' : 'else requires an open if block.',
        'Use one final else after the conditional predicates.');
      const data = readWorkflowElse(value, otherwise[0].length);
      if ('message' in data) return fail(data.message, data.hint, {
        ...(data.code && { code: data.code }), location: { ...location, column: location.column + data.offset }, expected: data.expected,
      });
      parkWorkflowArm(frame);
      frame.hasElse = true;
      const source = data.branch ? readInlineDisplay(data.branch.value, { ...location, column: location.column + data.branch.offset }) : undefined;
      tails = [{ ...branchTail(frame.predicates.at(-1)!.id, 'false', source?.location ?? location, source?.text),
        ...(source && { guardSource: source }) }];
      continue;
    }
    if (ifCloseHead.test(value)) {
      const frame = frames.at(-1);
      if (!ifCloser.test(value))
        return fail('Malformed conditional closer.', 'Write endif, end if, or append a semicolon directly after if.');
      if (frame?.kind !== 'if') return fail('endif requires an open if block.', 'Open an if block before its closer.');
      frames.pop();
      closeConditional(frame, location);
      continue;
    }
    const loopHead = whileHead.exec(value);
    if (loopHead) {
      const read = readWhileCondition(value, loopHead[0].length);
      if ('message' in read) return fail(read.message, read.hint,
        { expected: read.expected, location: { ...location, column: location.column + read.offset } });
      const decision = append('decision', read.condition.value, location, false, true);
      const captionLocation = { ...location, column: location.column + read.condition.offset };
      sourceMap[`nodes.${nodes.length - 1}.label`] = captionLocation;
      const guardLocation = read.branch ? { ...location, column: location.column + read.branch.offset } : location;
      frames.push({ kind: 'while', entry: decision, location, breaks: [] });
      tails = [branchTail(decision, 'true', guardLocation, read.branch?.value)];
      continue;
    }
    const loopClose = whileClose.exec(value);
    if (loopClose) {
      const frame = frames.at(-1);
      if (frame?.kind !== 'while') return fail(`Unexpected ${value}; expected an open while block.`,
        'Open a while block before its closer.');
      const read = readWhileExit(value, loopClose[0].length);
      if ('message' in read) return fail(read.message, read.hint,
        { expected: read.expected, location: { ...location, column: location.column + read.offset } });
      frames.pop();
      const guardLocation = read.branch ? { ...location, column: location.column + read.branch.offset } : location;
      closeWhile(frame, location, read.branch?.value, guardLocation);
      continue;
    }
    const repeatEnd = repeatClose.exec(value);
    if (repeatEnd) {
      const frame = frames.at(-1);
      if (frame?.kind !== 'repeat') return fail(`Unexpected ${value}; expected an open repeat block.`,
        'Open a repeat block before its condition.');
      const read = readRepeatCondition(value, repeatEnd[0].length);
      if ('message' in read) return fail(read.message, read.hint,
        { expected: read.expected, location: { ...location, column: location.column + read.offset } });
      const paintAt = read.paint && { ...location, column: location.column + read.paint.offset };
      const paint = read.paint && paintAt ? readActivityArrowPaint(read.paint.value, paintAt, true) : undefined;
      if (paint && 'code' in paint)
        return fail(paint.message, paint.hint, { code: paint.code,
          location: { ...paintAt!, column: paintAt!.column + paint.offset } });
      frames.pop();
      closeRepeat(frame, location, read, paint);
      continue;
    }
    const repeatStart = repeatHead.exec(value);
    if (repeatStart) {
      let entry: string;
      if (repeatStart[0].endsWith(':')) {
        const action = readWorkflowAction(value.slice(repeatStart[0].length), index, { ...location, column: location.column + repeatStart[0].length }, lines);
        if (!action) return fail('Unclosed repeat entry action.', 'End the action with a semicolon.', { expected: [';'] });
        index = action.index;
        entry = appendAction(action, location);
      } else entry = append(mergeKind, '', location);
      frames.push({ kind: 'repeat', entry, location, breaks: [] });
      continue;
    }
    const backward = backwardHead.exec(value);
    if (backward) {
      const frame = frames.at(-1);
      if (frame?.kind !== 'while' && frame?.kind !== 'repeat')
        return fail('backward must be directly inside a while or repeat loop.',
          'Put the return action inside its loop, outside a conditional arm.');
      const action = readWorkflowAction(value.slice(backward[0].length), index, { ...location, column: location.column + backward[0].length }, lines);
      if (!action) return fail('Unclosed backward action.', 'End the action with a semicolon.', { expected: [';'] });
      index = action.index;
      // PlantUML Activity “Repeat loop with repeat action and backward
      // action” and “While loop with backward action” place this action
      // on the return. The native renderer replaces repeated declarations
      // in one slot. Keep its identity for earlier label references.
      // https://plantuml.com/activity-diagram-beta#219cebcef334f265
      if (frame.returnAction) {
        const nodeIndex = nodes.findIndex(node => node.id === frame.returnAction);
        const nodePath = `nodes.${nodeIndex}`;
        for (const key of Object.keys(sourceMap)) {
          if (key === nodePath || key.startsWith(nodePath + '.')) delete sourceMap[key];
        }
        sourceMap[nodePath] = location;
        setAction(nodeIndex, action, location);
        diagnostics.push(withSourceContext({
          severity: 'warning', code: 'text-backward-replaced', path: nodePath, location,
          message: 'The later backward declaration replaces the return action and retains its identity.',
          hint: 'Use one backward action per loop and a multiline caption for several steps.',
        }, lines));
      } else {
        frame.returnAction = createNode(workflowActionKind(type, action), action.text, location);
        setAction(nodes.length - 1, action, location);
      }
      tails = positions.bindReturn(frame.returnAction, tails);
      continue;
    }
    if (/^break$/i.test(value)) {
      const loop = frames.slice().reverse().find((frame): frame is WorkflowLoop => frame.kind === 'while' || frame.kind === 'repeat');
      if (!loop) return fail('break requires an enclosing loop.', 'Use break inside a while or repeat loop.');
      loop.breaks.push(...tails.map(tail => ({ ...tail, arrow: pendingArrow ?? tail.arrow })));
      tails = [];
      pendingArrow = undefined;
      positions.nextBranch();
      continue;
    }
    const position = workflowPositionHead(value);
    if (position) {
      if (!position.name) return fail('Expected one unquoted workflow label name.',
        'Use letters, digits, underscores, dots or hyphens; labels are case sensitive.',
        { expected: ['label NAME', 'goto NAME'], location: { ...location, column: location.column + position.length } });
      if (position.command === 'label') tails = positions.label(position.name, tails, lastVertex, location, selectedOwner());
      else {
        positions.jump(position.name, tails, pendingArrow, location, selectedOwner());
        // A transfer consumes the exit cue even when it lands at an
        // empty position. Its own guarded shaft already carries the cue.
        for (const tail of tails) exitCaptions.delete(tail.id);
        tails = [];
        pendingArrow = undefined;
      }
      continue;
    }
    if (terminationWord.test(value)) {
      const last = nodes.find(node => node.id === lastVertex);
      const frame = controlFrame();
      if (!last || ['initial', 'final', 'flow-final', 'terminator'].includes(last.kind) ||
        frame?.kind === 'if' && tails.length === 1 && tails[0]!.id === frame.predicates.at(-1)?.id)
        return fail(`The ${value.toLowerCase()} command needs a preceding activity instruction.`,
          'Use detach or kill after an action or completed control-flow construct.');
      // PlantUML Activity “Detach or kill” ends the current flow in
      // place. Retain its real last vertex and any parked sibling arms.
      // https://plantuml.com/activity-diagram-beta#d02f7ddcfafa91da
      terminal = {
        target: last.id, condition: frame?.kind === 'if' ? frame : undefined, detached: true,
        arrow: pendingArrow, paintLocation: pendingArrow?.paint ? pendingArrow.location : undefined,
      };
      tails = [];
      pendingArrow = undefined;
      continue;
    }
    if (/^(?:detach|kill)(?=[:;\s]|$)/i.test(value))
      return fail('This termination command is outside the supported compact syntax.',
        'Put detach or kill alone on its own line.', { code: 'text-unsupported' });
    const connector = connectorMarker.exec(value);
    if (connector) {
      // PlantUML Activity “Connector (or Circle)” and “Color on
      // connector” put one character in each marker. A Unicode code
      // point can take two UTF-16 units, which source columns still use.
      // Keeping distinct IDs preserves each occurrence and its flows.
      // https://plantuml.com/activity-diagram-beta#f058a88644c5632e
      // https://plantuml.com/activity-diagram-beta#2f8c97b04c4fc1f5
      const [, color, label] = connector;
      const labelLocation = { ...location, column: location.column + connector.indices![2]![0] };
      if ([...label!].length !== 1 || /\s/u.test(label!))
        return fail('A source connector marker requires one non-whitespace Unicode character.',
          'Write (A) or (1). Use JSON or a builder for a longer caption.', { location: labelLocation });
      const background = color && normalizeColor('#' + color);
      if (color && !background) return fail(`Color "#${color}" is not implemented.`,
        'Use a CSS color name or #RGB, #RRGGBB, #RRGGBBAA, or a one-digit gray shorthand.', { code: 'text-unsupported' });
      append('flow-connector', label, location);
      const path = `nodes.${nodes.length - 1}`;
      sourceMap[path + '.label'] = labelLocation;
      if (background) {
        nodes[nodes.length - 1]!.style = { background };
        sourceMap[path + '.style'] = location;
        sourceMap[path + '.style.background'] = location;
      }
      continue;
    }
    if (connectorPaintHead.test(value))
      return fail('This connector color notation is outside the supported compact syntax.',
        'Use a named or hexadecimal color before the one-character marker.', { code: 'text-unsupported' });
    const boundary = boundaryWord.exec(value)?.[1]?.toLowerCase() as keyof typeof activityBoundaries | undefined;
    if (boundary) {
      // In UML 2.5.1 §15.3.4, ActivityFinal stops the Activity and
      // FlowFinal only ends the incoming flow. Flowcharts use terminators.
      const kind = type === 'activity' ? activityBoundaries[boundary] : 'terminator';
      const label = type === 'activity' ? undefined : boundary[0]!.toUpperCase() + boundary.slice(1);
      if (boundary === 'start') {
        // UML 2.5.1 §§15.3.3.1 and 15.3.4.1 place InitialNode at
        // the head of a flow. A new source start discards earlier tails.
        // https://www.omg.org/spec/UML/2.5.1/PDF
        if (pendingArrow) warnArrow('Arrow annotation has no following control-flow edge and is omitted.', pendingArrow.location);
        tails = [];
      }
      append(kind, label, location, boundary !== 'start');
      continue;
    }
    if (value.startsWith(':')) {
      // PlantUML Activity guide, “Simple action”. An action can continue
      // through physical lines until its semicolon. Join the display text
      // and connect it to the most recent live workflow node.
      const action = readWorkflowAction(value.slice(1), index, { ...location, column: location.column + 1 }, lines);
      if (!action) return fail('Unclosed action.', 'End the action with a semicolon.', { expected: [';'] });
      index = action.index;
      appendAction(action, location);
      continue;
    }
    const colored = activityPaintedArrow.exec(value);
    const link = activityLinkPaint.exec(value);
    const arrow = /^->\s*(.*?)\s*;$/.exec(value);
    if (colored || link || arrow) {
      const styleAt = colored && { ...location, column: location.column + colored.indices![1]![0] };
      const painted = colored && styleAt ? readActivityArrowPaint(colored[1]!, styleAt) : undefined;
      if (painted && 'code' in painted)
        return fail(painted.message, painted.hint, { code: painted.code,
          location: { ...styleAt!, column: styleAt!.column + painted.offset } });
      if (colored && !painted) {
        appendAction(readWorkflowListAction(value, index, location)!, location);
        continue;
      }
      let paint = painted;
      if (link) {
        const token = link[1]!;
        const color = colorHex(token);
        if (!color) return fail('Color ' + JSON.stringify(token) + ' is not implemented.',
          'Use a CSS color name or #RGB, #RRGGBB, #RRGGBBAA, or a one-digit gray shorthand.', { code: 'text-unsupported' });
        paint = { style: { color }, origins: { color: { ...location, column: location.column + link.indices![1]![0] } } };
      }
      if (!nodes.length) {
        if (paint) return fail('Arrow annotation has no preceding activity instruction.', 'Put it after an activity instruction.');
        warnArrow('Arrow annotation has no preceding activity instruction and is omitted.', location);
        continue;
      }
      let label = arrow?.[1];
      const caption = colored?.[2];
      if (caption) {
        const rows = [caption];
        while (!rows.at(-1)!.endsWith(';') && index + 1 < lines.length) rows.push(lines[++index]!.trim());
        if (!rows.at(-1)!.endsWith(';')) return fail('Unclosed arrow annotation.', 'End the arrow caption with a semicolon.');
        label = rows.join('\n').slice(0, -1).trim() || undefined;
      }
      if (!tails.length) {
        const frame = controlFrame();
        if (!lastVertex) {
          warnArrow('Arrow annotation has no continuing edge and is omitted.', location);
          continue;
        }
        terminal = {
          target: lastVertex, condition: frame?.kind === 'if' ? frame : undefined, detached: terminal?.detached ?? false,
          arrow: { label, paint: paint ?? terminal?.arrow?.paint, location },
          paintLocation: paint ? location : terminal?.paintLocation,
        };
        continue;
      }
      pendingArrow = { label, paint, location };
      continue;
    }
    const item = readWorkflowListAction(value, index, location);
    if (item) {
      appendAction(item, location);
      continue;
    }
    if (value.startsWith('<<') && value.endsWith('>>'))
      return fail('An activity modifier requires an action on the same line.', 'Put the modifier after the action semicolon.');
    if (/^(?:if|else|endif|repeat|while|fork|split|partition|end\s+partition)\b/i.test(value)) {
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
  while (frames.length) {
    const frame = frames.pop()!;
    if (frame.kind === 'scope') {
      closeScope(frame);
      diagnostics.push(withSourceContext({
        severity: 'warning', code: 'text-implicit-close', path: '$', location: frame.location,
        message: `The ${frame.shape} container closes at the diagram end, matching native source behavior.`,
        hint: 'Add } or end group to make the container boundary explicit.',
      }, lines));
      continue;
    }
    if (frame.kind === 'parallel') {
      finishParallel(frame, false, frame.location);
      diagnostics.push(withSourceContext({
        severity: 'warning', code: 'text-implicit-close', path: '$', location: frame.location,
        message: `The ${frame.mode} construct closes at the diagram end, matching native source behavior.`,
        hint: frame.mode === 'split' ? 'Add end split to close the branches.' : 'Add end fork or end merge to choose the continuation.',
      }, lines));
      continue;
    }
    if (frame.kind === 'switch') {
      const issue = finishSwitch(frame, frame.location);
      if (issue) return { ok: false, diagnostics: [...diagnostics, issue], sourceMap };
      diagnostics.push(withSourceContext({
        severity: 'warning', code: 'text-implicit-close', path: '$', location: frame.location,
        message: 'The switch construct closes at the diagram end, matching native source behavior.',
        hint: 'Add endswitch to make the case boundary explicit.',
      }, lines));
      continue;
    }
    if (frame.kind === 'if') closeConditional(frame, frame.location);
    else if (frame.kind === 'while') closeWhile(frame, frame.location);
    else closeRepeat(frame, frame.location);
    diagnostics.push(withSourceContext({
      severity: 'warning', code: 'text-implicit-close', path: '$', location: frame.location,
      message: frame.kind === 'if' ? 'An unfinished conditional closes at the diagram end, matching native source behavior.'
        : `The ${frame.kind} loop closes at the diagram end, matching native source behavior.`,
      hint: frame.kind === 'if' ? 'Add endif to make the branch boundary explicit.'
        : frame.kind === 'while' ? 'Add endwhile to make the loop boundary explicit.'
        : 'Add repeat while (condition) to make the loop boundary explicit.',
    }, lines));
  }
  finishTerminal(true);
  const flowView = positions.finish((tail, target, location, arrow) => {
    const edge = appendEdge(tail, target, location, arrow);
    sourceMap[`edges.${edges.length - 1}.id`] = location;
    return edge;
  });
  // A source suffix can create an ObjectNode, including in a replaced
  // return slot. Classify incidence after all forward jumps and node
  // identities are resolved. UML 2.5.1 §§15.2.3.3 and 15.4.4.1.
  // https://www.omg.org/spec/UML/2.5.1/PDF
  if (type === 'activity') {
    const objects = new Set(nodes.filter(node => node.kind === 'object-node').map(node => node.id));
    for (const edge of edges) if (edge.kind === 'control-flow' && (objects.has(edge.from) || objects.has(edge.to))) edge.kind = 'object-flow';
  }
  // A loop can end at the document boundary. Keep its explicit cue
  // as view data when no real edge or empty-position transfer consumed it.
  // PlantUML Activity, “While loop”, defines the closer's exit-caption form.
  // https://plantuml.com/activity-diagram-beta#04a96ae1910f3c8a
  if (exitCaptions.size) for (const [index, node] of nodes.entries()) {
    const caption = exitCaptions.get(node.id);
    if (!caption) continue;
    node.outgoingLabel = caption.text;
    mapInlineDisplayOrigins(sourceMap, `nodes.${index}.outgoingLabel`, caption);
  }
  if (pendingArrow) warnArrow('Arrow annotation has no following control-flow edge and is omitted.', pendingArrow.location);
  if (arrowGap) for (const [index, edge] of edges.entries()) {
    if (!edge.style?.parallel) continue;
    edge.style.parallel = { ...edge.style.parallel, gap: arrowGap.width };
    sourceMap['edges.' + index + '.style.parallel.gap'] = arrowGap.location;
  }
  if (laneAliases.size && nodes.every(node => node.kind === 'swimlane' && !node.parent))
    return { ok: false, diagnostics: [withSourceContext({ severity: 'error', code: 'text-syntax', path: '$',
      location: { line: 1, column: 1 }, message: 'Activity source needs an action, control node or declared container.',
      hint: 'Put a workflow instruction inside a declared lane.' }, lines)] };
  const headLimit = pageStyles.finishGraphHeadPaint(type, edges);
  if (headLimit) return { ok: false, diagnostics: [...pageStyles.diagnostics, headLimit] };
  const exportOptions = sizing.finish();
  // PlantUML Activity, “Grouping” and “Partition”. The missing-opening-
  // brace notice is a modern reader effect. Bare partition-only source
  // can still declare a view but has no executable Activity context.
  // Observed in PlantUML MIT 1.2026.8.
  // https://plantuml.com/activity-diagram-beta#772273da3919bcd1
  if (laneAliases.size || flowView.flowAnchors?.length || nodes.some(node => node.kind !== 'swimlane')) {
    for (const { text, at } of containerNotices) pageStyles.recordSourceNotice(text, at);
  }
  const lanes = [...laneAliases.values()];
  const laneIds = lanes.map(lane => lane.id);
  const documentStyle = pageStyles.finish(type, annotations.fields, exportOptions, laneIds, nodes);
  const conditionViews = pageStyles.workflowConditionViews;
  const chained = new Set(conditionalChains.flatMap(chain => chain.decisions));
  for (const [index, node] of nodes.entries()) {
    const path = `nodes.${index}.style`;
    const merge = conditionalMerges.get(node.id);
    // Switches and elseif predicates use fixed condition factories.
    // Only simple if closures consume ConditionEndStyle. A horizontal
    // elseif closes over its measured flow wire.
    // https://plantuml.com/activity-diagram-beta#27fee13230d4c6de
    if (node.style?.conditionStyle && conditionViews.predicate && !fixedConditionViews.has(node.id) && !chained.has(node.id)) {
      node.style = { ...node.style, conditionStyle: conditionViews.predicate.value };
      sourceMap[path + '.conditionStyle'] = conditionViews.predicate.location;
    }
    if (merge?.chain && documentStyle.layoutOptions?.conditionalLayout !== 'vertical') {
      node.style = { ...node.style, mergeStyle: 'wire' };
      sourceMap[path + '.mergeStyle'] = merge.location;
    } else if (merge && !merge.chain && conditionViews.merge) {
      node.style = { ...node.style, mergeStyle: conditionViews.merge.value };
      sourceMap[path + '.mergeStyle'] = conditionViews.merge.location;
    }
  }
  clearInlineGraphArrowGradients(edges, documentStyle.styleRules, sourceMap);
  if (lanes.length === 1) {
    documentStyle.layoutOptions = { ...documentStyle.layoutOptions, swimlaneFrames: 'multiple' };
    sourceMap['layoutOptions.swimlaneFrames'] = lanes[0]!.location;
  }
  diagnostics.push(...sizing.diagnostics, ...pageStyles.diagnostics);
  if (diagnostics.some(row => row.severity === 'error')) return { ok: false, diagnostics };
  if (pageStyles.error) return { ok: false, diagnostics: [...diagnostics, pageStyles.error] };
  return {
    ok: true, input: { version: 1, type, nodes, edges, ...(lanes.length && { swimlanes: laneIds }),
      ...(partitionGroups.length && { partitionGroups }), ...flowView, ...(conditionalChains.length && { conditionalChains }), ...(stereotypeViews.size && { viewRules: [...stereotypeViews.values()] }), ...annotations.fields, ...mainframe.fields, ...documentStyle, ...(umlVersion !== undefined && { umlVersion }), ...(direction && { direction }) },
    diagnostics, sourceMap, sourceStyleFamily: type, sourceActivityDialect: 'modern',
  };
}
