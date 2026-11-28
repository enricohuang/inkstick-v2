import type { ExternalMessageEndpoint, Message, MessageEndpoint, Participant, SequenceDiagram, SequenceEvent } from '../model.js';
import { lifetime, resolveSequenceLifetimes } from '../sequence-lifetimes.js';
import { messageLifecycle } from '../sequence-messages.js';
import { getRenderingBackend, type RenderOptions } from './backend.js';
import { Canvas, type Point } from './canvas.js';
import { documentLayout, paintDocument } from './document.js';
import { escapeXml, LINE_HEIGHT, wrapMeasured, type TextMetrics } from './text.js';
import { actorGeometry, drawActor } from './actor.js';
import { drawSequenceFrame, drawSequenceReference, frameCaptionBoxes, measureFrame, type SequenceFrame, type SequenceReference } from './sequence-frames.js';

type Fragment = Extract<SequenceEvent, { type: 'fragment' }>;
interface Destruction {
  participant: string;
  y: number;
}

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
  headers?: number[];
  segments?: { start: number; end: number }[];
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
  mainframe?: SequenceFrame;
  frames?: SequenceFrame[];
  references?: SequenceReference[];
  destructions?: Destruction[];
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

function* messagesIn(events: readonly SequenceEvent[]): Generator<Message> {
  for (const event of events) {
    if (event.type === 'message') yield event;
    if (event.type === 'fragment')
      for (const operand of event.operands) yield* messagesIn(operand.events);
  }
}

function placeSequence(diagram: SequenceDiagram, text: TextMetrics): SequenceLayout {
  if (diagram.participants.length === 0) {
    if (diagram.mainframe) {
      const frame = measureFrame('sd', diagram.mainframe.label, 12, 12, 360, text);
      frame.height = frame.headerHeight + 50;
      return { width: 384, height: frame.height + 24, lifelines: [], rows: [], mainframe: frame };
    }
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

  const measured = Array.from(messagesIn(diagram.events), (event, index) => {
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

  const frame = diagram.mainframe ? measureFrame('sd', diagram.mainframe.label, 12, 12, width - 24, text) : undefined;
  const headerOffset = frame ? frame.headerHeight + 16 : 0;
  for (const line of lifelines) {
    line.headerY += headerOffset;
    line.start += headerOffset;
  }
  const defaultHeaderY = 32 + headerOffset;
  const maximumHeaderHeight = Math.max(...lifelines.map(line => line.headerHeight));
  const rows: MessageRow[] = [];
  const frames: SequenceFrame[] = [];
  const references: SequenceReference[] = [];
  const destructions: Destruction[] = [];
  const placement = new Map<Fragment, SequenceFrame>();
  const births = new Map<SequenceEvent, number>();
  const deaths = new Map<SequenceEvent, Destruction>();
  let rowIndex = 0;
  let y = defaultHeaderY + maximumHeaderHeight + 70;
  const destroy = (event: SequenceEvent, receiver: Lifeline, receiveY: number) => {
    receiver.destroyedAt = receiveY;
    const marker = { participant: receiver.participant.id, y: receiveY };
    destructions.push(marker);
    deaths.set(event, marker);
  };
  const place = (events: readonly SequenceEvent[], depth: number) => {
    for (const event of events) {
      switch (event.type) {
        case 'message': {
          const { labelWidth: _labelWidth, ...content } = measured[rowIndex++]!;
          const self = typeof event.from === 'string' && event.from === event.to;
          const placed = { ...content, y: y + Math.max(0, content.lines.length - 1) * LINE_HEIGHT };
          const receiver = typeof event.to === 'string' ? lifelines[indices.get(event.to)!] : undefined;
          const lifecycle = messageLifecycle(event);
          const receiveY = placed.y + (self ? 28 : 0);
          y = receiveY + 72;
          if (receiver && lifecycle === 'create') {
            receiver.headerY = receiveY - receiver.headerHeight / 2;
            receiver.start = receiver.headerY + receiver.headerHeight;
            births.set(event, receiver.headerY);
            y = Math.max(y, receiver.start + 36);
          }
          if (receiver && lifecycle === 'destroy') destroy(event, receiver, receiveY);
          rows.push(placed);
          break;
        }
        case 'destroy':
          destroy(event, lifelines[indices.get(event.participant)!]!, y);
          y += 44;
          break;
        case 'reference': {
          const axes = event.over.map(id => lifelines[indices.get(id)!]!.x);
          const left = Math.min(...axes);
          const right = Math.max(...axes);
          const horizontalMargin = Math.min(64, Math.min(left - 16, width - right - 16));
          const span = right - left + horizontalMargin * 2;
          const lines = wrapMeasured(event.label, span - 28, text, messageFont);
          const height = lines.length * LINE_HEIGHT + 42;
          references.push({ x: left - horizontalMargin, y: y - 18, width: span, height, lines, tabWidth: 36 });
          y += height + 38;
          break;
        }
        case 'fragment': {
          const x = Math.min(20 + depth * 8, Math.max(20, (width - 150) / 2));
          const nested = measureFrame(event.operator, event.label ?? '', x, y - 36, width - x * 2, text);
          frames.push(nested);
          placement.set(event, nested);
          y = nested.y + nested.headerHeight + 10;
          for (const operand of event.operands) {
            const lines = operand.guard === undefined ? []
              : wrapMeasured('[' + operand.guard + ']', nested.width - 28, text, messageFont);
            const band = { y, lines, start: y, end: y };
            nested.guards.push(band);
            y += lines.length * LINE_HEIGHT + 48;
            place(operand.events, depth + 1);
            band.end = y - 18;
          }
          nested.height = y - nested.y - 12;
          y += 48;
          break;
        }
      }
    }
  };
  place(diagram.events, 0);
  const footboxY = y + 12;
  for (const line of lifelines) line.end = line.destroyedAt ?? footboxY;
  if (births.size || deaths.size) {
    placeLifetimeBands(diagram, lifelines, placement, births, deaths, defaultHeaderY, footboxY);
  }
  const height = Math.ceil(footboxY + maximumHeaderHeight + 42);
  if (frame) frame.height = height - 24;
  return {
    width, height, lifelines, rows, footboxY,
    ...(frame ? { mainframe: frame } : {}),
    ...(frames.length ? { frames } : {}),
    ...(references.length ? { references } : {}),
    ...(destructions.length ? { destructions } : {}),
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
      if (event.type === 'fragment') {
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
    if (layout.mainframe) drawSequenceFrame(canvas, layout.mainframe, -1, true);
    layout.frames?.forEach((frame, index) => drawSequenceFrame(canvas, frame, index));
    const captionBoxes = (layout.frames ?? []).flatMap(frame => frameCaptionBoxes(frame, backend.text));
    for (const line of layout.lifelines) {
      const ranges = line.segments ?? [{ start: line.start, end: line.end }];
      const obstructions = captionBoxes.filter(box => box.x <= line.x && box.x + box.width >= line.x)
        .sort((a, b) => a.y - b.y);
      let index = 0;
      const paint = (start: number, end: number) => {
        if (end <= start) return;
        const key = index ? `${line.participant.id}:lifeline:${index}` : `${line.participant.id}:lifeline`;
        canvas.line([{ x: line.x, y: start }, { x: line.x, y: end }], key, true);
        index++;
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
    layout.references?.forEach((reference, index) => drawSequenceReference(canvas, reference, index));
    drawRows(canvas, layout, backend.text);
    for (const line of layout.lifelines) {
      const id = escapeXml(line.participant.id);
      const headers = line.headers ?? [line.headerY];
      headers.forEach((y, index) => canvas.group(`data-participant="${id}"`, () =>
        participantHeader(canvas, line, y, index ? `${id}:header:${index}` : `${id}:header`)));
      if (layout.footboxY !== undefined && line.end === layout.footboxY) {
        const y = layout.footboxY;
        canvas.group(`data-footbox="${id}"`, () => participantHeader(canvas, line, y, `${id}:footbox`));
      }
    }
    if (layout.destructions?.length) {
      const byId = new Map(layout.lifelines.map(line => [line.participant.id, line.x]));
      layout.destructions.forEach(({ participant, y }, index) => {
        // UML 2.5.1 §17.4.4.2 ends each affected lifetime with a cross.
        const x = byId.get(participant)!;
        const key = `${participant}:destroy:${index}`;
        canvas.group(`data-sequence-destruction="${escapeXml(participant)}"`, () => {
          canvas.line([{ x: x - 8, y: y - 8 }, { x: x + 8, y: y + 8 }], key + ':one');
          canvas.line([{ x: x - 8, y: y + 8 }, { x: x + 8, y: y - 8 }], key + ':two');
        });
      });
    }
  });
  const { width, height } = document;
  return { svg: canvas.svg(width, height), width, height, layout, document };
}
