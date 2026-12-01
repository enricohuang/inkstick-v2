import { resolvePageStyle } from './page-style.js';
import { mutedInkFor } from './base-appearance.js';
import type { BackgroundPaint, FrameStyle, TextStyle, TimingDiagram, TimingNote, TimingPoint, TimingTick, TimingTrack, TimingValue } from '../model.js';
import { resolveStyle, styleTimingConnection, styleTimingNote, styleTimingTrack } from '../styles.js';
import { mergeStyles } from '../style-merge.js';
import { analogRange, clockCycleBounds, clockCycleView, clockNeedsEnvelope, timingIntervals, timingStateLabel, timingValueAt, timingValueLabel,
  timingWindow, type TimingInterval } from '../timing.js';
import { formatTimingTime } from '../timing-time.js';
import { getDiagramRenderingBackend, type RendererName, type RenderOptions } from './backend.js';
import type { DrawingSurface, Point } from './canvas.js';
import { diagramDrawingSurface } from './drawing-surface.js';
import { shadowDistance, shadowFilled } from './compact-shadow.js';
import { documentLayout, paintDocument, type DocumentLayout } from './document.js';
import { frameSwatch } from './document-frame.js';
import { escapeXml, LINE_HEIGHT, wrapMeasured, type TextMetrics } from './text.js';
import { timingLabelBands } from './timing-label-bands.js';
import { measureTimingAxis, type TimingAxisLayout, type TimingTickLayout } from './timing-axis.js';
import { measureTimingCaption, timingValueText, type TimingMeasuredCaption } from './timing-caption.js';
import { measureTimingRibbon, paintTimingRibbon, planTimingRibbon, type TimingRibbonLayout } from './timing-ribbons.js';
import { drawStyledCaption, styledCaptionExtent, type StyledCaptionRow } from './styled-caption.js';

interface StateRow { name: string; lines: string[]; y: number; caption?: TimingMeasuredCaption; }
interface AnalogPlacement { range: ReturnType<typeof analogRange>; top: number; height: number; }
interface ClockEnvelope { periods: number; from: number; label: string; lines: string[]; caption?: TimingMeasuredCaption; }
interface TimingTrace {
  kind: 'state' | 'gap';
  points: Point[];
  style?: FrameStyle;
}
interface TimingAmbiguity {
  x: number;
  width: number;
  top: number;
  height: number;
  states: string[];
  style?: FrameStyle;
  atBoundary?: 'prelude' | 'terminal';
}

export interface TimingTrackLayout {
  id: string;
  top: number;
  bottom: number;
  caption: string[];
  captionRows: StyledCaptionRow[];
  captionWidth: number;
  captionBackground?: BackgroundPaint;
  panelStyle?: FrameStyle;
  signalStroke?: FrameStyle;
  signalSurface?: FrameStyle;
  states: StateRow[];
  stateY: Record<string, number>;
  points: Point[];
  intervals: TimingInterval[];
  center: number;
  traces?: TimingTrace[];
  prelude?: TimingTrace;
  ribbon?: TimingRibbonLayout;
  ambiguities?: TimingAmbiguity[];
  analog?: AnalogPlacement;
  clockEnvelope?: ClockEnvelope;
  clockCycles?: { paths: Point[][]; repeated?: number };
}

interface TimingCaption {
  from: Point;
  to: Point;
  lines: string[];
  x: number;
  y: number;
  route?: Point[];
  rows: StyledCaptionRow[];
  captionWidth: number;
}

interface TimingNoteLayout {
  note: TimingNote;
  index: number;
  anchor: Point;
  width: number;
  height: number;
  x: number;
  y: number;
  lines: string[];
  rows: StyledCaptionRow[];
}

const timingNoteInset = { folded: 14, plain: 6 };

interface TimingHighlightLayout {
  from: number;
  to: number;
  label: { lines: string[]; rows: StyledCaptionRow[]; x: number; y: number; width: number; height: number };
}

interface TimingConstraintBand {
  index: number;
  labelHeight: number;
  y: number;
}

export interface TimingLayout {
  width: number;
  height: number;
  startTime: number;
  endTime: number;
  plotStartTime?: number;
  plotEndTime?: number;
  xOrigin: number;
  stateLabelX?: number;
  plotWidth: number;
  scale: number;
  plotBottom: number;
  tracks: TimingTrackLayout[];
  ticks: TimingTickLayout[];
  axis: TimingAxisLayout;
  axisTitleY?: number;
  notes?: TimingNoteLayout[];
  constraints: TimingCaption[];
  constraintBands: TimingConstraintBand[];
  messages: TimingCaption[];
  highlights?: TimingHighlightLayout[];
}

export function layoutTiming(diagram: TimingDiagram, options: RenderOptions = {}): TimingLayout {
  return measureTiming(diagram, getDiagramRenderingBackend(diagram, options).text);
}

export function measureTiming(diagram: TimingDiagram, text: TextMetrics): TimingLayout {
  const { from: startTime, to: endTime } = timingWindow(diagram);
  const axisStyle = diagram.timeAxis === 'hidden' || text.terminal ? undefined
    : resolveStyle(diagram, { target: 'timeline' }, diagram.timeAxisStyle);
  const rulerWidth = diagram.timeAxis === 'hidden' ? undefined : axisStyle?.width ?? (axisStyle?.line === 'bold' ? 4 : 2);
  const rulerInset = (rulerWidth ?? 0) / 2 + 12;
  const cycleTracks = diagram.tracks.filter(track => track.clock?.view === 'cycles');
  const cycleView = cycleTracks.length > 0;
  const plotStart = cycleTracks.reduce((first, track) => Math.min(first, track.clock!.offset ?? 0),
    cycleView ? Math.min(startTime, 0) : startTime);
  const plotEnd = cycleView ? endTime + 1 : endTime;
  const plotSpan = plotEnd - plotStart;
  const presentations = diagram.tracks.map(track => styleTimingTrack(diagram, track));
  const ribbons = presentations.map(track => planTimingRibbon(track, diagram.duration, startTime, endTime, text));
  const analogRanges = diagram.tracks.map(track => track.mode === 'analog' ? analogRange(track) : undefined);
  const captions = presentations.map(track => measureTimingCaption(track.label ?? track.id, 260, text, track.style?.text, 19));
  const rows = presentations.map((track, index): (Omit<StateRow, 'y'> & { value?: number })[] => {
    if (ribbons[index]) return [];
    const style = text.terminal ? undefined : timingValueText(track);
    const stateRow = (name: string, label: string) => {
      const caption = style && measureTimingCaption(label, 245, text, style);
      return { name, lines: caption ? caption.lines : wrapMeasured(label, 245, text), ...(caption && { caption }) };
    };
    const range = analogRanges[index];
    if (range) return analogTicks(range, track.ticks).map(value => {
      const label = String(Number(value.toPrecision(8)));
      return { ...stateRow(label, label), value };
    });
    const names = track.mode === 'binary' || track.mode === 'clock' ? ['high', 'low'] : track.states;
    return names.map(name => stateRow(name, timingStateLabel(track, name)));
  });
  const stateCaptionWidths = rows.flatMap(track => track.map(row =>
    row.caption?.width ?? Math.max(0, ...row.lines.map(line => text.measure(line)))));
  const leftLabelWidth = Math.ceil(Math.max(178,
    ...captions.map(heading => heading.width + 64), ...stateCaptionWidths.map(width => width + 64)));
  // PlantUML Timing, “Initial state”. The authored prelude occupies a
  // display strip before the axis, so it adds no duration to the window.
  // https://plantuml.com/timing-diagram#initial-state
  const preludeWidth = presentations.reduce((width, track) => {
    if (!track.prelude) return width;
    const { state } = track.prelude;
    const label = timingValueLabel(state, track);
    const style = text.terminal ? undefined : timingValueText(track, track.prelude.style);
    const captionWidth = style ? measureTimingCaption(label, 248, text, style).width : text.measure(label, 14);
    return Math.max(width, Math.min(280, Math.max(24, captionWidth) + 32));
  }, 0);
  const xOrigin = Math.max(rulerInset, leftLabelWidth + (preludeWidth ? preludeWidth + 12 : 0));
  const plottedScale = diagram.scale;
  const instantWidths = ribbons.flatMap(plan => plan?.instant ? [plan.instant.width] : []);
  const plotWidth = plotSpan === 0 ? Math.max(plottedScale || instantWidths.length ? 32 : 48, ...instantWidths)
    : plottedScale ? Math.min(20000, Math.max(1, plotSpan / plottedScale.units * plottedScale.pixels))
    : Math.min(20000, Math.max(680, ...ribbons.map(plan => plan?.automaticWidth ?? 0)));
  const scale = plotSpan === 0 ? 0 : plotWidth / plotSpan;
  const xAt = (at: number) => xOrigin + Math.min(plotWidth, (at - plotStart) * scale);
  const notesByTrack = new Map<string, { note: TimingNote; index: number }[]>();
  for (const [index, note] of diagram.notes.entries()) {
    const list = notesByTrack.get(note.track) ?? [];
    list.push({ note: styleTimingNote(diagram, note), index });
    notesByTrack.set(note.track, list);
  }
  const sameTrackMessages = new Map<string, number[]>();
  const messageLabels = diagram.messages.map(event =>
    measureTimingCaption(event.label, 160, text, styleTimingConnection(diagram, 'message', event).style?.text));
  for (const [index, event] of diagram.messages.entries()) {
    if (event.from.track !== event.to.track) continue;
    const list = sameTrackMessages.get(event.from.track) ?? [];
    list.push(index);
    sameTrackMessages.set(event.from.track, list);
  }
  const messageLoops = new Map<number, number>();
  // PlantUML Timing “Highlighted period” places an authored caption
  // over a range. Measure it with its own face before packing captions
  // into bands, including when the associated range has hidden paint.
  // https://plantuml.com/timing-diagram
  const highlights: TimingHighlightLayout[] = diagram.highlights.map(highlight => {
    const from = xAt(highlight.from), to = xAt(highlight.to);
    const { lines, rows, height, width: captionWidth } = measureTimingCaption(highlight.label, 200, text, highlight.style?.text);
    const width = rows.length ? captionWidth + 12 : 0;
    return { from, to, label: { lines, rows, width, height, x: Math.max(12, (from + to - width) / 2), y: 24 } };
  });
  const highlightCaptions = highlights.filter(item => item.label.lines.length).map(item => item.label);
  const highlightBands = timingLabelBands(highlightCaptions, 6);
  highlightCaptions.forEach((label, index) => { label.y += highlightBands.offsets[index]!; });
  const trackOrder = new Map(diagram.tracks.map((track, index) => [track.id, index]));
  const durationSpans = diagram.constraints.map((constraint, index) => {
    const label = measureTimingCaption(constraint.label, 200, text, styleTimingConnection(diagram, 'edge', constraint).style?.text);
    const a = xAt(constraint.from.at), b = xAt(constraint.to.at);
    const center = Math.max(12 + label.width / 2, (a + b) / 2);
    const x = Math.min(a, b, center - label.width / 2 - 8);
    const right = Math.max(a, b, center + label.width / 2 + 8);
    const track = Math.min(trackOrder.get(constraint.from.track)!, trackOrder.get(constraint.to.track)!);
    return { index, track, center, label, x, width: right - x, height: Math.max(28, label.height + 12) };
  });
  const spansByTrack = new Map<number, typeof durationSpans>();
  for (const span of durationSpans) {
    const spans = spansByTrack.get(span.track) ?? [];
    spans.push(span);
    spansByTrack.set(span.track, spans);
  }
  const durationBands: TimingConstraintBand[] = [];
  const notes: TimingNoteLayout[] = [];
  const notesFor = (track: string, position: TimingNote['position']) => {
    const boxes = (notesByTrack.get(track) ?? []).filter(item => item.note.position === position).map(({ note, index }) => {
      const padding = timingNoteInset[note.shape] * 2;
      const caption = measureTimingCaption(note.label, 320 - padding, text, note.style?.text);
      const width = Math.max(12, caption.width) + padding;
      const height = caption.height + padding;
      const anchor = { x: xAt(note.at), y: 0 };
      const x = Math.max(24, anchor.x - width / 2);
      return { note, index, anchor, lines: caption.lines, rows: caption.rows, width, height, x, y: 0 };
    });
    return { boxes, bands: timingLabelBands(boxes, 8) };
  };
  // A cross-track caption can reach above the first signal. A same-track
  // caption already gets a dedicated band below its signal.
  const messageTopSpace = diagram.messages.reduce((height, message, index) => message.from.track === message.to.track
    ? height : Math.max(height, messageLabels[index]!.height - 40), 0);
  let y = 24 + highlightBands.height + messageTopSpace;
  const tracks = diagram.tracks.map((track, index): TimingTrackLayout => {
    const top = y;
    const heading = captions[index]!;
    y += heading.height + 27;
    const topNotes = notesFor(track.id, 'top');
    for (const [index, box] of topNotes.boxes.entries()) box.y = y + topNotes.bands.offsets[index]!;
    y += topNotes.bands.height;
    const signalTop = y;
    const clockEnvelope = clockNeedsEnvelope(track, diagram.duration, startTime)
      ? measureClockEnvelope(track, diagram, startTime, plotStart, plotWidth, text, timingValueText(presentations[index]!)) : undefined;
    const ribbonPlan = ribbons[index];
    const compact = track.compact ?? diagram.compact ?? false;
    const range = analogRanges[index];
    const analog = range && { range, top: signalTop, height: track.height ?? (compact ? 90 : 130) };
    const ribbon = ribbonPlan && measureTimingRibbon(ribbonPlan, presentations[index]!,
      { start: startTime, end: endTime, width: plotWidth, preludeX: leftLabelWidth, preludeWidth, xAt }, text);
    const minimumRow = Math.max(compact ? 28 : track.mode === 'binary' || track.mode === 'clock' ? 42 : 38,
      clockEnvelope ? (clockEnvelope.caption?.height ?? clockEnvelope.lines.length * LINE_HEIGHT) + 10 : 0);
    const states = rows[index]!.map(row => {
      if (analog) return { ...row, y: analogY(row.value!, analog) };
      const height = Math.max(minimumRow, (row.caption?.height ?? row.lines.length * LINE_HEIGHT) + 10);
      const placed = { ...row, y: y + height / 2 };
      y += height;
      return placed;
    });
    if (analog) y += analog.height;
    else if (!states.length) y += ribbon?.height ?? 38;
    const signalBottom = y;
    const center = (signalTop + y) / 2;
    const stateY = Object.fromEntries(ribbon ? track.states.map(state => [state, center]) : states.map(state => [state.name, state.y]));
    const before = track.prelude?.state;
    let prelude: TimingTrace | undefined;
    if (!ribbon && before !== undefined && (typeof before !== 'object' || before.kind === 'gap')) {
      const y = valueY(before, stateY, center, analog);
      prelude = { kind: typeof before === 'object' ? before.kind : 'state',
        points: [{ x: leftLabelWidth, y }, { x: xOrigin - 12, y }],
        ...(track.prelude?.style && { style: track.prelude.style }) };
    }
    const rawClock = track.clock?.view === 'cycles';
    const intervals = clockEnvelope || rawClock ? [] : ribbonPlan?.intervals ?? timingIntervals(track, diagram.duration, startTime);
    const ambiguities: TimingAmbiguity[] = [];
    if (!ribbon) {
      const record = (state: TimingValue, x: number, width: number, style?: FrameStyle,
        atBoundary?: TimingAmbiguity['atBoundary']) => {
        if (typeof state !== 'object' || state.kind !== 'ambiguous') return;
        let top = Infinity, bottom = -Infinity;
        for (const name of state.states) {
          const y = stateY[name]!;
          top = Math.min(top, y);
          bottom = Math.max(bottom, y);
        }
        ambiguities.push({ x, width, top: top - 7, height: bottom - top + 14, states: state.states, style, atBoundary });
      };
      if (before !== undefined) record(before, leftLabelWidth, preludeWidth, track.prelude?.style, 'prelude');
      for (const span of intervals) record(span.state, xAt(span.from), xAt(span.to) - xAt(span.from), span.style);
      const final = track.changes.at(-1);
      if (diagram.duration === 0) record(timingValueAt(track, startTime, startTime), xOrigin, plotWidth, final ? final.style : track.initialStyle);
      else if (final?.at === endTime) record(final.state, xAt(endTime), 8, final.style, 'terminal');
    }
    const cycle = rawClock && !clockEnvelope ? clockCycleView(track, plotEnd) : undefined;
    const clockCycles = cycle && {
      ...cycle,
      paths: cycle.paths.map(path => path.map(point => ({ x: xAt(point.at), y: stateY[point.state]! }))),
    };
    const traces = ribbon || clockEnvelope || rawClock ? []
      : trackTraces(track, intervals, state => valueY(state, stateY, center, analog), startTime, endTime, xAt, xOrigin + plotWidth);
    const points = clockCycles?.paths.flat() ?? traces.filter(trace => trace.kind === 'state').flatMap(trace => trace.points);
    const ordinary = typeof track.initial === 'string' && !track.initialStyle &&
      track.changes.every(change => typeof change.state === 'string' && !change.style);
    const bottomNotes = notesFor(track.id, 'bottom');
    for (const [index, box] of bottomNotes.boxes.entries()) box.y = y + 8 + bottomNotes.bands.offsets[index]!;
    if (bottomNotes.boxes.length) y += bottomNotes.bands.height + 8;
    // Track bands determine paint and hit-test order. Each box keeps
    // its canonical index for source mappings and seeded ink.
    for (const box of [...topNotes.boxes, ...bottomNotes.boxes]) {
      box.anchor.y = ribbon ? (box.note.position === 'top' ? signalTop : signalBottom)
        : valueY(timingValueAt(track, box.note.at, startTime), stateY, center, analog);
      notes.push(box);
    }
    // UML 2.5.1 §17.11.1.1 keeps DurationConstraint contacts at their
    // known occurrences. Reserve its annotation below the earlier
    // track even when the directed connector starts on the lower one.
    // The intervals include both endpoints and the measured caption.
    // https://www.omg.org/spec/UML/2.5.1/PDF
    const durations = spansByTrack.get(index) ?? [];
    if (durations.length) {
      const packed = timingLabelBands(durations, 16);
      const top = y + 8;
      for (const [bandIndex, span] of durations.entries()) {
        durationBands[span.index] = { index: span.index, labelHeight: span.label.height, y: top + packed.baselines[bandIndex]! };
      }
      y = top + packed.height;
    }
    for (const message of sameTrackMessages.get(track.id) ?? []) {
      messageLoops.set(message, y + 8);
      y += messageLabels[message]!.height + 26;
    }
    const bottom = y;
    y += 28;
    const presentation = presentations[index]!;
    const headingColor = presentation.style?.color;
    const panelStyle: FrameStyle | undefined = presentation.style?.background ? { fill: 'solid', ...presentation.style } : undefined;
    const signalStroke = mergeStyles([presentation.style, presentation.signalStyle]);
    const signalSurface = mergeStyles([headingColor === undefined ? undefined : { color: headingColor }, presentation.signalStyle]);
    return { id: track.id, top, bottom, caption: heading.lines, captionRows: heading.rows, captionWidth: heading.width,
      captionBackground: presentation.style?.background, ...(panelStyle && { panelStyle }), signalStroke, signalSurface, states, stateY, points, intervals, center,
      ...(ordinary || ribbon ? {} : { traces }), ...(prelude && { prelude }), ...(ribbon && { ribbon }),
      ...(ambiguities.length && { ambiguities }), ...(analog && { analog }), ...(clockEnvelope && { clockEnvelope }),
      ...(clockCycles && { clockCycles }) };
  });
  const trackById = new Map(diagram.tracks.map((track, index) => [track.id, { track, layout: tracks[index]! }]));
  const point = ({ track, at }: TimingPoint): Point => {
    const placed = trackById.get(track)!;
    const value = timingValueAt(placed.track, at, startTime);
    return { x: xAt(at), y: valueY(value, placed.layout.stateY, placed.layout.center, placed.layout.analog) };
  };
  const constraints = diagram.constraints.map((constraint, index): TimingCaption => {
    const { center, label: { lines, rows, width: captionWidth } } = durationSpans[index]!;
    const from = point(constraint.from), to = point(constraint.to);
    return { from, to, rows, lines, captionWidth, x: center, y: durationBands[index]!.y };
  });
  const messages = diagram.messages.map((message, index): TimingCaption => {
    const loopTop = messageLoops.get(index);
    const { lines, rows, width: captionWidth, height: captionHeight } = messageLabels[index]!;
    const caption = { lines, rows, captionWidth };
    const sender = point(message.from), receiver = point(message.to);
    const attachment = (track: string, point: Point, neighborY: number): Point => {
      const ribbon = trackById.get(track)!.layout.ribbon;
      return ribbon ? { ...point, y: point.y + (neighborY < point.y ? -1 : 1) * ribbon.height / 2 } : point;
    };
    const from = attachment(message.from.track, sender, loopTop === undefined ? receiver.y : Infinity);
    const to = attachment(message.to.track, receiver, loopTop === undefined ? sender.y : Infinity);
    const midpoint = (from.x + to.x) / 2;
    const captionLeftBound = 12 + captionWidth / 2;
    if (loopTop === undefined) {
      const halfSpan = Math.min(0.5, (captionWidth / 2 + 8) / Math.max(1, Math.abs(from.x - to.x)));
      const shaftTop = (from.y + to.y) / 2 - halfSpan * Math.abs(from.y - to.y);
      return { from, to, ...caption, x: Math.max(captionLeftBound, midpoint), y: shaftTop - captionHeight - 6 };
    }
    const floor = loopTop + captionHeight + 8;
    const sameInstant = from.x === to.x;
    // A return to the same track needs room for its arrowhead even when
    // both events occupy the same instant on the UML Timing axis.
    const route = sameInstant
      ? [from, { x: from.x + 32, y: from.y }, { x: from.x + 32, y: floor }, { x: to.x, y: floor }, to]
      : [from, { x: from.x, y: floor }, { x: to.x, y: floor }, to];
    return { from, to, route, ...caption, x: Math.max(captionLeftBound, sameInstant ? from.x + 16 : midpoint), y: loopTop };
  });
  const tickStep = plottedScale?.units ?? defaultTimeTick(diagram.duration, diagram.timeFormat?.kind);
  const automatic: TimingTick[] = diagram.timeAxis === 'hidden' || diagram.timeAxis === 'manual' ? []
    : scaledTicks(startTime, endTime, diagram.duration, tickStep);
  const authored: readonly TimingTick[] = diagram.timeAxis === 'manual' ? diagram.timeTicks ??
    [...new Set([startTime, ...diagram.tracks.flatMap(track => track.changes.map(change => change.at)), endTime])]
      .sort((a, b) => a - b).map(at => ({ at })) : automatic;
  const ticks: TimingTickLayout[] = diagram.timeAxis === 'hidden' ? [] : authored.map(({ at, label }) => ({
    at, x: xAt(at), label: label ?? formatTimingTime(at, diagram.timeFormat),
  }));
  const axis = measureTimingAxis(ticks, diagram.unit, y, text, axisStyle, rulerWidth);
  const height = axis.bottom + (diagram.timeAxis === 'hidden' ? 16 : 0);
  const terminalWidth = Math.max(0, ...ribbons.map(plan => plan?.terminal ? plan.terminal.width + 24 : 0));
  const width = Math.ceil(Math.max(xOrigin + plotWidth + Math.max(112, rulerInset, terminalWidth),
    xOrigin + plotWidth / 2 + (axis.title?.width ?? 0) / 2 + 12,
    ...axis.ticks.map(tick => tick.x + tick.width + 12),
    ...captions.map(caption => 36 + caption.width),
    ...highlightCaptions.map(label => label.x + label.width + 12),
    ...[...messages, ...constraints].map(caption => caption.x + caption.captionWidth / 2 + 12)));
  return {
    width, height, startTime, endTime, xOrigin, plotWidth, scale, plotBottom: y, tracks, ticks, axis, constraints, messages,
    constraintBands: [...durationBands].sort((a, b) => a.y - b.y || a.index - b.index),
    ...(cycleView && { plotStartTime: plotStart, plotEndTime: plotEnd }),
    ...(preludeWidth ? { stateLabelX: leftLabelWidth - 12 } : {}),
    ...(highlights.length ? { highlights } : {}),
    ...(rulerWidth === undefined ? {} : { axisTitleY: axis.titleY }), ...(notes.length ? { notes } : {}),
  };
}

/** Plot steps originate at the observed start. Round only the step count
 * tolerance so decimal inputs such as 0.3/0.1 include the terminal tick. */
function scaledTicks(from: number, to: number, duration: number, units: number): TimingTick[] {
  const count = Math.min(2000, Math.floor(duration / units + 1e-8) + 1);
  return Array.from({ length: count }, (_, index) => ({ at: Math.min(to, from + index * units) }));
}

// An automatic ruler selects a readable decimal step for the observed
// duration. A requested step takes precedence before the axis is measured.
// PlantUML Timing, “Setting scale”, supplies the explicit-step syntax.
// https://plantuml.com/timing-diagram#setting-scale
function defaultTimeTick(duration: number, kind?: 'date' | 'clock'): number {
  if (duration === 0) return 1;
  const magnitude = 10 ** Math.floor(Math.log10(duration / 8));
  if (kind === 'date') {
    const step = [1, 2, 7, 30, 90, 365].map(days => days * 86400).find(seconds => duration / seconds <= 10);
    if (step) return step;
  }
  return [1, 2, 5, 10].map(step => step * magnitude).find(step => duration / step <= 10) ?? duration;
}

function valueY(state: TimingValue, stateY: Readonly<Record<string, number>>, center: number, analog?: AnalogPlacement): number {
  if (typeof state === 'string') return stateY[state]!;
  if (typeof state === 'number') return analog ? analogY(state, analog) : center;
  if (state.kind === 'ambiguous') return state.states.reduce((sum, value) => sum + stateY[value]!, 0) / state.states.length;
  return center;
}

function analogY(value: number, { range, top, height }: AnalogPlacement): number {
  const sample = Math.max(range.min, Math.min(range.max, value));
  return top + (1 - (sample - range.min) / (range.max - range.min)) * height;
}

function analogTicks({ min, max }: ReturnType<typeof analogRange>, step?: number): number[] {
  if (step === undefined) return [min, max];
  const first = Math.ceil(min / step) * step;
  const count = Math.min(201, Math.max(0, Math.floor((max - first) / step + 1e-8) + 1));
  return Array.from({ length: count }, (_, index) => first + index * step);
}

function measureClockEnvelope(track: TimingTrack, diagram: TimingDiagram, start: number, plotStart: number, width: number,
  text: TextMetrics, style?: TextStyle,
): ClockEnvelope {
  const { period, pulse = period / 2, offset = 0, startsAt } = track.clock!;
  const unit = diagram.unit;
  const label = `Repeated clock: period ${period} ${unit}, pulse ${pulse} ${unit}, offset ${offset} ${unit}` +
    (startsAt === undefined ? '' : `, starts at ${startsAt} ${unit}`);
  const from = track.clock!.view === 'cycles' ? Math.max(plotStart, offset) : Math.max(start, startsAt ?? start);
  // UML 2.5.1 §17.11.1.1 places time along the horizontal axis.
  // The envelope abbreviates repeated values. Its summary reuses
  // the signal typography while clock queries keep exact intervals.
  // https://www.omg.org/spec/UML/2.5.1/PDF
  const captionWidth = Math.max(24, width - 20);
  const caption = style && !text.terminal ? measureTimingCaption(label, captionWidth, text, style) : undefined;
  return { periods: clockCycleBounds(track, diagram.duration, start).periods, from,
    label, lines: caption?.lines ?? wrapMeasured(label, captionWidth, text, 14), ...(caption && { caption }) };
}

function trackTraces(
  track: TimingTrack, intervals: TimingInterval[], yOf: (value: TimingValue) => number,
  start: number, end: number, xAt: (at: number) => number, right: number,
): TimingTrace[] {
  const traces: TimingTrace[] = [];
  let current: TimingTrace | undefined;
  const add = (state: TimingValue, from: number, to: number, style?: FrameStyle, endState = state) => {
    const kind = typeof state === 'object' ? state.kind : 'state';
    // Unknown and ambiguous periods cannot connect their neighbors with
    // a single solid state trace. Ambiguity has its own bounded band.
    if (kind === 'hidden' || kind === 'ambiguous') {
      current = undefined;
      return;
    }
    const y = yOf(state);
    if (current?.kind !== kind || current.style !== style) {
      const prior = kind === 'state' && current?.kind === 'state' ? current.points.at(-1) : undefined;
      // A paint change opens a new stroke while retaining the vertical
      // transition at this exact time. Hidden and gap boundaries split it.
      current = { kind, points: prior && prior.x === from && prior.y !== y ? [prior] : [], ...(style && { style }) };
      traces.push(current);
    }
    const last = current.points.at(-1);
    if (!last || last.y !== y || last.x !== from) current.points.push({ x: from, y });
    if (to !== from) current.points.push({ x: to, y: yOf(endState) });
  };
  const last = track.changes.at(-1);
  const finalStyle = last ? last.style : track.initialStyle;
  if (start === end) add(timingValueAt(track, start, start), xAt(start), right, finalStyle);
  else {
    const setpoints = track.mode === 'analog' ? new Map(track.changes.map(change => [change.at, change.state])) : undefined;
    for (const interval of intervals) {
      const endpoint = setpoints?.get(interval.to);
      const target = typeof endpoint === 'number' ? endpoint : interval.state;
      add(interval.state, xAt(interval.from), xAt(interval.to), interval.style, target);
    }
    // A value assigned at the right boundary is still visible at that instant.
    add(timingValueAt(track, end, start), xAt(end), xAt(end), finalStyle);
  }
  return traces;
}

export function renderTiming(diagram: TimingDiagram, options: RenderOptions = {}) {
  const backend = getDiagramRenderingBackend(diagram, options);
  const layout = measureTiming(diagram, backend.text);
  const document = documentLayout(diagram, layout, backend.text);
  const canvas = diagramDrawingSurface(diagram, options, backend, resolvePageStyle(diagram).background);
  paintTiming(diagram, layout, document, canvas, backend.id);
  return { svg: canvas.svg(document.width, document.height), width: document.width, height: document.height, document, layout };
}

function paintTimingCaption(canvas: DrawingSurface, rows: readonly StyledCaptionRow[], x: number, y: number, width: number,
  background?: BackgroundPaint,
): void {
  let top = y;
  for (const row of rows) {
    drawStyledCaption(canvas, row, x - width / 2, x + width / 2, top, 'center', background);
    top += row.height ?? LINE_HEIGHT;
  }
}

export function paintTiming(
  diagram: TimingDiagram, layout: TimingLayout, document: DocumentLayout, canvas: DrawingSurface, renderer: RendererName = 'inkstick',
): void {
  const guideInk = mutedInkFor(renderer, diagram);
  paintDocument(canvas, diagram, document);
  canvas.translate(document.body.x, document.body.y, () => {
    const { xOrigin, plotWidth, plotBottom } = layout;
    const leftLabelX = layout.stateLabelX ?? xOrigin - 12;
    const right = xOrigin + plotWidth;
    for (const { id, top, bottom, panelStyle } of layout.tracks) {
      if (!panelStyle) continue;
      const panelTop = Math.max(0, top - 12);
      // SVG 2 §3.4 paints later elements over earlier ones. Keep the
      // track's underlay beneath shared windows and signal occurrences.
      // https://www.w3.org/TR/SVG2/render.html#RenderingOrder
      canvas.group(`data-timing-panel="${escapeXml(id)}"`, () =>
        canvas.frameFill(24, panelTop, layout.width - 48, bottom + 12 - panelTop, `timing:panel:${id}`, panelStyle));
    }
    for (const [index, { from, to, label }] of (layout.highlights ?? []).entries()) {
      const highlight = diagram.highlights[index]!;
      const style = highlight.style;
      const key = 'timing:highlight:' + index;
      canvas.group(`data-timing-highlight="${index}" data-from="${highlight.from}" data-to="${highlight.to}"`, () => {
        if (!style?.hidden) {
          // Paint the period beneath the tracks. An instant still has one
          // boundary and may have a caption, but its fill has no extent.
          if (to > from) canvas.documentFrame(from, 12, to - from, plotBottom - 12, key,
            { background: '#fff3ae', fill: 'solid', ...style, width: 0 });
          if (style?.width !== 0) {
            const stroke = { color: '#ad7822', width: style?.line === 'bold' ? 4 : 1.2, line: 'dashed' as const, ...style };
            for (const x of new Set([from, to]))
              canvas.line([{ x, y: 12 }, { x, y: plotBottom }], key + ':' + x, true, stroke);
          }
        }
        paintTimingCaption(canvas, label.rows, label.x + label.width / 2, label.y, Math.max(0, label.width - 12));
      });
    }
    const grid = { color: guideInk, width: 0.6, roughness: 0, ...diagram.timeGridStyle };
    const gridTop = layout.tracks[0]!.top - 8;
    // UML 2.5.1 §17.11 uses a single linear time axis for all lifelines.
    // Reuse each measured tick's x across every track. Paint the guides
    // after the highlight underlay and before any states and contacts.
    // https://www.omg.org/spec/UML/2.5.1/PDF
    for (const [index, tick] of layout.ticks.entries()) {
      canvas.group(`data-timing-grid="${tick.at}"`, () => {
        if (grid.width !== 0)
          canvas.line([{ x: tick.x, y: gridTop }, { x: tick.x, y: plotBottom }], `timing:grid:${index}`, true, grid);
      });
    }
    for (const [trackIndex, track] of layout.tracks.entries()) {
      const key = `timing:${track.id}`;
      const model = diagram.tracks[trackIndex]!;
      canvas.group(`data-track="${escapeXml(track.id)}" data-signal-mode="${model.mode}"`, () => {
        // PlantUML Timing, “Declaring element or participant”, separates
        // the heading from the alias. SVG 2 §16.2 associates the link with
        // the heading while the signal and its occurrences remain passive.
        // https://plantuml.com/timing-diagram
        // https://www.w3.org/TR/SVG2/linking.html#Links
        canvas.link(model.link, () => canvas.group('data-timing-track-heading="true"', () => {
          let top = track.top;
          for (const row of track.captionRows) {
            drawStyledCaption(canvas, row, 24, 24 + track.captionWidth, top, 'left', track.captionBackground);
            top += row.height ?? LINE_HEIGHT;
          }
        }));
        const showRules = model.clock?.view !== 'cycles' || model.stateLabels;
        for (const [index, row] of (showRules ? track.states : []).entries()) {
          if (row.caption) {
            const { rows, width, height } = row.caption;
            let top = row.y - height / 2;
            for (const caption of rows) {
              drawStyledCaption(canvas, caption, leftLabelX - width, leftLabelX, top, 'right',
                track.signalSurface?.background ?? track.captionBackground);
              top += caption.height ?? LINE_HEIGHT;
            }
          } else {
            row.lines.forEach((line, lineIndex) => canvas.text(line, leftLabelX, row.y + (lineIndex - row.lines.length / 2) * LINE_HEIGHT, 14, 'right'));
          }
          canvas.line([{ x: xOrigin, y: row.y }, { x: right, y: row.y }], `${key}:guide:${index}`, true,
            track.analog ? { line: 'dotted', width: 0.6 } : undefined);
        }
        if (model.mode === 'robust') {
          const xAt = (at: number) => xOrigin + Math.min(plotWidth, (at - (layout.plotStartTime ?? layout.startTime)) * layout.scale);
          const fill = (x: number, to: number, y: number, style: FrameStyle, key: string) =>
            canvas.documentFrame(x, y - 8, to - x, 16, key, { fill: 'solid', ...style, width: 0 });
          const { prelude } = track;
          if (prelude?.kind === 'state' && prelude.style?.background !== undefined)
            fill(prelude.points[0]!.x, prelude.points[1]!.x, prelude.points[0]!.y, prelude.style, key + ':prelude-fill');
          for (const [index, span] of track.intervals.entries()) {
            if (typeof span.state === 'string' && span.style?.background !== undefined)
              fill(xAt(span.from), xAt(span.to), track.stateY[span.state]!, span.style, key + ':sample-fill:' + index);
          }
        }
        if (track.prelude) canvas.group('data-timing-prelude="true"', () =>
          canvas.line(track.prelude!.points, `${key}:prelude`, track.prelude!.kind === 'gap', mergeStyles([track.signalStroke, track.prelude!.style])));
        for (const [index, band] of (track.ambiguities ?? []).entries()) {
          const slot = band.atBoundary ? ` data-timing-${band.atBoundary}="true"` : '';
          canvas.group(`data-timing-ambiguous="${escapeXml(band.states.join(','))}"${slot}`, () =>
            canvas.documentFrame(band.x, band.top, band.width, band.height, `${key}:ambiguous:${index}`,
              { color: 'gray', background: 'lightgray', fill: 'cross-hatch', ...track.signalSurface, ...band.style }));
        }
        if (track.clockEnvelope) {
          const { periods, from, label, lines, caption } = track.clockEnvelope;
          const planStart = layout.plotStartTime ?? layout.startTime;
          const x = xOrigin + (from - planStart) * layout.scale;
          const high = track.stateY.high!, low = track.stateY.low!;
          const before = from > planStart;
          const clock = model.clock!;
          const detail = `data-clock-envelope="${periods}" data-clock-period="${clock.period}" data-clock-pulse="${clock.pulse ?? clock.period / 2}"`;
          const onset = clock.startsAt === undefined ? '' : ` data-clock-starts-at="${clock.startsAt}"`;
          // A bounded envelope keeps exact phase queries and visible onset
          // while avoiding thousands of nearly coincident ink paths.
          canvas.group(`${detail} data-clock-offset="${clock.offset ?? 0}" data-clock-envelope-from="${from}" data-clock-envelope-to="${layout.endTime}"${onset} role="img" aria-label="${escapeXml(label)}"`, () => {
            if (before) canvas.line([{ x: xOrigin, y: low }, { x, y: low }], key + ':clock-prefix', false, track.signalStroke);
            const style = { color: 'gray', background: 'lightgray', fill: 'hachure' as const, ...track.signalStroke };
            canvas.documentFrame(x, high - 7, right - x, low - high + 14, key + ':clock-envelope', style);
            const center = (x + right) / 2;
            if (caption) paintTimingCaption(canvas, caption.rows, center, track.center - caption.height / 2,
              Math.max(0, right - x - 20), style.fill === 'none' ? undefined : style.background);
            else lines.forEach((line, index) => canvas.text(line, center, track.center + (index - lines.length / 2) * LINE_HEIGHT, 14));
          });
        } else if (track.clockCycles) {
          const { paths, repeated } = track.clockCycles;
          canvas.group(`data-clock-cycle-view="true"${repeated ? ` data-clock-repeated="${repeated}"` : ''}`, () =>
            paths.forEach((path, index) => canvas.line(path, key + ':clock-cycle:' + index, false, track.signalStroke)));
        } else if (track.ribbon) paintTimingRibbon(canvas, track.ribbon, track.center, key, track.signalSurface);
        else if (track.traces === undefined) canvas.line(track.points, `${key}:trace`, false, track.signalStroke);
        else track.traces.forEach(({ kind, points, style }, index) => {
          const traceKey = `${key}:trace:${index}`;
          canvas.group(`data-timing-trace="${kind}"`, () => {
            if (points.length === 1) canvas.ellipse(points[0]!, 6, 6, traceKey, true);
            else {
              const inherited = kind === 'gap' ? { color: track.signalStroke?.color } : track.signalStroke;
              canvas.line(points, traceKey, kind === 'gap', mergeStyles([inherited, style]));
            }
          });
        });
      });
    }
    // UML 2.5.1 §17.11.1.1 places message endpoints on the two lifelines.
    // Hiding shaft paint keeps those occurrences and the caption in the view.
    // https://www.omg.org/spec/UML/2.5.1/PDF
    for (const [index, { from, to, rows, captionWidth, x, y, route }] of layout.messages.entries()) {
      const { style, link } = diagram.messages[index]!;
      canvas.group(`data-timing-message="${index}"`, () => {
        if (!style?.hidden) canvas.arrow(route ?? [from, to], 'triangle-filled', `timing:message:${index}`, false, style);
        paintTimingCaption(canvas, rows, x, y, captionWidth);
      }, link);
    }
    // UML 2.5.1 §§8.6.2 and 17.11.1.1 distinguish a duration interval
    // from the routing used to reach occurrences on separate tracks.
    // https://www.omg.org/spec/UML/2.5.1/PDF
    for (const [index, { from, to, rows, captionWidth, x, y }] of layout.constraints.entries()) {
      const constraint = diagram.constraints[index]!;
      const sameTrack = constraint.from.track === constraint.to.track;
      const style = constraint.style;
      const key = `timing:constraint:${index}`;
      canvas.group(`data-timing-constraint="${index}" data-constraint="${escapeXml(constraint.label)}"`, () => {
        const a = { x: from.x, y }, b = { x: to.x, y };
        if (!style?.hidden && sameTrack) {
          const guide = { color: guideInk };
          canvas.line([{ x: from.x, y: from.y + 4 }, a], `${key}:start-guide`, true, guide);
          if (a.x !== b.x) {
            canvas.line([{ x: to.x, y: to.y + 4 }, b], `${key}:end-guide`, true, guide);
            canvas.arrow([a, b], 'open', key, false, style, 'open');
          }
        }
        if (!style?.hidden && !sameTrack) canvas.arrow([from, a, b, to], 'open', key, true, style);
        paintTimingCaption(canvas, rows, x, y - styledCaptionExtent(rows).height - 5, captionWidth);
      });
    }
    for (const { x, y, width, height, note, anchor, index, rows } of layout.notes ?? []) {
      const key = `timing:note:${index}`;
      const join = { x: Math.max(x + 6, Math.min(x + width - 6, anchor.x)), y: note.position === 'top' ? y + height : y };
      const inset = timingNoteInset[note.shape];
      const folded = note.shape === 'folded';
      // PlantUML Timing, “Using notes”, binds the callout to its track
      // and authored time. SVG 2 §16.2 lets the complete callout share
      // one navigation target, with separate anchors for inline spans.
      // https://plantuml.com/timing-diagram#using-notes
      // https://www.w3.org/TR/SVG2/linking.html#Links
      canvas.group(`data-timing-note="${index}" data-timing-note-shape="${note.shape}"`, () => {
        canvas.line([anchor, join], key + ':anchor', true, { color: guideInk, width: 0.8, roughness: 0.3 });
        let background: BackgroundPaint | undefined;
        if (folded) {
          const fold = Math.min(14, width / 4, height / 3);
          const [color, panel] = frameSwatch(note.style?.color ?? 'yellow', renderer);
          const style = { fill: 'solid' as const, ...note.style, color, background: note.style?.background ?? panel };
          background = style.fill === 'none' ? undefined : style.background;
          const corner = { x: x + width - fold, y };
          const tip = { x: x + width, y: y + fold };
          const points = [{ x, y }, corner, tip, { x: x + width, y: y + height }, { x, y: y + height }];
          const box = { x, y, width, height };
          const distance = shadowDistance(style, box);
          if (distance > 0) canvas.symbolShadow({ box, distance, fill: shadowFilled(style), strokeWidth: style.width,
            outline: 'M ' + points.map(point => `${point.x} ${point.y}`).join(' L ') + ' Z' });
          canvas.outline(points, key, false, style, box);
          canvas.line([corner, { x: corner.x, y: tip.y }, tip], key + ':fold', false, style);
        }
        let top = y + inset;
        for (const row of rows) {
          drawStyledCaption(canvas, row, x + inset, x + width - inset, top, folded ? 'left' : 'center', background);
          top += row.height ?? LINE_HEIGHT;
        }
      }, note.link, { x, y, width, height });
    }
    const { axis } = layout;
    if (axis.rulerY !== undefined && axis.tickEndY !== undefined) {
      const { rulerY, tickEndY } = axis;
      const stroke = { ...axis.style, width: axis.strokeWidth };
      canvas.group('data-timing-ruler="true"', () => {
        canvas.line([{ x: xOrigin, y: rulerY }, { x: right, y: rulerY }], 'timing:axis', false, stroke);
        for (const [index, tick] of layout.ticks.entries()) {
          canvas.group(`data-timing-ruler-mark="${tick.at}"`, () =>
            canvas.line([{ x: tick.x, y: rulerY }, { x: tick.x, y: tickEndY }], `timing:tick:${index}`, false, stroke));
        }
      });
      for (const tick of axis.ticks) canvas.group(`data-timing-tick="${tick.at}"`, () =>
        paintTimingCaption(canvas, tick.rows, tick.x + tick.width / 2, tick.y, tick.width - 10));
      if (axis.title) paintTimingCaption(canvas, axis.title.rows, xOrigin + plotWidth / 2, axis.titleY, axis.title.width);
    }
  });
}
