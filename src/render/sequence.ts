import type { Message, Participant, SequenceDiagram } from '../model.js';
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

export function layoutSequence(diagram: SequenceDiagram, options: RenderOptions = {}): SequenceLayout {
  return placeSequence(diagram, getRenderingBackend(options.renderer).text);
}

function placeSequence(diagram: SequenceDiagram, text: TextMetrics): SequenceLayout {
  if (diagram.participants.length === 0) {
    const size = diagram.title || diagram.description ? 0 : 16;
    return { width: size, height: size, lifelines: [], rows: [] };
  }
  const lifelines = diagram.participants.map(participant => {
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
    const from = indices.get(event.from)!;
    const to = indices.get(event.to)!;
    const reservation = Math.max(width, 40) + 60;
    if (from === to) {
      loops.set(from, Math.max(loops.get(from) ?? 0, reservation));
    } else {
      const left = Math.min(from, to);
      const right = Math.max(from, to);
      const current = gaps.slice(left, right).reduce((sum, gap) => sum + gap, 0);
      const extra = Math.max(0, (reservation - current) / (right - left));
      for (let i = left; i < right; i++) gaps[i] = gaps[i]! + extra;
    }
    return { event, lines, ...(diagram.numbering && { number: ordinal, numberLabel: String(ordinal) }) };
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
  const width = Math.ceil(last.x + lastOffset);

  const maximumHeaderHeight = Math.max(...lifelines.map(line => line.headerHeight));
  let y = 32 + maximumHeaderHeight + 70;
  const rows = measured.map(row => {
    const self = row.event.from === row.event.to;
    const placed = { ...row, y: y + Math.max(0, row.lines.length - 1) * LINE_HEIGHT };
    y = placed.y + 72 + (self ? 28 : 0);
    return placed;
  });
  const footboxY = y + 12;
  for (const line of lifelines) line.end = footboxY;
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

function drawRows(canvas: Canvas, layout: SequenceLayout, text: TextMetrics): void {
  const byId = new Map(layout.lifelines.map(line => [line.participant.id, line]));
  for (const [index, { event, y, lines }] of layout.rows.entries()) {
    const source = byId.get(event.from)!;
    const target = byId.get(event.to)!;
    const self = source === target;
    const labelWidth = Math.max(0, ...lines.map(line => text.measure(line, messageFont)));
    const loopX = source.x + Math.max(80, labelWidth + 35);
    const points: Point[] = self
      ? [{ x: source.x, y }, { x: loopX, y }, { x: loopX, y: y + 28 }, { x: target.x, y: y + 28 }]
      : [{ x: source.x, y }, { x: target.x, y }];
    // UML 2.5.1 §17.4.4.1 puts the message head at the receive end.
    // The reply can travel leftward without changing its event-row order.
    const marker = event.kind === 'sync' ? 'triangle-filled' : 'open';
    const labelX = self ? (source.x + loopX) / 2 : (source.x + target.x) / 2;
    canvas.group(`data-message="${escapeXml(event.id ?? String(index))}" data-kind="${event.kind}" data-target-marker="${marker}"`, () => {
      const dashed = event.notation?.line !== undefined ? event.notation.line === 'dashed' : event.kind === 'reply';
      canvas.arrow(points, marker, `message-${index}`, dashed);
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
      if (layout.footboxY !== undefined) {
        const y = layout.footboxY;
        canvas.group(`data-footbox="${id}"`, () => participantHeader(canvas, line, y, `${id}:footbox`));
      }
    }
  });
  const { width, height } = document;
  return { svg: canvas.svg(width, height), width, height, layout, document };
}
