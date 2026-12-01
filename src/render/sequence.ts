import { boxInsets, orderedDiagramRules, resolvePageStyle } from './page-style.js';
import type { Diagnostic } from '../diagnostics.js';
import { scopeParallelPlacements, type MessageBandMetrics, type NoteBandMetrics } from './sequence-message-bands.js';
import type { ExternalMessageEndpoint, Message, MessageEndpoint, Participant, SequenceDiagram, SequenceEvent, SequenceNote, Style, TextAlignment, TextStyle } from '../model.js';
import { fragmentLifetimeMode, lifetime, resolveSequenceLifetimes } from '../sequence-lifetimes.js';
import { sequencePageBreaks } from '../sequence-pages.js';
import { messageLifecycle } from '../sequence-messages.js';
import { resolveSequenceNumbering } from '../sequence-numbering.js';
import { resolveSequenceAnchors } from '../sequence-controls.js';
import { visibleSequenceParticipants } from '../sequence-participants.js';
import { getDiagramRenderingBackend, type RendererName, type RenderOptions } from './backend.js';
import type { DrawingSurface, Point } from './canvas.js';
import { diagramDrawingSurface } from './drawing-surface.js';
import { documentLayout, paintDocument, type DocumentLayout } from './document.js';
import { documentPaletteStroke } from './document-frame.js';
import { drawSpot, measureSpot, type SpotMetrics } from './spot.js';
import { hasDocumentAnnotations } from '../document-annotations.js';
import { escapeXml, captionRowsHeight, FONT_SIZE, LINE_HEIGHT, measureCaptionRows, type CaptionRow, type TextMetrics } from './text.js';
import { drawSequenceParticipantHead, sequenceHeadGeometry, type SequenceHeadPalette } from './sequence-participant-head.js';
import { sequenceParticipantColor } from './sequence-participant-symbol.js';
import { drawSequenceFrame, drawSequenceFrameFills, drawSequenceReference, frameCaptionBoxes, measureSequenceBlockFrame, measureSequenceGuard, measureSequenceReference, sequenceFramePaintExtent, type SequenceFrame, type SequenceReference } from './sequence-frames.js';
import { drawSequenceNote, measureSequenceNote, sequenceSideNoteWidth, type SequenceNoteRow } from './sequence-notes.js';
import { styleSequenceNote } from '../styles.js';
import { mutedInkFor } from './base-appearance.js';
import { drawSequenceDivider, measureSequenceDivider, sequenceDividerDefaults, styleSequenceDivider, type SequenceDividerRow } from './sequence-divider.js';
import { drawSequenceDelay, measureSequenceDelay, sequenceDelaySegments, sequenceLifelineStroke, type SequenceDelayRow } from './sequence-delay.js';
import { measureSequenceCaption, sequenceMessageCaptionPlacement, sequenceMessageCaptionTop, sequenceSpanningCaptionStart } from './sequence-caption.js';
import { drawSequenceDuration, measureSequenceDurations, placeSequenceDurations, type DurationAnnotation } from './sequence-durations.js';
import { drawSequenceArrow, sequenceArrowEnds } from './sequence-arrows.js';
import { drawMainframe, mainframePaintExtent, measureMainframeHeading, styleMainframe, type MainframeLayout } from './mainframe.js';
import { sequenceBoxDefaults, sequenceDelayCaptionStyle, sequenceDurationDefaults, styleSequenceMessages, styleSequenceParticipant } from './sequence-style-rules.js';
import { drawStyledCaption, type StyledCaptionRow } from './styled-caption.js';
import { styleSequenceFrames } from './sequence-frame-style.js';
import { frameContentBounds, framesWithParallelRows, parallelFrameRuns, siblingFrameTop, type SequenceBlock } from './sequence-frame-bands.js';
import { mergeStyles } from '../style-merge.js';
import { withTextAppearance } from '../text-appearance.js';
import { addSequenceHeaderFollow } from './svg-sequence-follow.js';
import { formatStereotypeLabel } from '../stereotypes.js';
import { drawSequenceBoxes, measureSequenceBoxes, sequenceBoxPaintExtent, sequenceBoxScopes, sizeSequenceBoxes, type SequenceParticipantBox } from './sequence-boxes.js';

type Fragment = Extract<SequenceEvent, { type: 'fragment' }>;
export interface SequencePageBoundary { y: number; title?: string }

interface Destruction {
  participant: string;
  y: number;
  index?: number;
  page?: number;
}

interface Lifeline {
  participant: Participant;
  x: number;
  width: number;
  headerY: number;
  headerHeight: number;
  spotMetrics?: SpotMetrics;
  label: string[];
  captionRows?: StyledCaptionRow[];
  stereotypes?: string[];
  stereotypeRows?: StyledCaptionRow[];
  stereotypePosition?: 'bottom';
  start: number;
  end: number;
  destroyedAt?: number;
  creationPage?: number;
  destroyPage?: number;
  headers?: number[];
  segments?: { start: number; end: number }[];
}

interface MessageRow {
  event: Message;
  y: number;
  receiveY?: number;
  lines: string[];
  captionRows?: StyledCaptionRow[];
  captionTop?: number;
  labelX?: number;
  number?: number | string;
  numberLabel?: string;
  index?: number;
  page?: number;
}
interface PointRow {
  event: Extract<SequenceEvent, { type: 'space' }>;
  y: number;
  lines: [];
  index?: number;
  page?: number;
}
interface ExecutionSpan {
  participant: string;
  execution?: string;
  style?: Style;
  start: number;
  end: number;
  depth: number;
  index?: number;
  startPage?: number;
  endPage?: number;
}

export interface SequencePageWindow {
  number: number;
  count: number;
  from: number;
  to: number;
  title?: string;
}

export interface SequenceLayout {
  width: number;
  height: number;
  diagnostics?: Diagnostic[];
  lifelines: Lifeline[];
  rows: (MessageRow | PointRow | SequenceNoteRow | SequenceDividerRow | SequenceDelayRow)[];
  executions?: ExecutionSpan[];
  durations?: DurationAnnotation[];
  footboxY?: number;
  contentWidth?: number;
  mainframe?: MainframeLayout & { labelLines: string[] };
  frames?: SequenceFrame[];
  boxes?: SequenceParticipantBox[];
  references?: SequenceReference[];
  destructions?: Destruction[];
  pageBreaks?: SequencePageBoundary[];
  interactionTop?: number;
  interactionBottom?: number;
  defaultHeaderY?: number;
  page?: SequencePageWindow;
}

const messageFont = 15;
const firstHeaderY = 32;
const headerInset = (frame?: MainframeLayout) => frame ? frame.headerHeight + 16 : 0;
const margin = 64;
const border = 32;
const externalDistance = (width: number) => Math.max(100, width + 60);

function headerReach(line: Lifeline, fromLeft: boolean): number {
  const { createX } = sequenceHeadGeometry[line.participant.kind];
  // The Boundary stem and circle extend different distances from the axis.
  return (fromLeft ? createX?.left : createX?.right) ?? line.width / 2;
}

function outward(end: ExternalMessageEndpoint, other: Lifeline, labelWidth: number, creates: boolean): number {
  const distance = externalDistance(labelWidth) + (creates ? headerReach(other, end.side === 'left') : 0);
  return other.x + (end.side === 'left' ? -distance : distance);
}

/** A created head inside a PlantUML presentation group needs the
 * same frame depth clearance on both margins.
 * https://plantuml.com/sequence-diagram */
function groupCreationInset(events: readonly SequenceEvent[]): number {
  let deepestFrame = 0;
  let hasGroupedCreation = false;
  const visit = (body: readonly SequenceEvent[], depth: number, grouped: boolean) => {
    deepestFrame = Math.max(deepestFrame, depth);
    for (const event of body) {
      if (event.type === 'group') visit(event.events, depth + 1, true);
      else if (event.type === 'fragment') {
        for (const operand of event.operands) visit(operand.events, depth + 1, grouped);
      } else if (grouped && event.type === 'message' && messageLifecycle(event) === 'create') {
        hasGroupedCreation = true;
      }
    }
  };
  visit(events, 0, false);
  return hasGroupedCreation ? 12 * deepestFrame : 0;
}

function sequenceCaptionFrameDepth(events: readonly SequenceEvent[]): number {
  let depth = 0;
  for (const event of events) {
    if (event.type === 'group') depth = Math.max(depth, 1 + sequenceCaptionFrameDepth(event.events));
    if (event.type === 'fragment') for (const operand of event.operands)
      depth = Math.max(depth, 1 + sequenceCaptionFrameDepth(operand.events));
  }
  return depth;
}

function sequenceBlockInset(width: number, depth: number): number {
  return Math.min(12 * depth, Math.max(0, (width - 210) / 2));
}

export function layoutSequence(diagram: SequenceDiagram, options: RenderOptions = {}): SequenceLayout {
  return placeSequence(diagram, getDiagramRenderingBackend(diagram, options).text);
}

const stereotypeSize = 15;
const spotSize = 24;
const spotCaptionWidth = 30;
const spotCaptionShift = 15;

function* rowsIn(events: readonly SequenceEvent[]): Generator<Message | SequenceNote> {
  for (const event of events) {
    if (event.type === 'message' || event.type === 'note') yield event;
    if (event.type === 'group') yield* rowsIn(event.events);
    else if (event.type === 'fragment')
      for (const operand of event.operands) yield* rowsIn(operand.events);
  }
}

export function placeSequence(source: SequenceDiagram, text: TextMetrics): SequenceLayout {
  const rules = orderedDiagramRules(source);
  const diagram = styleSequenceFrames(styleSequenceMessages(source, rules), rules);
  const mainframe = styleMainframe(diagram.mainframe, rules);
  const visible = visibleSequenceParticipants(diagram);
  if (visible.length === 0) {
    if (mainframe) {
      const heading = measureMainframeHeading(mainframe, 400, text);
      const width = Math.ceil(Math.max(160, heading.tabWidth + 44));
      const height = Math.ceil(heading.headerHeight + 64);
      const frame = { ...heading, x: 16, y: 16, width: width - 32, height: height - 32, labelLines: heading.lines };
      const pageBreaks = sequencePageBreaks(diagram.events).map(event => ({
        y: 0, ...(event.title !== undefined && { title: event.title }),
      }));
      return {
        width, height, lifelines: [], rows: [], mainframe: frame,
        ...(pageBreaks.length && { pageBreaks, interactionTop: 0, interactionBottom: 0 }),
      };
    }
    const textOnly = hasDocumentAnnotations(diagram);
    return { width: textOnly ? 0 : 128, height: textOnly ? 0 : 80, lifelines: [], rows: [] };
  }
  // PlantUML Sequence, “Declaring participant”. Ascending order chooses
  // the visual axes, with zero for omitted ranks and authored order for
  // ties. Every message keeps its authored sender and receiver.
  // https://plantuml.com/sequence-diagram
  const participants = visible.some(participant => participant.order !== undefined)
    ? [...visible].sort((first, second) => (first.order ?? 0) - (second.order ?? 0)) : visible;
  const showStereotypes = diagram.view?.stereotypes !== false;
  const projectStyles = Boolean(diagram.styleRules?.length || diagram.participants.some(participant => participant.executionStyle));
  const spotEnvironment = showStereotypes && rules.some(({ selector }) => selector.target === 'spot') ? diagram : undefined;
  const executionDefaults = new Map<string, Style>();
  const lifelines = participants.map<Lifeline>(authored => {
    const { participant, executionStyle } = projectStyles
      ? styleSequenceParticipant(authored, rules, spotEnvironment) : { participant: authored };
    if (executionStyle) executionDefaults.set(participant.id, executionStyle);
    const spot = showStereotypes && participant.spot;
    const spotMetrics = spot && participant.spotStyle ? measureSpot(spot, participant.spotStyle, text) : undefined;
    // PlantUML Sequence “Stereotypes and Spots”. Reserve the measured
    // spot inside the wrap limit, beside the whole caption. UML 2.5.1
    // §17.3.4.1 keeps the Lifeline's identity independent of its mark.
    // https://plantuml.com/sequence-diagram
    // https://www.omg.org/spec/UML/2.5.1/PDF
    const spotWidth = spotMetrics?.reserve ?? (spot ? spotCaptionWidth : 0);
    const wrapWidth = Math.max(20, 210 - spotWidth);
    // A header is display text. An explicit blank keeps its measured
    // symbol and Lifeline ID without falling back to the ordinary label.
    // PlantUML Sequence “Declaring participant on multiline”.
    // https://plantuml.com/sequence-diagram#declaring-participant-on-multiline
    const blankHeader = participant.header === '';
    const style = participant.style?.text;
    const typography = style && Object.entries(style).some(([key, value]) => key !== 'alignment' && value !== undefined)
      ? style : undefined;
    // Measure and paint with the same face through both headers and
    // footboxes. Alignment alone changes the anchor of the existing rows.
    // CSS Fonts 4 §5, https://www.w3.org/TR/css-fonts-4/#font-matching-algorithm
    const captions = blankHeader ? [] : measureSequenceCaption(
      participant.header ?? participant.label ?? participant.id, wrapWidth, text, FONT_SIZE, typography,
    );
    const label = captions.map(row => row.text);
    // PlantUML Sequence, “Stereotypes and Spots”. A styled stereotype
    // keeps the participant face and can override its size and emphasis.
    // These rows reserve space in both the linked header and footbox.
    // https://plantuml.com/sequence-diagram
    const stereotypeStyle = mergeStyles([
      style && { text: style }, participant.stereotypeTextStyle && { text: participant.stereotypeTextStyle },
    ])?.text;
    const stereotypeTypography = stereotypeStyle && Object.values(stereotypeStyle).some(value => value !== undefined)
      ? { ...stereotypeStyle, italic: stereotypeStyle.italic ?? true } : undefined;
    const stereotypes = showStereotypes
      ? (participant.stereotypes ?? []).flatMap(value => measureSequenceCaption(
        formatStereotypeLabel(value, diagram.stereotypeDelimiters), wrapWidth, text, stereotypeSize, stereotypeTypography, false,
      ))
      : [];
    // A participant name and its stereotypes share inherited insets.
    // Explicitly different stereotype insets keep their own footprint.
    if (style?.padding !== undefined && JSON.stringify(style.padding) === JSON.stringify(stereotypeStyle?.padding)) {
      const inset = boxInsets(style.padding);
      const rows = diagram.view?.stereotypePosition === 'bottom' ? [...captions, ...stereotypes] : [...stereotypes, ...captions];
      rows.forEach((row, index) => {
        const current = row.captionPadding;
        if (!current || row.height === undefined) return;
        const top = index === 0 ? inset.top : 0;
        const bottom = index === rows.length - 1 ? inset.bottom : 0;
        row.height += (top + bottom) - (current.top + current.bottom);
        row.captionPadding = { ...current, top, bottom };
      });
    }
    const head = sequenceHeadGeometry[participant.kind];
    const padding = 30 + head.widthPadding + spotWidth;
    const boxed = ['participant', 'collections', 'queue'].includes(participant.kind);
    const minimumWidth = blankHeader ? (boxed ? 32 : 64) + head.widthPadding + spotWidth : 130;
    const width = Math.max(minimumWidth, participant.style?.minimumWidth ?? 0, ...captions.map(row => (row.width ?? text.measure(row.text)) + padding),
      ...stereotypes.map(row => (row.width ?? text.measure(row.text, stereotypeSize)) + padding));
    const headerY = firstHeaderY;
    const headerHeight = Math.max(captionRowsHeight(captions) + captionRowsHeight(stereotypes), spotMetrics?.height ?? 0) + head.heightPadding;
    return {
      participant, width, headerY, headerHeight, label, x: 0, start: headerY + headerHeight, end: 0,
      ...(spotMetrics && { spotMetrics }),
      ...(captions.some(row => row.height !== undefined) && { captionRows: captions }),
      ...(stereotypes.length && { stereotypes: stereotypes.map(row => row.text) }),
      ...(stereotypes.some(row => row.height !== undefined) && { stereotypeRows: stereotypes }),
      ...(diagram.view?.stereotypePosition === 'bottom' && { stereotypePosition: 'bottom' }),
    };
  });
  const indices = new Map(lifelines.map(({ participant }, index) => [participant.id, index]));
  const gaps = lifelines.slice(1).map((line, index) => (lifelines[index]!.width + line.width) / 2 + margin);
  const leftLoops = new Map<number, number>();
  const rightLoops = new Map<number, number>();

  const sourceRows = Array.from(rowsIn(diagram.events));
  const { numbers, captions: numberedCaptions, secondaryLabels, guards: numberedGuards } = resolveSequenceNumbering(diagram);
  const dividerDefaults = sequenceDividerDefaults(rules);
  const delayText = sequenceDelayCaptionStyle(rules);
  const anchors = resolveSequenceAnchors(diagram);
  const durationCaptions = measureSequenceDurations(anchors, text, event => numberedCaptions.get(event) ?? event.label, sequenceDurationDefaults(rules));
  const spanning = diagram.messageLabelSpan === 'diagram';
  const captionInset = spanning ? 12 * sequenceCaptionFrameDepth(diagram.events) : 0;
  const measured = sourceRows.filter((event): event is Message => event.type === 'message').map(event => {
    const number = numbers.get(event);
    const caption = numberedCaptions.get(event) ?? event.label;
    const label = number ? number.prefix + caption : caption;
    const { alignment: _alignment, ...typography } = event.style?.text ?? {};
    // Alignment alone uses the same measurements as ordinary lettering.
    // Font selection and wrapping must also drive the space reserved for
    // the MessageEnds and the measured caption at each logical page cut.
    // See CSS Fonts 4 §5 and UML 2.5.1 §§17.4.3–17.4.4.
    // https://www.w3.org/TR/2024/WD-css-fonts-4-20240201/#font-matching-algorithm
    // https://www.omg.org/spec/UML/2.5.1/PDF
    const appearance = Object.keys(typography).length ? event.style?.text : undefined;
    const captions = measureSequenceCaption(label, spanning ? Infinity : 290, text, messageFont, appearance);
    const lines = captions.map(row => row.text);
    const width = Math.max(0, ...captions.map(row => row.width ?? text.measure(row.text, messageFont)));
    const from = typeof event.from === 'string' ? indices.get(event.from) : undefined;
    const to = typeof event.to === 'string' ? indices.get(event.to) : undefined;
    const receiver = to === undefined ? undefined : lifelines[to];
    const reach = receiver && messageLifecycle(event) === 'create'
      ? headerReach(receiver, from !== undefined && to !== undefined && from < to) : 0;
    const reservation = Math.max(width, 40) + 60 + reach;
    if (from !== undefined && from === to) {
      const loops = event.selfLoopSide === 'left' ? leftLoops : rightLoops;
      loops.set(from, Math.max(loops.get(from) ?? 0, spanning ? 80 : reservation));
    } else if (!spanning && from !== undefined && to !== undefined) {
      const left = Math.min(from, to);
      const right = Math.max(from, to);
      const current = gaps.slice(left, right).reduce((sum, gap) => sum + gap, 0);
      const extra = Math.max(0, (reservation - current) / (right - left));
      for (let i = left; i < right; i++) gaps[i] = gaps[i]! + extra;
    }
    return {
      event, lines, labelWidth: width,
      ...(captions.some(row => row.height !== undefined) && { captionRows: captions }),
      ...(number && { number: number.value, numberLabel: number.label }),
    };
  });

  const creationInset = groupCreationInset(diagram.events);
  const boxScopes = sequenceBoxScopes(diagram.boxes, lifelines);
  const boxDepth = Math.max(0, ...boxScopes.map(scope => scope.ancestors.length));
  const edgeMargin = Math.max(margin, 55 + boxDepth * 10);
  let leftNoteMargin = Math.max(creationInset, captionInset);
  let rightSpace = Math.max(creationInset, leftLoops.size ? captionInset : 0);
  const sideNotes = new Map<SequenceNote, { column: number; width: number; side: 'left' | 'right' }>();
  const styledNotes = new Map<SequenceNote, SequenceNote>();
  for (const event of sourceRows) {
    if (event.type !== 'note') continue;
    const note = rules.length ? styleSequenceNote(diagram, event) : event;
    styledNotes.set(event, note);
    if (event.position !== 'left' && event.position !== 'right') continue;
    const side = event.position;
    const columns = event.over.map(id => indices.get(id)!);
    const column = side === 'left' ? Math.min(...columns) : Math.max(...columns);
    const width = sequenceSideNoteWidth(note, numberedCaptions.get(event) ?? event.label, text);
    sideNotes.set(event, { column, width, side });
    // PlantUML Sequence, "Some other notes". Reserve the measured
    // width toward the neighboring lane. On the outer lanes the note
    // uses the margin, with the same inset from the lifeline axis.
    // https://plantuml.com/sequence-diagram
    const neighborColumn = column + (side === 'left' ? -1 : 1);
    const neighbor = lifelines[neighborColumn];
    if (neighbor) {
      const gap = Math.min(column, neighborColumn);
      gaps[gap] = Math.max(gaps[gap]!, width + neighbor.width / 2 + 40);
    } else if (side === 'left') leftNoteMargin = Math.max(leftNoteMargin, width - 24);
    else rightSpace = Math.max(rightSpace, width - 24);
  }

  // PlantUML Sequence, “Changing padding”. BoxPadding adds clearance
  // on both sides of a change in the visible membership, even when
  // several nested boxes end together. https://plantuml.com/sequence-diagram
  const boxPadding = diagram.boxBoundaryPadding;
  if (boxPadding && boxScopes.length) {
    for (const [index, gap] of gaps.entries()) {
      const left = lifelines[index]!.participant.id;
      const right = lifelines[index + 1]!.participant.id;
      if (boxScopes.some(({ participants }) => participants.includes(left) !== participants.includes(right))) {
        gaps[index] = gap + 2 * boxPadding;
      }
    }
  }

  // PlantUML Sequence, “Message to Self”. Reserve the selected neighbor
  // gap or outer margin from the same metrics used to draw the label.
  // https://plantuml.com/sequence-diagram
  for (const [index, line] of lifelines.entries()) {
    const before = lifelines[index - 1];
    if (!before) {
      line.x = Math.max(edgeMargin + line.width / 2 + leftNoteMargin, (leftLoops.get(index) ?? 0) + 50);
      continue;
    }
    const rightReserve = rightLoops.get(index - 1);
    const leftReserve = leftLoops.get(index);
    const gap = Math.max(gaps[index - 1]!,
      rightReserve === undefined ? 0 : rightReserve + line.width / 2 + 30,
      leftReserve === undefined ? 0 : leftReserve + before.width / 2 + 30);
    line.x = before.x + gap;
  }
  const lastIndex = lifelines.length - 1;
  const last = lifelines[lastIndex]!;
  const lastOffset = Math.max(last.width / 2 + edgeMargin + (creationInset ? rightSpace : 0), (rightLoops.get(lastIndex) ?? 0) + 50);
  if (creationInset) rightSpace = 0;
  const previousWidth = last.x + lastOffset;
  let leftSpace = 0;
  // PlantUML Sequence “Incoming and outgoing messages” and “Short
  // arrows” define the two forms of exterior route. Reserve their
  // measured caption at the selected page edge. The route may attach
  // to any displayed Lifeline, including an interior column.
  // https://plantuml.com/sequence-diagram
  for (const { event, labelWidth } of measured) {
    const ends = [event.from, event.to];
    const external = ends.find((end): end is ExternalMessageEndpoint => typeof end !== 'string');
    const known = ends.find((end): end is string => typeof end === 'string');
    if (!external || known === undefined) continue;
    const line = lifelines[indices.get(known)!]!;
    const left = external.side === 'left';
    const reach = messageLifecycle(event) === 'create' ? headerReach(line, left) : 0;
    const clearance = externalDistance(labelWidth) + reach + border + 16;
    if (left) leftSpace = Math.max(leftSpace, clearance - lifelines[0]!.x);
    else rightSpace = Math.max(rightSpace, clearance - lastOffset);
  }
  for (const line of lifelines) line.x += leftSpace;
  let width = previousWidth + leftSpace + rightSpace;
  const spanLeft = (event: Message, labelWidth: number, minimum: number) => {
    const source = typeof event.from === 'string' ? lifelines[indices.get(event.from)!] : undefined;
    const target = typeof event.to === 'string' ? lifelines[indices.get(event.to)!] : undefined;
    const creation = messageLifecycle(event) === 'create';
    const axis = (end: MessageEndpoint, other: Lifeline | undefined) => {
      if (typeof end === 'string') return lifelines[indices.get(end)!]!.x;
      return end.short ? outward(end, other!, labelWidth, creation) : end.side === 'left' ? border : width - border;
    };
    const from = axis(event.from, target);
    const to = axis(event.to, source);
    const opposite = source && source === target ? from + (event.selfLoopSide === 'left' ? -80 : 80)
      : creation && target ? to + (from < to ? -1 : 1) * headerReach(target, from < to) : to;
    return sequenceSpanningCaptionStart(event, from, opposite, labelWidth, diagram.messageLabelAlignment, minimum);
  };
  const labelCenters = new Map<Message, number>();
  if (spanning) {
    const minimum = 36 + captionInset;
    // A caption anchored to the right edge of a left loop must have
    // enough sheet to its left without enlarging the outgoing leg.
    for (const { event, labelWidth } of measured) {
      if (event.selfLoopSide !== 'left' || event.from !== event.to) continue;
      const shift = Math.max(0, minimum - spanLeft(event, labelWidth, -Infinity));
      for (const line of lifelines) line.x += shift;
      width += shift;
    }
    for (const { event, labelWidth } of measured) {
      width = Math.max(width, spanLeft(event, labelWidth, minimum) + labelWidth + 44 + captionInset);
    }
    for (const { event, labelWidth } of measured)
      labelCenters.set(event, spanLeft(event, labelWidth, minimum) + labelWidth / 2);
  }
  width = Math.ceil(width);

  // UML 2.5.1 (formal/17-12-05) §17.2.4.1 puts the Interaction
  // descriptor in the top-left frame tab. PlantUML Mainframe takes the
  // descriptor verbatim. Its outer allowance leaves message axes local.
  // https://www.omg.org/spec/UML/2.5.1/PDF
  // https://plantuml.com/commons
  const outerWidth = width + (diagram.mainframe ? 12 : 0);
  const heading = mainframe && measureMainframeHeading(mainframe, Math.max(40, width - 64), text);
  const frame = heading && { ...heading, x: 16, y: 16, width: outerWidth - 32, height: 0, labelLines: heading.lines };
  const frameInset = headerInset(frame);
  const boxStyle = boxScopes.length ? sequenceBoxDefaults(rules) : undefined;
  const boxes = measureSequenceBoxes(boxScopes, lifelines, firstHeaderY + frameInset - 16, text, boxStyle);
  const headerOffset = frameInset + boxes.clearance;
  for (const line of lifelines) {
    line.headerY += headerOffset;
    line.start += headerOffset;
  }
  const defaultHeaderY = firstHeaderY + headerOffset;
  const maximumHeaderHeight = Math.max(...lifelines.map(line => line.headerHeight));
  const rows: SequenceLayout['rows'] = [];
  const executions: ExecutionSpan[] = [];
  const active = new Map<string, ExecutionSpan[]>();
  const pendingReceives = new Map<string, MessageRow[]>();
  const frames: SequenceFrame[] = [];
  const references: SequenceReference[] = [];
  const destructions: Destruction[] = [];
  const placement = new Map<Fragment, SequenceFrame>();
  const births = new Map<SequenceEvent, number>();
  const deaths = new Map<SequenceEvent, Destruction>();
  const measurements = new Map(measured.map(row => [row.event, row]));
  const placementDiagnostics: Diagnostic[] = [];
  let y = Math.max(defaultHeaderY + maximumHeaderHeight + 70,
    20 + Math.max(0, ...durationCaptions.map(caption => caption.labelHeight / 2)));
  const paged = sequencePageBreaks(diagram.events).length > 0;
  const interactionTop = y, pageBreaks: SequencePageBoundary[] = [];
  let page = 0;
  // PlantUML Sequence, “Lifeline Activation and Destruction”. Before
  // any message or named receiving row, controls use the first measured
  // interaction row after the participant heads.
  // https://plantuml.com/sequence-diagram
  let lastOccurrenceY = interactionTop;
  const closeSpan = (span: ExecutionSpan, at: number) => {
    span.end = Math.max(span.start, at);
    if (paged) span.endPage = page;
  };
  const finishExecutions = (id: string, at: number) => {
    for (const span of active.get(id) ?? []) closeSpan(span, at);
    active.delete(id);
  };
  const destroy = (event: SequenceEvent, receiver: Lifeline, receiveY: number) => {
    receiver.destroyedAt = receiveY;
    if (paged) receiver.destroyPage = page;
    finishExecutions(receiver.participant.id, receiveY);
    const marker = {
      participant: receiver.participant.id, y: receiveY, ...(paged && { page, index: destructions.length }),
    };
    destructions.push(marker);
    deaths.set(event, marker);
  };
  const receive = (row: MessageRow, receiveY: number) => {
    const { event } = row;
    const receiver = typeof event.to === 'string' ? lifelines[indices.get(event.to)!] : undefined;
    if (!receiver) return;
    const lifecycle = messageLifecycle(event);
    if (lifecycle === 'create') {
      const head = sequenceHeadGeometry[receiver.participant.kind];
      const center = head.createY ?? receiver.headerHeight / 2 + (head.createBias ?? 0);
      receiver.headerY = receiveY - center;
      if (paged) receiver.creationPage = page;
      receiver.start = receiver.headerY + receiver.headerHeight;
      births.set(event, receiver.headerY);
      y = Math.max(y, receiver.start + 36);
    }
    if (lifecycle === 'destroy') destroy(event, receiver, receiveY);
  };
  const captionPlacement = (alignment: TextAlignment | undefined, captions: readonly CaptionRow[]) => alignment && {
    alignment, captionWidth: Math.max(0, ...captions.map(row => row.width ?? text.measure(row.text, messageFont))),
  };
  const notes = new Map<SequenceNote, { row: SequenceNoteRow; anchorX: number }>();
  const prepareNote = (event: SequenceNote) => {
    const existing = notes.get(event);
    if (existing) return existing;
    const across = event.position === 'across';
    const covered = across ? lifelines : event.over.map(id => lifelines[indices.get(id)!]!);
    const side = sideNotes.get(event);
    const axis = side ? lifelines[side.column]!.x : 0;
    const left = side ? axis + (side.side === 'left' ? -20 - side.width : 20)
      : Math.min(...covered.map(line => line.x - line.width / 2));
    // Reuse the measured side width. Subtracting translated
    // coordinates can round a snug caption below its wrap threshold.
    const width = side?.width ?? Math.max(...covered.map(line => line.x + line.width / 2)) - left;
    // The across row spans the measured axes. Its reported coverage
    // follows the visible authored roster before visual order is applied.
    const styled = styledNotes.get(event)!;
    const viewEvent = across ? { ...styled, over: visible.map(participant => participant.id) } : styled;
    const row = measureSequenceNote(viewEvent, left, width, 0, text, numberedCaptions.get(event));
    const result = { row, anchorX: side ? axis : left + width / 2 };
    notes.set(event, result);
    return result;
  };
  const measureBandItem = (event: Message | SequenceNote): MessageBandMetrics | NoteBandMetrics => {
    if (event.type === 'note') {
      const { row, anchorX } = prepareNote(event);
      return { note: event, left: row.bounds.x, right: row.bounds.x + row.bounds.width, height: row.bounds.height, anchorX };
    }
    const row = measurements.get(event)!;
    const source = typeof event.from === 'string' ? lifelines[indices.get(event.from)!] : undefined;
    const target = typeof event.to === 'string' ? lifelines[indices.get(event.to)!] : undefined;
    const self = source !== undefined && source === target;
    const creates = messageLifecycle(event) === 'create';
    const axis = (end: MessageEndpoint, other: Lifeline | undefined) => typeof end === 'string'
      ? lifelines[indices.get(end)!]!.x : end.short ? outward(end, other!, row.labelWidth, creates)
        : end.side === 'left' ? border : width - border;
    const from = axis(event.from, target);
    const to = axis(event.to, source);
    const arrival = self ? 28 : event.receiveAt ? 0 : event.slant ?? 0;
    const loopX = from + (event.selfLoopSide === 'left' ? -1 : 1) * (spanning ? 80 : Math.max(80, row.labelWidth + 35));
    const endX = creates && target ? to + (from < to ? -headerReach(target, true) : headerReach(target, false)) : to;
    const other = self ? loopX : endX;
    const start = labelCenters.has(event) ? labelCenters.get(event)! - row.labelWidth / 2
      : sequenceSpanningCaptionStart(event, from, other, row.labelWidth, diagram.messageLabelAlignment ?? 'center', 0);
    const shaft = event.style?.hidden ? [] : self
      ? [{ x: from, y: 0 }, { x: loopX, y: 0 }, { x: loopX, y: arrival }, { x: to, y: arrival }]
      : event.receiveAt ? [] : [{ x: from, y: 0 }, { x: endX, y: arrival }];
    const topClearance = creates && target
      ? sequenceHeadGeometry[target.participant.kind].createY ?? target.headerHeight / 2 + (sequenceHeadGeometry[target.participant.kind].createBias ?? 0)
      : 0;
    const created = creates && target ? { left: to - target.width / 2, right: to + target.width / 2,
      top: arrival - topClearance, bottom: arrival - topClearance + target.headerHeight } : undefined;
    return { message: event, shaft, left: start - 8, right: start + row.labelWidth + 8, topClearance, arrival, created,
      captionHeight: row.captionRows ? captionRowsHeight(row.captionRows) : row.lines.length * LINE_HEIGHT };
  };
  const place = (events: readonly SequenceEvent[], depth: number, owner?: SequenceFrame, path = 'events', enclosing?: SequenceFrame) => {
    const frameRuns = parallelFrameRuns(events);
    const frameFollowers = framesWithParallelRows(events);
    let anchor: { kind: 'message' | 'note' | 'frame' | 'reference' | 'divider' | 'delay'; baseline: number; top: number; frame?: SequenceFrame } | undefined;
    const frameCaptionInset = 8;
    const bandFloor = depth === 0 ? defaultHeaderY + maximumHeaderHeight + 20 : y - LINE_HEIGHT;
    const measuredRuns = new Map<SequenceBlock[], { top: number; frames: SequenceFrame[] }>();
    const beginFrame = (event: SequenceBlock, partition: boolean, eventPath: string) => {
      const run = frameRuns.get(event);
      const shared = event.parallel && anchor?.kind !== 'frame' ? anchor : undefined;
      const constrained = Boolean(run || enclosing || shared || frameFollowers.has(event));
      const fallbackX = partition ? (frame ? 28 : 16) : 35 + sequenceBlockInset(width, depth);
      const fallbackWidth = (partition ? outerWidth : width) - 2 * fallbackX;
      let x = fallbackX, span = fallbackWidth;
      if (!partition && constrained) {
        const min = enclosing ? enclosing.x + 10 : fallbackX;
        const max = enclosing ? enclosing.x + enclosing.width - 10 : fallbackX + fallbackWidth;
        const area = frameContentBounds(event, item => {
          if (item.type === 'note') {
            const { bounds } = prepareNote(item).row;
            return { left: bounds.x, right: bounds.x + bounds.width };
          }
          const ids = item.type === 'message' ? [item.from, item.to] : item.type === 'reference' ? item.over : [item.participant];
          const leftEdges: number[] = [], rightEdges: number[] = [];
          for (const id of ids) {
            if (typeof id !== 'string') {
              const outside = id.side === 'left' ? border : width - border;
              leftEdges.push(outside - 16);
              rightEdges.push(outside + 16);
              continue;
            }
            const line = lifelines[indices.get(id)!];
            if (!line) continue;
            leftEdges.push(line.x - line.width / 2 - 12);
            rightEdges.push(line.x + line.width / 2 + 12);
          }
          if (item.type === 'message' && item.from === item.to) {
            const metric = measureBandItem(item) as MessageBandMetrics;
            leftEdges.push(...metric.shaft.map(point => point.x - 16));
            rightEdges.push(...metric.shaft.map(point => point.x + 16));
          }
          return leftEdges.length ? { left: Math.min(...leftEdges), right: Math.max(...rightEdges) } : undefined;
        });
        const room = Math.max(1, max - min);
        span = Math.min(room, Math.max(146, area ? area.right - area.left : 0));
        const center = area ? (area.left + area.right) / 2 : (min + max) / 2;
        x = Math.max(min, Math.min(max - span, center - span / 2));
      }
      const previous = y;
      let scope = run && measuredRuns.get(run);
      if (run && !scope) {
        scope = { top: y, frames: [] };
        measuredRuns.set(run, scope);
      }
      if (scope) {
        y = siblingFrameTop(scope.top, { x, width: span, style: event.style }, scope.frames);
        if (y > scope.top) placementDiagnostics.push({
          severity: 'warning', code: 'sequence-parallel-frame-overlap', path: eventPath + '.parallel',
          message: 'Intersecting parallel frame spans use separate vertical bands to keep their contents readable.',
          hint: 'Disjoint participant spans may align. The frame contents and event order retain their authored ownership.',
        });
      }
      return {
        x, span, constrained,
        align: (block: SequenceFrame) => {
          if (!shared || scope?.frames.length) return;
          y = Math.max(bandFloor, shared.baseline - (block.headerHeight - frameCaptionInset));
          block.y = y;
          if (scope) scope.top = y;
        },
        finish: (block: SequenceFrame) => {
          scope?.frames.push(block);
          // The tab's row remains the frame anchor after its child
          // events run. The chronological cursor still clears the body.
          anchor = { kind: 'frame', baseline: block.y + block.headerHeight - frameCaptionInset, top: block.y, frame: block };
          y = Math.max(previous, y);
        },
      };
    };
    const parallel = scopeParallelPlacements(events, measureBandItem, LINE_HEIGHT, index => {
      placementDiagnostics.push({ severity: 'warning', code: 'sequence-parallel-shaft-overlap', path: path + '.' + index + '.parallel',
        message: 'Intersecting parallel message shafts use separate measured bands to keep each message visible.',
        hint: 'Disjoint shafts retain alignment. The event order and sender and receiver stay in their authored scope.' });
    });
    const bands = new Map<{ above: number; below: number }, number>();
    const baseline = (band: { above: number; below: number }, shared?: number) => {
      const send = bands.get(band) ?? shared ?? y + band.above;
      bands.set(band, send);
      return send;
    };
    for (const [eventIndex, event] of events.entries()) {
      const eventPath = path + '.' + eventIndex;
      switch (event.type) {
        case 'message': {
          const { labelWidth: _labelWidth, ...content } = measurements.get(event)!;
          const labelX = labelCenters.get(event);
          const self = typeof event.from === 'string' && event.from === event.to;
          const captionHeight = content.captionRows ? captionRowsHeight(content.captionRows) : content.lines.length * LINE_HEIGHT;
          const below = event.labelPosition === 'below';
          const candidate = parallel.get(event);
          const preference = candidate?.kind === 'message' ? candidate : undefined;
          const cross = event.parallel && anchor && !['message', 'note'].includes(anchor.kind) ? anchor : undefined;
          const send = preference ? baseline(preference.band, cross?.baseline)
            : cross?.baseline ?? (below ? y : y + Math.max(0, captionHeight - LINE_HEIGHT));
          const captionTop = cross?.kind === 'reference' && !below
            ? Math.min(send - captionHeight - 5, cross.top - captionHeight - 8)
            : preference ? send + preference.captionOffset : undefined;
          const placed: MessageRow = {
            ...content, y: send, ...(captionTop !== undefined && { captionTop }),
            ...(labelX !== undefined && { labelX }),
            ...(paged && { page, index: rows.length }),
          };
          const receiveY = placed.y + (self ? 28 : event.slant ?? 0);
          lastOccurrenceY = event.receiveAt ? placed.y : receiveY;
          y = preference ? Math.max(y, send + preference.band.below)
            : cross ? Math.max(y, lastOccurrenceY + 72) : lastOccurrenceY + 72;
          if (below && !preference) {
            const captionTop = sequenceMessageCaptionTop(placed.y, captionHeight, 'below', receiveY);
            // A tall caption extends the next row's available space.
            // The send and receive positions still own lifecycle changes.
            y = Math.max(y, captionTop + captionHeight + LINE_HEIGHT + 12);
          }
          if (event.receiveAt) {
            const pending = pendingReceives.get(event.receiveAt) ?? [];
            pending.push(placed);
            pendingReceives.set(event.receiveAt, pending);
          } else {
            if (!self && event.slant) placed.receiveY = receiveY;
            receive(placed, receiveY);
          }
          rows.push(placed);
          anchor = { kind: 'message', baseline: send, top: captionTop ?? sequenceMessageCaptionTop(send, captionHeight, event.labelPosition, receiveY) };
          break;
        }
        case 'page-break':
          anchor = undefined;
          pageBreaks.push({ y, ...(event.title !== undefined && { title: event.title }) });
          page++;
          break;
        case 'space':
          anchor = undefined;
          y += event.height;
          if (event.point !== undefined) {
            const at = y;
            lastOccurrenceY = at;
            rows.push({ event, y: at, lines: [], ...(paged && { page, index: rows.length }) });
            for (const row of pendingReceives.get(event.point) ?? []) {
              row.receiveY = at;
              receive(row, at);
            }
            pendingReceives.delete(event.point);
            y = Math.max(y, at + LINE_HEIGHT + 16);
          }
          break;
        case 'activate': {
          anchor = undefined;
          const id = event.participant;
          const open = active.get(id) ?? [];
          const occupied = new Set(open.map(span => span.depth));
          let depth = 0;
          while (occupied.has(depth)) depth++;
          // Capture the resolved paint with the opening event so a
          // continued span uses the same properties on every page.
          const style = projectStyles ? mergeStyles([executionDefaults.get(id), event.style]) : event.style;
          const span: ExecutionSpan = {
            participant: id,
            ...(event.execution === undefined ? {} : { execution: event.execution }),
            ...(style && { style }),
            start: Math.max(lastOccurrenceY, lifelines[indices.get(id)!]!.start),
            end: Infinity,
            depth, ...(paged && { startPage: page }),
          };
          open.push(span);
          active.set(id, open);
          executions.push(span);
          break;
        }
        case 'deactivate': {
          anchor = undefined;
          const open = active.get(event.participant) ?? [];
          const index = event.execution === undefined ? open.length - 1 : open.findIndex(span => span.execution === event.execution);
          if (index >= 0) {
            const [span] = open.splice(index, 1);
            closeSpan(span!, lastOccurrenceY);
          }
          break;
        }
        case 'destroy': {
          anchor = undefined;
          const receiver = lifelines[indices.get(event.participant)!]!;
          const at = Math.max(lastOccurrenceY, receiver.start + 6);
          destroy(event, receiver, at);
          y = Math.max(y, at + 36);
          break;
        }
        case 'reference': {
          // UML 2.5.1 §17.7.4. The ref frame spans the represented
          // Lifelines. Their measured header extents set the frame width,
          // and the caption wraps at its drawing font size.
          const covered = event.over.map(id => lifelines[indices.get(id)!]!);
          const left = Math.min(...covered.map(line => line.x - line.width / 2 - 12));
          const right = Math.max(...covered.map(line => line.x + line.width / 2 + 12));
          const reference = measureSequenceReference(numberedCaptions.get(event) ?? event.label, left, y, right - left, text, event);
          references.push({ ...reference, ...(paged && { page, index: references.length }) });
          anchor = { kind: 'reference', baseline: y + LINE_HEIGHT + 5, top: y };
          y += reference.height + 50;
          break;
        }
        case 'divider': {
          const styled = styleSequenceDivider(event, dividerDefaults);
          const divider = measureSequenceDivider(styled, y, width, text, numberedCaptions.get(event));
          rows.push({ ...divider, ...(paged && { page, index: rows.length }) });
          anchor = { kind: 'divider', baseline: y + LINE_HEIGHT + 5, top: y };
          // The separator reserves display space. Execution controls
          // keep the previous interaction occurrence.
          y += Math.max(LINE_HEIGHT, divider.bounds.height) + 40;
          break;
        }
        case 'delay': {
          const styled = delayText ? { ...event, style: mergeStyles([{ text: delayText }, event.style]) } : event;
          const row = measureSequenceDelay(styled, y, width, text, numberedCaptions.get(event));
          rows.push({ ...row, ...(paged && { page, index: rows.length }) });
          anchor = { kind: 'delay', baseline: y + LINE_HEIGHT + 5, top: y };
          y = row.delayEnd;
          break;
        }
        case 'note': {
          // PlantUML Sequence, "Several notes aligned at the same level".
          // Successive aligned notes share one top. The row cursor keeps
          // the largest occupied height within the group.
          // https://plantuml.com/sequence-diagram
          const previous = event.aligned ? rows.at(-1) : undefined;
          const { row, anchorX } = prepareNote(event);
          const position = parallel.get(event);
          const band = position?.kind === 'note' ? position : undefined;
          const cross = event.parallel && anchor && !['message', 'note'].includes(anchor.kind) ? anchor : undefined;
          const shared = band ? baseline(band.band, cross?.baseline) : cross?.baseline;
          let top = shared !== undefined ? shared + (band?.bodyOffset ?? -row.bounds.height / 2)
            : previous?.event.type === 'note' ? previous.y : y;
          const frame = cross?.frame;
          const inFrame = frame && row.bounds.x < frame.x + frame.width && row.bounds.x + row.bounds.width > frame.x
            && top < frame.y + frame.height && top + row.bounds.height > frame.y;
          if (inFrame) top = frame.y + frame.height + 14;
          const leader = shared !== undefined && (band?.anchorX !== undefined || inFrame)
            ? { noteAnchorX: band?.anchorX ?? anchorX, noteAnchorY: shared } : undefined;
          rows.push({ ...row, y: top, ...leader, ...(paged && { page, index: rows.length }) });
          y = Math.max(y, top + row.bounds.height + 50, band && shared !== undefined ? shared + band.band.below : 0);
          anchor = { kind: 'note', baseline: shared ?? top + row.bounds.height / 2, top };
          break;
        }
        case 'group': {
          // PlantUML Sequence, “Partition across the entire width”. The
          // partition uses the outer diagram span at every nesting level.
          // https://plantuml.com/sequence-diagram
          const partition = event.notation === 'partition';
          const placement = beginFrame(event, partition, eventPath);
          const { x, span } = placement;
          const label = numberedCaptions.get(event) ?? event.label;
          let secondary = secondaryLabels.get(event) ?? event.secondaryLabel;
          // PlantUML Sequence, “Secondary group label”. Preserve a link
          // opening inside the brackets as its own Creole token.
          // https://plantuml.com/sequence-diagram
          if (secondary !== undefined && event.secondaryLabelNotation === 'bracketed') {
            const opening = diagram.textFormat === 'creole' && secondary.startsWith('[[') ? '~[' : '[';
            secondary = opening + secondary + ']';
          }
          const group = measureSequenceBlockFrame(partition ? 'partition' : 'group', label, secondary, x, y, span, text, event);
          placement.align(group);
          if (paged) Object.assign(group, { startPage: page, index: frames.length });
          frames.push(group);
          if (event.events.some(member => member.type === 'section')) group.guards.push({
            y: y + group.headerHeight, start: y, end: y, lines: [], divider: false,
            ...(paged && { startPage: page, index: 0 }),
          });
          y += group.headerHeight + LINE_HEIGHT + 16;
          place(event.events, depth + 1, group, eventPath + '.events', placement.constrained ? group : undefined);
          y += 12;
          group.height = y - group.y;
          const finalSection = group.guards.at(-1);
          if (finalSection) {
            finalSection.end = y;
            if (paged) finalSection.endPage = page;
          }
          if (paged) group.endPage = page;
          y += LINE_HEIGHT + 16;
          placement.finish(group);
          break;
        }
        case 'section': {
          anchor = undefined;
          if (!owner) break;
          // PlantUML 1.2026.8 draws an else inside a visual group as a
          // separator. The surrounding event order keeps the activation
          // and numbering cursors continuous across that divider.
          // https://plantuml.com/sequence-diagram
          const typography = event.style?.text ? withTextAppearance<TextStyle>(owner.labelTextStyle, event.style.text) : owner.labelTextStyle;
          const captions = measureSequenceGuard(numberedCaptions.get(event) ?? event.label, width - 118, text, typography);
          const start = y - 6;
          const previous = owner.guards.at(-1)!;
          previous.end = start;
          if (paged) previous.endPage = page;
          owner.guards.push({
            y, start, end: y, lines: captions.map(row => row.text), divider: true,
            ...(event.style && { style: event.style }),
            ...(typography && { captionRows: captions }),
            ...captionPlacement(typography?.alignment, captions),
            ...(paged && { startPage: page, index: owner.guards.length }),
          });
          y += captionRowsHeight(captions) + LINE_HEIGHT + 16;
          break;
        }
        case 'fragment': {
          const geometry = beginFrame(event, false, eventPath);
          const label = numberedCaptions.get(event) ?? event.label;
          const nested = measureSequenceBlockFrame(event.operator, event.notation ?? event.operator, label, geometry.x, y, geometry.span, text, event);
          geometry.align(nested);
          if (paged) Object.assign(nested, { startPage: page, index: frames.length });
          frames.push(nested);
          placement.set(event, nested);
          y += nested.headerHeight;
          const isolate = diagram.executionOrder !== 'display' && fragmentLifetimeMode(event.operator) !== 'ordered';
          const entry = isolate ? new Map(Array.from(active, ([id, spans]) => [id, [...spans]] as const)) : undefined;
          const restore = () => {
            if (!entry) return;
            active.clear();
            for (const [id, spans] of entry) active.set(id, [...spans]);
          };
          for (const [operandIndex, operand] of event.operands.entries()) {
            restore();
            const executionOffset = executions.length;
            const guard = numberedGuards.get(operand) ?? operand.guard;
            const typography = operand.style?.text ? withTextAppearance<TextStyle>(nested.labelTextStyle, operand.style.text) : nested.labelTextStyle;
            const captions = measureSequenceGuard(guard, Math.max(40, nested.width - 48), text, typography);
            const lines = captions.map(row => row.text);
            const start = operandIndex === 0 ? nested.y : y - 6;
            const band: SequenceFrame['guards'][number] = {
              y, lines, start, end: y, divider: operandIndex > 0,
              ...(paged && { startPage: page, index: operandIndex }),
              ...(operand.style && { style: operand.style }),
              ...(typography && { captionRows: captions }),
              ...captionPlacement(typography?.alignment, captions),
            };
            const previousBand = nested.guards.at(-1);
            if (previousBand) previousBand.end = start;
            nested.guards.push(band);
            // UML 2.5.1 §§17.6.3–17.6.4.3 gives each operand its own guard
            // and ordered body. Page clipping and view spans use the same
            // measured band as the drawn frame.
            // https://www.omg.org/spec/UML/2.5.1/PDF
            y += captionRowsHeight(captions) + LINE_HEIGHT + 16;
            lastOccurrenceY = y;
            place(operand.events, depth + 1, undefined, eventPath + '.operands.' + operandIndex + '.events',
              geometry.constrained ? nested : undefined);
            y += 12;
            band.end = y;
            if (paged) band.endPage = page;
            if (isolate) {
              for (const span of executions.slice(executionOffset))
                if (!Number.isFinite(span.end)) closeSpan(span, band.end);
            }
          }
          restore();
          nested.height = y - nested.y;
          if (paged) nested.endPage = page;
          lastOccurrenceY = y;
          y += LINE_HEIGHT + 16;
          geometry.finish(nested);
          break;
        }
      }
    }
  };
  place(diagram.events, 0);
  const annotations = placeSequenceDurations(anchors, durationCaptions, rows, width);
  y = Math.max(y, ...annotations.durations.map(duration => duration.labelY + duration.labelHeight + 12));
  const finalWidth = Math.ceil(annotations.width + (diagram.mainframe ? 12 : 0));
  const bottom = y + 12;
  const showFootbox = diagram.view?.footbox !== false;
  for (const line of lifelines) line.end = line.destroyedAt ?? bottom;
  if (births.size || deaths.size) {
    placeLifetimeBands(diagram, lifelines, placement, births, deaths, defaultHeaderY, bottom);
  }
  let executionIndex = 0;
  const visibleExecutions = executions.flatMap(span => {
    const line = lifelines[indices.get(span.participant)!]!;
    return (line.segments ?? [{ start: line.start, end: line.end }]).flatMap(range => {
      const start = Math.max(span.start, range.start);
      const end = Math.min(span.end, range.end);
      return end < start || (end === start && span.start !== span.end) ? [] : [{ ...span, start, end, ...(paged && { index: executionIndex++ }) }];
    });
  });
  const height = Math.ceil(bottom + (showFootbox ? maximumHeaderHeight : 0) + 42);
  if (frame) {
    frame.width = finalWidth - 32;
    frame.height = height - 32;
  }
  return {
    width: finalWidth, height, lifelines, rows,
    ...(placementDiagnostics.length && { diagnostics: placementDiagnostics }),
    ...(showFootbox && { footboxY: bottom }),
    ...(frame && { mainframe: frame }),
    ...((frame || annotations.durations.length) && { contentWidth: width }),
    ...(annotations.durations.length > 0 && { durations: annotations.durations }),
    ...(frames.length ? { frames } : {}),
    ...(boxes.boxes.length && { boxes: sizeSequenceBoxes(boxes.boxes, lifelines, bottom, showFootbox), defaultHeaderY }),
    ...(visibleExecutions.length ? { executions: visibleExecutions } : {}),
    ...(references.length ? { references } : {}),
    ...(destructions.length ? { destructions } : {}),
    ...(paged && { pageBreaks, interactionTop, interactionBottom: y, defaultHeaderY }),
  };
}

function placeLifetimeBands(
  diagram: SequenceDiagram,
  lifelines: Lifeline[],
  frames: ReadonlyMap<Fragment, SequenceFrame>,
  births: ReadonlyMap<SequenceEvent, number>,
  deaths: ReadonlyMap<SequenceEvent, Destruction>,
  defaultHeaderY: number,
  bottom: number,
): void {
  const analysis = resolveSequenceLifetimes(diagram);
  const selected = new Map(lifelines.filter(line => analysis.branched.has(line.participant.id))
    .map(line => [line.participant.id, line]));
  if (!selected.size) return;
  const open = new Map<string, number>();
  for (const [id, line] of selected) {
    line.segments = [];
    line.headers = [];
    if ((analysis.initial.get(id) ?? 0) & lifetime.live) {
      line.headers.push(defaultHeaderY);
      open.set(id, defaultHeaderY + line.headerHeight);
    }
  }
  const close = (id: string, end: number) => {
    const start = open.get(id);
    if (start !== undefined && end > start) {
      const ranges = selected.get(id)!.segments!;
      const previous = ranges.at(-1);
      if (previous?.end === start) previous.end = end;
      else ranges.push({ start, end });
    }
    open.delete(id);
  };
  const closeAll = (end: number) => {
    for (const id of open.keys()) close(id, end);
  };
  const restore = (state: ReadonlyMap<string, number> | undefined, y: number) => {
    for (const id of selected.keys()) if ((state?.get(id) ?? 0) & lifetime.live) open.set(id, y);
  };
  const drawInDisplayOrder = diagram.lifetimePolicy === 'display';
  const walk = (events: readonly SequenceEvent[]) => {
    for (const event of events) {
      if (event.type === 'group') walk(event.events);
      else if (event.type === 'fragment') {
        const frame = frames.get(event)!;
        if (!drawInDisplayOrder) closeAll(frame.y);
        event.operands.forEach((operand, index) => {
          const band = frame.guards[index]!;
          // Alternative operand bands admit the states at their own entry,
          // while display-order lifetimes follow the written rows.
          if (!drawInDisplayOrder) restore(analysis.before.get(operand), band.start);
          walk(operand.events);
          if (!drawInDisplayOrder) closeAll(band.end);
        });
        if (!drawInDisplayOrder) restore(analysis.after.get(event), frame.y + frame.height);
      } else {
        const birth = births.get(event);
        if (birth !== undefined && event.type === 'message' && typeof event.to === 'string') {
          const line = selected.get(event.to);
          if (line) {
            close(event.to, birth);
            line.headers!.push(birth);
            open.set(event.to, birth + line.headerHeight);
          }
        }
        const death = deaths.get(event);
        if (death && selected.has(death.participant)) close(death.participant, death.y);
      }
    }
  };
  walk(diagram.events);
  closeAll(bottom);
  for (const line of selected.values()) {
    line.headerY = line.headers![0] ?? defaultHeaderY;
    line.start = line.segments![0]?.start ?? line.headerY + line.headerHeight;
    line.end = line.segments!.at(-1)?.end ?? line.start;
  }
}

function captionAnchor(center: number, width: number, alignment: TextAlignment): number {
  if (alignment === 'left') return center - width / 2;
  if (alignment === 'right') return center + width / 2;
  return center;
}

function participantHeader(
  canvas: DrawingSurface, line: Lifeline, y: number, key: string, text: TextMetrics, showStereotypes: boolean,
  palette: SequenceHeadPalette,
): void {
  const kind = line.participant.kind;
  const head = sequenceHeadGeometry[kind];
  const { text: captionStyle, actorStyle, ...paint } = line.participant.style ?? {};
  const area = { x: line.x - line.width / 2, y, width: line.width, height: line.headerHeight, centerX: line.x };
  // UML 2.5.1 §17.3.4.1 keeps message geometry on the lifeline center.
  // The participant's URL follows each painted head or footbox. The
  // intervening lifeline remains independent of its caption and link.
  // https://plantuml.com/link, Links in sequence diagram.
  canvas.link(line.participant.link, () => {
    const surface = drawSequenceParticipantHead(canvas, kind, area, key, palette, paint, actorStyle);
    const rows: StyledCaptionRow[] = line.captionRows ?? line.label.map(text => ({ text }));
    const stereotypes: StyledCaptionRow[] = line.stereotypeRows ?? line.stereotypes?.map(text => ({ text })) ?? [];
    const captionHeight = captionRowsHeight(rows);
    const stereotypeHeight = captionRowsHeight(stereotypes);
    const captionStart = y + head.nameTop;
    let captionTop = captionStart;
    let stereotypeTop = y + head.stereotypeTop;
    if (line.stereotypePosition === 'bottom') stereotypeTop += captionHeight;
    else captionTop += stereotypeHeight;
    const spot = showStereotypes ? line.participant.spot : undefined;
    const center = line.x + head.captionOffsetX + (line.spotMetrics ? line.spotMetrics.reserve / 2 : spot ? spotCaptionShift : 0);
    const alignment = captionStyle?.alignment ?? 'center';
    const halfWidth = alignment === 'center' ? 0 : Math.max(0, ...rows.map(row => row.width ?? text.measure(row.text))) / 2;
    const left = center - halfWidth, right = center + halfWidth;
    const x = alignment === 'left' ? left : alignment === 'right' ? right : center;
    const stereotypeHalfWidth = Math.max(0, ...stereotypes.map(row => row.width ?? text.measure(row.text, stereotypeSize))) / 2;
    canvas.withLinkSurface(surface, () => {
      if (spot && line.spotMetrics) {
        const metrics = line.spotMetrics;
        const marker = { x: area.x + 11 + metrics.width / 2,
          y: captionStart + Math.max(captionHeight + stereotypeHeight, metrics.height) / 2 };
        drawSpot(canvas, spot, { color: palette.stroke,
          ...line.participant.spotStyle }, metrics, marker.x, marker.y, `${key}:spot`);
      } else if (spot) {
        // Center the spot beside the complete caption block so changing
        // stereotype placement leaves it aligned. Keep the Lifeline on x.
        const marker = { x: area.x + 22, y: captionStart + 1 + (captionHeight + stereotypeHeight) / 2 };
        // The spot inherits the participant's outline and owns its fill.
        canvas.ellipse(marker, spotSize, spotSize, `${key}:spot`, false, { fill: spot.color, stroke: palette.stroke });
        canvas.text(spot.label, marker.x, marker.y - 10, 14);
      }
      for (const row of stereotypes) {
        if (row.appearance) drawStyledCaption(canvas, row, center - stereotypeHalfWidth, center + stereotypeHalfWidth,
          stereotypeTop, 'center', surface);
        else canvas.text(row.text, center, stereotypeTop, stereotypeSize);
        stereotypeTop += row.height ?? LINE_HEIGHT;
      }
      const underlined = line.participant.headerUnderline === true;
      const caption = () => {
        for (const row of rows) {
          if (row.appearance) drawStyledCaption(canvas, { ...row, underline: underlined }, left, right, captionTop, alignment, surface);
          else canvas.text(row.text, x, captionTop, undefined, alignment, {
            structured: row.structured, ...(underlined && { underline: true, typography: { underline: true } }),
          });
          captionTop += row.height ?? LINE_HEIGHT;
        }
      };
      // The underline follows the measured label rows. It stays solid
      // and leaves stereotype rows and the Lifeline outline alone.
      // PlantUML Sequence and Skinparam, https://plantuml.com/sequence-diagram
      if (underlined) canvas.group(`data-participant-caption="${escapeXml(line.participant.id)}" data-participant-underline="true"`, caption);
      else caption();
    });
  }, area);
}

function captionCenter(
  from: number, to: number, top: number, bottom: number, width: number, lifelines: readonly Lifeline[],
): number {
  const left = Math.min(from, to);
  const right = Math.max(from, to);
  const middle = (left + right) / 2;
  const axisClearance = width / 2 + 8;
  // Prefer the nearest opening in the caption band where an intervening
  // lifeline would otherwise run through the measured text.
  const axes = lifelines.filter(line => line.x > left && line.x < right && line.start <= bottom && line.end >= top)
    .map(line => line.x);
  if (!axes.some(axis => Math.abs(axis - middle) < axisClearance)) return middle;
  const boundaries = [left, ...axes, right];
  let nearest: number | undefined;
  for (let index = 1; index < boundaries.length; index++) {
    const low = boundaries[index - 1]! + axisClearance;
    const high = boundaries[index]! - axisClearance;
    if (high < low) continue;
    const center = Math.max(low, Math.min(middle, high));
    if (nearest === undefined || Math.abs(center - middle) < Math.abs(nearest - middle)) nearest = center;
  }
  return nearest ?? middle;
}

function isDivider(row: SequenceLayout['rows'][number]): row is SequenceDividerRow {
  return row.event.type === 'divider';
}

function drawRows(canvas: DrawingSurface, layout: SequenceLayout, text: TextMetrics, renderer: RendererName,
  defaultPlacement: SequenceDiagram['messageLabelAlignment'], mutedInk: string): void {
  const byId = new Map(layout.lifelines.map(line => [line.participant.id, line]));
  const spansByParticipant = new Map<string, ExecutionSpan[]>();
  for (const span of layout.executions ?? []) {
    const spans = spansByParticipant.get(span.participant);
    if (spans) spans.push(span);
    else spansByParticipant.set(span.participant, [span]);
  }
  for (const [rowPosition, row] of layout.rows.entries()) {
    const index = row.index ?? rowPosition;
    if (isDivider(row)) {
      drawSequenceDivider(canvas, row, layout.contentWidth ?? layout.width, index, renderer, mutedInk);
      continue;
    }
    if ('delayEnd' in row) {
      drawSequenceDelay(canvas, row, layout.contentWidth ?? layout.width, mutedInk);
      continue;
    }
    if ('bounds' in row) {
      drawSequenceNote(canvas, row, index, renderer);
      continue;
    }
    const { event, y, lines } = row;
    if (event.type !== 'message') continue;
    const source = typeof event.from === 'string' ? byId.get(event.from) : undefined;
    const target = typeof event.to === 'string' ? byId.get(event.to) : undefined;
    const self = source !== undefined && source === target;
    const captions: StyledCaptionRow[] = ('captionRows' in row ? row.captionRows : undefined) ?? lines.map(text => ({ text }));
    const labelWidth = Math.max(0, ...captions.map(caption => caption.width ?? text.measure(caption.text, messageFont)));
    const labelHeight = captionRowsHeight(captions);
    const receiveY = ('receiveY' in row ? row.receiveY : undefined) ?? y + (self ? 28 : 0);
    const labelTop = ('captionTop' in row ? row.captionTop : undefined) ?? sequenceMessageCaptionTop(y, labelHeight, event.labelPosition, receiveY);
    const change = messageLifecycle(event);
    const position = (end: MessageEndpoint, other: Lifeline | undefined) => {
      if (typeof end === 'string') return byId.get(end)!.x;
      if (end.short) return outward(end, other!, labelWidth, change === 'create');
      return end.side === 'left' ? border : (layout.contentWidth ?? layout.width) - border;
    };
    const fromAxis = position(event.from, target);
    const targetAxis = position(event.to, source);
    const rightward = self ? event.selfLoopSide !== 'left' : fromAxis < targetAxis;
    const face = (line: Lifeline, at: number, right: boolean) => {
      const spans = spansByParticipant.get(line.participant.id) ?? [];
      for (let index = spans.length - 1; index >= 0; index--) {
        const span = spans[index]!;
        if (span.start <= at && span.end >= at) return line.x + span.depth * 5 + (right ? 6 : -6);
      }
      return line.x;
    };
    const fromX = source ? face(source, y, rightward) : fromAxis;
    // UML 2.5.1 §17.3.4 places a created instance's head at the receive
    // occurrence. The creation arrow meets its head from its actual sender.
    // The two ends of a self loop meet the same execution face.
    const toX = change === 'create' && target
      ? targetAxis + (rightward ? -1 : 1) * headerReach(target, rightward)
      : target ? face(target, receiveY, self ? rightward : !rightward) : targetAxis;
    const spanningCenter = 'labelX' in row ? row.labelX : undefined;
    const loopWidth = spanningCenter === undefined ? Math.max(80, labelWidth + 35) : 80;
    const loopX = fromX + (rightward ? 1 : -1) * loopWidth;
    const points: Point[] = self
      ? [{ x: fromX, y }, { x: loopX, y }, { x: loopX, y: receiveY }, { x: toX, y: receiveY }]
      : [{ x: fromX, y }, { x: toX, y: receiveY }];
    const ends = sequenceArrowEnds(event);
    const { marker: sourceMarker, half: sourceHalf } = ends.source;
    const { marker, half: targetHalf } = ends.target;
    const sourceMark = sourceMarker !== 'none' ? ` data-source-marker="${sourceMarker}"` : '';
    const wings = (sourceHalf ? ` data-source-half="${sourceHalf}"` : '') + (targetHalf ? ` data-target-half="${targetHalf}"` : '');
    const labelX = self ? (fromX + loopX) / 2
      : captionCenter(fromX, toX, labelTop, labelTop + labelHeight, labelWidth, layout.lifelines);
    // PlantUML “Newline” also aligns individual lines within their block.
    // Explicit row alignment retains its own anchor after the block moves.
    // https://plantuml.com/newline
    const opposite = self ? loopX : toX;
    const placement = event.labelAlignment ?? event.style?.messageLabelAlignment ?? event.style?.text?.alignment
      ?? defaultPlacement ?? (spanningCenter === undefined ? 'center' : 'left');
    const side = sequenceMessageCaptionPlacement(placement, fromX, opposite);
    const alignment = event.style?.text?.alignment ?? (placement === 'source' || placement === 'target' ? 'left' : side);
    const spanLeft = Math.min(fromX, opposite) + 8;
    const spanRight = Math.max(fromX, opposite) - 8;
    const labelLeft = spanningCenter !== undefined ? spanningCenter - labelWidth / 2 : side === 'left' ? spanLeft : side === 'right'
      ? Math.max(spanLeft, spanRight - labelWidth) : labelX - labelWidth / 2;
    const labelAnchor = captionAnchor(labelLeft + labelWidth / 2, labelWidth, alignment);
    const receive = event.receiveAt ? ` data-receive-at="${escapeXml(event.receiveAt)}"` : '';
    const lifetime = change ? ` data-lifecycle="${change}"` : '';
    const number = 'numberLabel' in row && row.numberLabel !== undefined ? ` data-number="${escapeXml(row.numberLabel)}"` : '';
    canvas.group(`data-message="${escapeXml(event.id ?? String(index))}" data-kind="${event.kind}" data-target-marker="${marker}"${sourceMark}${wings}${receive}${lifetime}${number}`, () => {
      // Visibility changes paint after measuring the authored Message.
      // UML 2.5.1 §§17.4.3.2–17.4.3.4 define the ends and occurrences
      // independently of the arrow, including a destruction on the lifeline.
      // https://www.omg.org/spec/UML/2.5.1/PDF
      if (event.style?.hidden) return;
      drawSequenceArrow(canvas, event, points, ends, `message-${index}`, renderer);
      let top = labelTop;
      // SVG 2 §13.8 paints the page-colored outline behind the glyphs.
      // The text remains selectable when a Lifeline crosses the caption.
      // https://www.w3.org/TR/SVG2/painting.html#PaintOrder
      for (const caption of captions) {
        if (caption.appearance) drawStyledCaption(canvas, caption, labelLeft, labelLeft + labelWidth, top, alignment,
          undefined, { halo: true });
        else canvas.text(caption.text, labelAnchor, top, messageFont, alignment, { structured: caption.structured, halo: true });
        top += caption.height ?? LINE_HEIGHT;
      }
    }, event.style?.hidden ? undefined : event.link);
  }
}

export function renderSequence(diagram: SequenceDiagram, options: RenderOptions = {}) {
  return renderSequenceLayout(diagram, layoutSequence(diagram, options), options);
}

export function renderSequenceLayout(diagram: SequenceDiagram, layout: SequenceLayout, options: RenderOptions = {}) {
  const backend = getDiagramRenderingBackend(diagram, options);
  const boxSize = layout.boxes ? sequenceBoxPaintExtent(layout.boxes, layout, backend.strokeWidth) : layout;
  const frameSize = sequenceFramePaintExtent(layout.frames ?? [], layout.references ?? [], boxSize, backend.strokeWidth);
  const paintSize = layout.mainframe ? mainframePaintExtent(layout.mainframe, frameSize) : frameSize;
  const document = documentLayout(diagram, paintSize, backend.text);
  const canvas = diagramDrawingSurface(diagram, options, backend, resolvePageStyle(diagram).background);
  paintSequence(diagram, layout, document, canvas, backend.text, backend.id);
  const { width, height } = document;
  const drawing = canvas.svg(width, height);
  const svg = diagram.exportOptions?.svg?.interactive && options.pngPresentation !== 'braille' ? addSequenceHeaderFollow(drawing, backend.ink) : drawing;
  return { svg, width, height, layout, document };
}

export function paintSequence(
  diagram: SequenceDiagram, layout: SequenceLayout, document: DocumentLayout, canvas: DrawingSurface, text: TextMetrics,
  renderer: RendererName = 'inkstick',
): void {
  const mutedInk = mutedInkFor(renderer, diagram);
  paintDocument(canvas, diagram, document);
  const interactive = diagram.exportOptions?.svg?.interactive === true;
  const showStereotypes = diagram.view?.stereotypes !== false;
  const initialHeaderY = layout.defaultHeaderY ?? firstHeaderY + headerInset(layout.mainframe);
  canvas.translate(document.body.x, document.body.y, () => {
    if (layout.mainframe) canvas.group('data-sequence-mainframe="true"', () =>
      drawMainframe(canvas, layout.mainframe!, 'sequence'));
    if (layout.boxes) drawSequenceBoxes(canvas, layout.boxes);
    const frames = layout.frames ?? [];
    frames.forEach((frame, index) => drawSequenceFrameFills(canvas, frame, frame.index ?? index));
    frames.forEach((frame, index) => drawSequenceFrame(canvas, frame, frame.index ?? index, renderer));
    const captionBoxes = frames.flatMap(frame => frameCaptionBoxes(frame, text));
    const delays = layout.rows.filter((row): row is SequenceDelayRow => 'delayEnd' in row);
    for (const line of layout.lifelines) {
      const ranges = line.segments ?? [{ start: line.start, end: line.end }];
      const obstructions = captionBoxes.filter(box => box.x <= line.x && box.x + box.width >= line.x)
        .sort((a, b) => a.y - b.y);
      let index = 0;
      const paint = (start: number, end: number) => {
        if (end <= start) return;
        for (const segment of sequenceDelaySegments(start, end, delays)) {
          const key = index ? `${line.participant.id}:lifeline:${index}` : `${line.participant.id}:lifeline`;
          const points = [{ x: line.x, y: segment.start }, { x: line.x, y: segment.end }];
          const style = sequenceLifelineStroke(renderer, line.participant, mutedInk, segment.pause);
          const kind = segment.pause ? 'delay' : 'normal';
          const segmentMarker = delays.length ? ` data-lifeline-segment="${kind}"` : '';
          if (style.width !== 0) canvas.group(`data-lifeline="${escapeXml(line.participant.id)}"${segmentMarker}`, () =>
            canvas.line(points, key, false, style));
          index++;
        }
      };
      for (const range of ranges) {
        let start = range.start;
        for (const box of obstructions) {
          if (box.y >= range.end) break;
          if (box.y + box.height <= start) continue;
          paint(start, box.y);
          start = Math.max(start, box.y + box.height);
        }
        paint(start, range.end);
      }
    }
    layout.executions?.forEach((span, index) => {
      const line = layout.lifelines.find(item => item.participant.id === span.participant)!;
      const key = span.execution ? ` data-execution-key="${escapeXml(span.execution)}"` : '';
      // UML 2.5.1 §17.2.4.4 draws the Execution along its Lifeline. The
      // opening event owns its paint, even when a later page clips it.
      // PlantUML Sequence, “Lifeline Activation and Destruction”.
      // https://plantuml.com/sequence-diagram
      canvas.group(`data-execution="${escapeXml(span.participant)}"${key}`, () =>
        canvas.rectangle(line.x - 6 + span.depth * 5, span.start, 12,
          Math.max(6, span.end - span.start), 'sequence-execution-' + (span.index ?? index), false,
          { color: 'blue', fill: 'solid', ...span.style }));
    });
    layout.references?.forEach((reference, index) => drawSequenceReference(canvas, reference, reference.index ?? index, renderer));
    drawRows(canvas, layout, text, renderer, diagram.messageLabelAlignment, mutedInk);
    layout.durations?.forEach((duration, index) => drawSequenceDuration(canvas, duration, duration.index ?? index, renderer));
    for (const [participantIndex, line] of layout.lifelines.entries()) {
      const id = escapeXml(line.participant.id);
      const color = sequenceParticipantColor(participantIndex);
      const palette = { color, renderer, stroke: documentPaletteStroke(color, renderer) };
      const headers = line.headers ?? [line.headerY];
      headers.forEach((y, index) => {
        // Header positions and per-page lifetime projection come from the
        // same measured rows that were selected for the static drawing.
        const follow = interactive ? ` data-svg-header="${y}"${y === initialHeaderY ? ' data-svg-header-initial="true"' : ''}` : '';
        canvas.group(`data-participant="${id}"${follow}`, () =>
          participantHeader(canvas, line, y, index ? `${id}:header:${index}` : `${id}:header`, text, showStereotypes, palette));
      });
      // PlantUML Sequence, “Removing Foot Boxes”. The footer repeats the
      // visible participant roster. Lifeline strokes and headers follow
      // their own occurrence intervals. https://plantuml.com/sequence-diagram
      if (layout.footboxY !== undefined) {
        const y = layout.footboxY;
        canvas.group(`data-footbox="${id}"`, () =>
          participantHeader(canvas, line, y, `${id}:footbox`, text, showStereotypes, palette));
      }
    }
    if (layout.destructions?.length) {
      const byId = new Map(layout.lifelines.map(line => [line.participant.id, line.x]));
      layout.destructions.forEach(({ participant, y, index }, position) => {
        // UML 2.5.1 §17.4.4.2 ends each affected lifetime with a cross.
        const x = byId.get(participant)!;
        const key = `${participant}:destroy:${index ?? position}`;
        canvas.group(`data-sequence-destruction="${escapeXml(participant)}"`, () => {
          canvas.line([{ x: x - 8, y: y - 8 }, { x: x + 8, y: y + 8 }], key + ':one');
          canvas.line([{ x: x - 8, y: y + 8 }, { x: x + 8, y: y - 8 }], key + ':two');
        });
      });
    }
  });
}
