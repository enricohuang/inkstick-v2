import type { TimingDiagram, TimingPoint, TimingTrack } from '../model.js';
import { timingIntervals, timingStateLabel, timingValueAt, timingWindow, type TimingInterval } from '../timing.js';
import { getRenderingBackend, type RenderOptions } from './backend.js';
import { Canvas, type Point } from './canvas.js';
import { documentLayout, paintDocument } from './document.js';
import { escapeXml, LINE_HEIGHT, wrapMeasured, type TextMetrics } from './text.js';

interface StateRow { name: string; lines: string[]; y: number; }

export interface TimingTrackLayout {
  id: string;
  top: number;
  bottom: number;
  caption: string[];
  states: StateRow[];
  stateY: Record<string, number>;
  points: Point[];
  intervals: TimingInterval[];
}

interface TimingCaption {
  from: Point;
  to: Point;
  lines: string[];
  x: number;
  y: number;
}

export interface TimingLayout {
  width: number;
  height: number;
  startTime: number;
  endTime: number;
  xOrigin: number;
  plotWidth: number;
  scale: number;
  plotBottom: number;
  tracks: TimingTrackLayout[];
  ticks: { x: number; at: number; label: string }[];
  constraints: TimingCaption[];
  messages: TimingCaption[];
}

export function layoutTiming(diagram: TimingDiagram, options: RenderOptions = {}): TimingLayout {
  return measureTiming(diagram, getRenderingBackend(options.renderer).text);
}

function measureTiming(diagram: TimingDiagram, text: TextMetrics): TimingLayout {
  const { from: startTime, to: endTime } = timingWindow(diagram);
  const captions = diagram.tracks.map(track => wrapMeasured(track.label ?? track.id, 260, text));
  const rows = diagram.tracks.map(track => track.states.map(name => ({ name, lines: wrapMeasured(timingStateLabel(track, name), 245, text) })));
  const xOrigin = Math.ceil(Math.max(178, ...[...captions.flat(), ...rows.flat().flatMap(row => row.lines)].map(line => text.measure(line) + 64)));
  const plotWidth = diagram.duration === 0 ? 48 : 680;
  const scale = diagram.duration === 0 ? 0 : plotWidth / diagram.duration;
  const xAt = (at: number) => xOrigin + Math.min(plotWidth, (at - startTime) * scale);
  let y = 24;
  const tracks = diagram.tracks.map((track, index): TimingTrackLayout => {
    const top = y;
    const caption = captions[index]!;
    y += caption.length * LINE_HEIGHT + 27;
    const states = rows[index]!.map(row => {
      const height = Math.max((track.compact ?? diagram.compact) ? 28 : 38, row.lines.length * LINE_HEIGHT + 10);
      const placed = { ...row, y: y + height / 2 };
      y += height;
      return placed;
    });
    const stateY = Object.fromEntries(states.map(state => [state.name, state.y]));
    const intervals = timingIntervals(track, diagram.duration, startTime);
    const points = trackPoints(track, intervals, stateY, startTime, endTime, xAt, xOrigin + plotWidth);
    const bottom = y;
    y += 28;
    return { id: track.id, top, bottom, caption, states, stateY, points, intervals };
  });
  const trackById = new Map(diagram.tracks.map((track, index) => [track.id, { track, layout: tracks[index]! }]));
  const point = ({ track, at }: TimingPoint): Point => {
    const placed = trackById.get(track)!;
    return { x: xAt(at), y: placed.layout.stateY[timingValueAt(placed.track, at)]! };
  };
  const measureCaption = (event: TimingDiagram['messages'][number], maximum: number): TimingCaption => {
    const from = point(event.from);
    const to = point(event.to);
    const lines = event.label ? wrapMeasured(event.label, maximum, text, 15) : [];
    return { from, to, x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 - lines.length * LINE_HEIGHT - 6, lines };
  };
  const constraints = diagram.constraints.map(constraint => {
    const band = measureCaption(constraint, 200);
    const lineY = y + band.lines.length * LINE_HEIGHT + 8;
    y = lineY + 14;
    return { ...band, y: lineY };
  });
  const messages = diagram.messages.map(message => measureCaption(message, 160));
  const fractions = diagram.duration === 0 ? [0] : [0, 0.25, 0.5, 0.75, 1];
  const format = new Intl.NumberFormat('en', { maximumSignificantDigits: 10, useGrouping: false, notation: 'compact' });
  const ticks = fractions.map(fraction => {
    const at = fraction === 1 ? endTime : startTime + diagram.duration * fraction;
    return { at, x: xAt(at), label: format.format(at) };
  });
  const endLabelWidth = Math.max(...ticks.map(tick => text.measure(tick.label, 14))) / 2;
  return { width: Math.ceil(xOrigin + plotWidth + Math.max(112, endLabelWidth + 12)), height: y + 62, startTime, endTime,
    xOrigin, plotWidth, scale, plotBottom: y, tracks, ticks, constraints, messages };
}

function trackPoints(track: TimingTrack, intervals: TimingInterval[], stateY: Record<string, number>, start: number, end: number, xAt: (at: number) => number, right: number): Point[] {
  if (start === end) {
    const y = stateY[timingValueAt(track, start)]!;
    return [{ x: xAt(start), y }, { x: right, y }];
  }
  const points: Point[] = [];
  for (const interval of intervals) {
    const y = stateY[interval.state]!;
    if (points.at(-1)?.y !== y) points.push({ x: xAt(interval.from), y });
    points.push({ x: xAt(interval.to), y });
  }
  const terminal = stateY[timingValueAt(track, end)]!;
  if (points.at(-1)?.y !== terminal) points.push({ x: xAt(end), y: terminal });
  return points;
}

export function renderTiming(diagram: TimingDiagram, options: RenderOptions = {}) {
  const backend = getRenderingBackend(options.renderer);
  const layout = measureTiming(diagram, backend.text);
  const document = documentLayout(diagram, layout, backend.text);
  const canvas = new Canvas(backend, diagram.seed);
  paintDocument(canvas, diagram, document);
  canvas.group(`transform="translate(${document.body.x} ${document.body.y})"`, () => {
    const { xOrigin, plotWidth, plotBottom } = layout;
    const right = xOrigin + plotWidth;
    for (const track of layout.tracks) {
      const key = `timing:${track.id}`;
      canvas.group(`data-track="${escapeXml(track.id)}"`, () => {
        track.caption.forEach((line, index) => canvas.text(line, 24, track.top + index * LINE_HEIGHT, 19, 'left'));
        for (const [index, row] of track.states.entries()) {
          row.lines.forEach((line, lineIndex) => canvas.text(line, xOrigin - 12, row.y + (lineIndex - row.lines.length / 2) * LINE_HEIGHT, 14, 'right'));
          canvas.line([{ x: xOrigin, y: row.y }, { x: right, y: row.y }], `${key}:guide:${index}`, true);
        }
        canvas.line(track.points, `${key}:trace`);
      });
    }
    // UML 2.5.1 §17.11.1.1 places a message's endpoints on the corresponding lifelines.
    for (const [index, { from, to, lines, x, y }] of layout.messages.entries()) {
      canvas.group(`data-timing-message="${index}"`, () => {
        canvas.arrow([from, to], 'open', `timing:message:${index}`);
        lines.forEach((line, lineIndex) => canvas.text(line, x, y + lineIndex * LINE_HEIGHT, 15));
      });
    }
    for (const [index, { from, to, lines, x, y }] of layout.constraints.entries()) {
      const key = `timing:constraint:${index}`;
      canvas.group(`data-timing-constraint="${index}"`, () => {
        const a = { x: from.x, y }, b = { x: to.x, y };
        canvas.line([from, a], `${key}:from`, true);
        if (from.x !== to.x || from.y !== to.y) canvas.line([to, b], `${key}:to`, true);
        if (a.x !== b.x) {
          const middle = { x, y };
          canvas.arrow([middle, a], 'open', `${key}:left`);
          canvas.arrow([middle, b], 'open', `${key}:right`);
        }
        lines.forEach((line, lineIndex) => canvas.text(line, x, y - (lines.length - lineIndex) * LINE_HEIGHT - 5, 15));
      });
    }
    canvas.line([{ x: xOrigin, y: plotBottom }, { x: right, y: plotBottom }], 'timing:axis');
    for (const [index, tick] of layout.ticks.entries()) {
      canvas.line([{ x: tick.x, y: plotBottom }, { x: tick.x, y: plotBottom + 8 }], `timing:tick:${index}`);
      canvas.text(tick.label, tick.x, plotBottom + 15, 14);
    }
    canvas.text(diagram.unit, xOrigin + plotWidth / 2, plotBottom + 37, 14);
  });
  return { svg: canvas.svg(document.width, document.height), width: document.width, height: document.height, document, layout };
}
