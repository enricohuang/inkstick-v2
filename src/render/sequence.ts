import type { ExternalMessageEndpoint, Message, MessageEndpoint, Participant, SequenceDiagram } from '../model.js';
import { messageLifecycle } from '../sequence-messages.js';
import { getRenderingBackend, type RenderOptions } from './backend.js';
import { Canvas, type Point } from './canvas.js';
import { documentLayout, paintDocument } from './document.js';
import { escapeXml, LINE_HEIGHT, wrapMeasured, type TextMetrics } from './text.js';
import { actorGeometry, drawActor } from './actor.js';

interface Lifeline {
  participant: Participant;
  x: number;
  width: number;
  headerY: number;
  headerHeight: number;
  label: string[];
  start: number;
  end: number;
  destroyedAt?: number;
}

interface MessageRow {
  event: Message;
  y: number;
  lines: string[];
  number?: number;
  numberLabel?: string;
}

export interface SequenceLayout {
  width: number;
  height: number;
  lifelines: Lifeline[];
  rows: MessageRow[];
  footboxY?: number;
}

const messageFont = 15;
const margin = 64;
const border = 32;
const externalDistance = (width: number) => Math.max(100, width + 60);

const headerReach = (line: Lifeline) => line.participant.kind === 'actor' ? 18 : line.width / 2;

function outward(end: ExternalMessageEndpoint, other: Lifeline, labelWidth: number, creates: boolean): number {
  const distance = externalDistance(labelWidth) + (creates ? headerReach(other) : 0);
  return other.x + (end.side === 'left' ? -distance : distance);
}

export function layoutSequence(diagram: SequenceDiagram, options: RenderOptions = {}): SequenceLayout {
  return placeSequence(diagram, getRenderingBackend(options.renderer).text);
}

function placeSequence(diagram: SequenceDiagram, text: TextMetrics): SequenceLayout {
  if (diagram.participants.length === 0) {
    const size = diagram.title || diagram.description ? 0 : 16;
    return { width: size, height: size, lifelines: [], rows: [] };
  }
  const lifelines = diagram.participants.map<Lifeline>(participant => {
    const label = wrapMeasured(participant.label ?? participant.id, 220, text);
    const width = Math.max(130, ...label.map(line => text.measure(line) + 30));
    const headerY = 32;
    const headerHeight = label.length * LINE_HEIGHT + (participant.kind === 'actor' ? actorGeometry.labelTop + 6 : 22);
    return { participant, width, headerY, headerHeight, label, x: 0, start: headerY + headerHeight, end: 0 };
  });
  const indices = new Map(lifelines.map(({ participant }, index) => [participant.id, index]));
  const gaps = lifelines.slice(1).map((line, index) => (lifelines[index]!.width + line.width) / 2 + margin);
  const loops = new Map<number, number>();

  const measured = diagram.events.map((event, index) => {
    const ordinal = index + 1;
    const label = diagram.numbering ? `${ordinal}.${event.label ? ' ' + event.label : ''}` : event.label;
    const lines = wrapMeasured(label, 290, text, messageFont);
    const width = Math.max(0, ...lines.map(line => text.measure(line, messageFont)));
    const from = typeof event.from === 'string' ? indices.get(event.from) : undefined;
    const to = typeof event.to === 'string' ? indices.get(event.to) : undefined;
    const receiver = to === undefined ? undefined : lifelines[to];
    const reach = receiver && messageLifecycle(event) === 'create' ? headerReach(receiver) : 0;
    const reservation = Math.max(width, 40) + 60 + reach;
    if (from !== undefined && from === to) {
      loops.set(from, Math.max(loops.get(from) ?? 0, reservation));
    } else if (from !== undefined && to !== undefined) {
      const left = Math.min(from, to);
      const right = Math.max(from, to);
      const current = gaps.slice(left, right).reduce((sum, gap) => sum + gap, 0);
      const extra = Math.max(0, (reservation - current) / (right - left));
      for (let i = left; i < right; i++) gaps[i] = gaps[i]! + extra;
    }
    return { event, lines, labelWidth: width, ...(diagram.numbering && { number: ordinal, numberLabel: String(ordinal) }) };
  });

  // Reserve loop ink and its caption before fixing the next participant column.
  for (const [index, line] of lifelines.entries()) {
    const before = lifelines[index - 1];
    if (!before) {
      line.x = margin + line.width / 2;
      continue;
    }
    const reserve = loops.get(index - 1);
    const gap = reserve === undefined ? gaps[index - 1]! : Math.max(gaps[index - 1]!, reserve + line.width / 2 + 30);
    line.x = before.x + gap;
  }
  const lastIndex = lifelines.length - 1;
  const last = lifelines[lastIndex]!;
  const lastOffset = Math.max(last.width / 2 + margin, (loops.get(lastIndex) ?? 0) + 50);
  let leftSpace = 0;
  let rightSpace = 0;
  const previousWidth = last.x + lastOffset;
  for (const { event, labelWidth } of measured) {
    const ends = [event.from, event.to];
    const external = ends.find((end): end is ExternalMessageEndpoint => typeof end !== 'string');
    const known = ends.find((end): end is string => typeof end === 'string');
    if (!external || known === undefined) continue;
    const line = lifelines[indices.get(known)!]!;
    const outer = outward(external, line, labelWidth, messageLifecycle(event) === 'create');
    if (external.side === 'left') leftSpace = Math.max(leftSpace, border - outer);
    else rightSpace = Math.max(rightSpace, outer + border - previousWidth);
  }
  for (const line of lifelines) line.x += leftSpace;
  const width = Math.ceil(previousWidth + leftSpace + rightSpace);

  const maximumHeaderHeight = Math.max(...lifelines.map(line => line.headerHeight));
  let y = 32 + maximumHeaderHeight + 70;
  const rows = measured.map(row => {
    const { labelWidth: _labelWidth, ...content } = row;
    const self = typeof row.event.from === 'string' && row.event.from === row.event.to;
    const placed = { ...content, y: y + Math.max(0, row.lines.length - 1) * LINE_HEIGHT };
    const receiver = typeof row.event.to === 'string' ? lifelines[indices.get(row.event.to)!] : undefined;
    const lifecycle = messageLifecycle(row.event);
    const receiveY = placed.y + (self ? 28 : 0);
    y = receiveY + 72;
    if (receiver && lifecycle === 'create') {
      receiver.headerY = receiveY - receiver.headerHeight / 2;
      receiver.start = receiver.headerY + receiver.headerHeight;
      y = Math.max(y, receiver.start + 36);
    }
    if (receiver && lifecycle === 'destroy') receiver.destroyedAt = receiveY;
    return placed;
  });
  const footboxY = y + 12;
  for (const line of lifelines) line.end = line.destroyedAt ?? footboxY;
  return {
    width, height: Math.ceil(footboxY + maximumHeaderHeight + 42), lifelines, rows, footboxY,
  };
}

function participantHeader(canvas: Canvas, line: Lifeline, y: number, key: string): void {
  const actor = line.participant.kind === 'actor';
  // UML 2.5.1 §17.3.4.1 keeps message geometry on the lifeline center.
  // The actor view extends its header before the measured lifeline begins.
  if (actor) canvas.group('data-sequence-actor="true"', () => drawActor(canvas, line.x, y, key));
  else canvas.rectangle(line.x - line.width / 2, y, line.width, line.headerHeight, key);
  const captionTop = y + (actor ? actorGeometry.labelTop : 11);
  line.label.forEach((text, index) => canvas.text(text, line.x, captionTop + index * LINE_HEIGHT));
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

function drawRows(canvas: Canvas, layout: SequenceLayout, text: TextMetrics): void {
  const byId = new Map(layout.lifelines.map(line => [line.participant.id, line]));
  for (const [index, { event, y, lines }] of layout.rows.entries()) {
    const source = typeof event.from === 'string' ? byId.get(event.from) : undefined;
    const target = typeof event.to === 'string' ? byId.get(event.to) : undefined;
    const self = source !== undefined && source === target;
    const labelWidth = Math.max(0, ...lines.map(line => text.measure(line, messageFont)));
    const change = messageLifecycle(event);
    const position = (end: MessageEndpoint, other: Lifeline | undefined) => {
      if (typeof end === 'string') return byId.get(end)!.x;
      if (end.short) return outward(end, other!, labelWidth, change === 'create');
      return end.side === 'left' ? border : layout.width - border;
    };
    const fromX = position(event.from, target);
    const targetX = position(event.to, source);
    const loopX = fromX + Math.max(80, labelWidth + 35);
    // UML 2.5.1 §17.3.4 places a created instance's head at the receive
    // occurrence. The creation arrow meets its head from its actual sender.
    const toX = change === 'create' && target
      ? targetX + (fromX < targetX ? -1 : 1) * headerReach(target)
      : targetX;
    const points: Point[] = self
      ? [{ x: fromX, y }, { x: loopX, y }, { x: loopX, y: y + 28 }, { x: toX, y: y + 28 }]
      : [{ x: fromX, y }, { x: toX, y }];
    const found = typeof event.from !== 'string' && event.from.kind === 'found';
    const lost = typeof event.to !== 'string' && event.to.kind === 'lost';

    // UML 2.5.1 §17.4.4.1 gives an unknown end a filled dot and preserves
    // the head at a known receive end. Column placement can reverse either.
    const marker = lost ? 'none' : event.kind === 'sync' ? 'triangle-filled' : 'open';
    const labelX = self ? (fromX + loopX) / 2
      : captionCenter(fromX, toX, y - lines.length * LINE_HEIGHT, y, labelWidth, layout.lifelines);
    canvas.group(`data-message="${escapeXml(event.id ?? String(index))}" data-kind="${event.kind}" data-target-marker="${marker}"`, () => {
      const dashed = event.notation?.line !== undefined ? event.notation.line === 'dashed'
        : event.kind === 'reply' || event.kind === 'create';
      canvas.arrow(points, marker, `message-${index}`, dashed);
      if (found || lost) {
        const end = found ? points[0]! : points.at(-1)!;
        canvas.group(`data-unknown-occurrence="${found ? 'found' : 'lost'}"`,
          () => canvas.ellipse(end, 10, 10, `message-${index}:unknown`, true));
      }
      lines.forEach((line, lineIndex) => canvas.text(line, labelX, y - (lines.length - lineIndex) * LINE_HEIGHT, messageFont));
    });
  }
}

export function renderSequence(diagram: SequenceDiagram, options: RenderOptions = {}) {
  const backend = getRenderingBackend(options.renderer);
  const layout = placeSequence(diagram, backend.text);
  const document = documentLayout(diagram, layout, backend.text);
  const canvas = new Canvas(backend, diagram.seed);
  paintDocument(canvas, diagram, document);
  canvas.group(`transform="translate(${document.body.x} ${document.body.y})"`, () => {
    for (const line of layout.lifelines) {
      canvas.line([{ x: line.x, y: line.start }, { x: line.x, y: line.end }], `${line.participant.id}:lifeline`, true);
    }
    drawRows(canvas, layout, backend.text);
    for (const line of layout.lifelines) {
      const id = escapeXml(line.participant.id);
      canvas.group(`data-participant="${id}"`, () => participantHeader(canvas, line, line.headerY, `${id}:header`));
      // UML 2.5.1 §17.4.4.2 puts the destruction cross at the last
      // position on the affected Lifeline.
      if (line.destroyedAt !== undefined) {
        const { x, destroyedAt: y } = line;
        canvas.group(`data-sequence-destruction="${id}"`, () => {
          canvas.line([{ x: x - 8, y: y - 8 }, { x: x + 8, y: y + 8 }], `${id}:destroy:one`);
          canvas.line([{ x: x - 8, y: y + 8 }, { x: x + 8, y: y - 8 }], `${id}:destroy:two`);
        });
      } else if (layout.footboxY !== undefined) {
        const y = layout.footboxY;
        canvas.group(`data-footbox="${id}"`, () => participantHeader(canvas, line, y, `${id}:footbox`));
      }
    }
  });
  const { width, height } = document;
  return { svg: canvas.svg(width, height), width, height, layout, document };
}
