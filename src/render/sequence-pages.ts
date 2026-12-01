import { captionRowsHeight, LINE_HEIGHT } from './text.js';
import { PageIntervalIndex } from './page-intervals.js';
import type { SequenceLayout, SequencePageWindow } from './sequence.js';
import { sequenceMessageCaptionTop } from './sequence-caption.js';
import { sizeSequenceBoxes } from './sequence-boxes.js';

type Row = SequenceLayout['rows'][number];
type Reference = NonNullable<SequenceLayout['references']>[number];
type Destruction = NonNullable<SequenceLayout['destructions']>[number];
type Frame = NonNullable<SequenceLayout['frames']>[number];
type Execution = NonNullable<SequenceLayout['executions']>[number];
type Duration = NonNullable<SequenceLayout['durations']>[number];

interface PageGeometry {
  rows: Map<number, Row[]>;
  references: Map<number, Reference[]>;
  destructions: Map<number, Destruction[]>;
  frames: PageIntervalIndex<Frame>;
  executions: PageIntervalIndex<Execution>;
  durations: PageIntervalIndex<Duration>;
}
const cached = new WeakMap<SequenceLayout, PageGeometry>();
function byPage<T extends { page?: number }>(rows: readonly T[]) {
  const result = new Map<number, T[]>();
  for (const row of rows) {
    const index = row.page ?? 0;
    const list = result.get(index) ?? [];
    list.push(row);
    result.set(index, list);
  }
  return result;
}
function geometry(source: SequenceLayout, count: number) {
  const saved = cached.get(source);
  if (saved) return saved;
  const prepared: PageGeometry = {
    rows: byPage(source.rows), references: byPage(source.references ?? []),
    destructions: byPage(source.destructions ?? []),
    frames: new PageIntervalIndex(source.frames ?? [], frame => frame.startPage ?? 0, frame => frame.endPage ?? count - 1),
    executions: new PageIntervalIndex(source.executions ?? [], span => span.startPage ?? 0, span => span.endPage ?? count - 1),
    durations: new PageIntervalIndex(source.durations ?? [], duration => Math.min(duration.fromPage!, duration.toPage!),
      duration => Math.max(duration.fromPage!, duration.toPage!)),
  };
  cached.set(source, prepared);
  return prepared;
}
const paintOrder = <T extends { index?: number }>(rows: T[]) => rows.sort((a, b) => (a.index ?? 0) - (b.index ?? 0));

/** PlantUML Sequence, “With newpage”, presents one Interaction across images.
 * https://plantuml.com/sequence-diagram
 * Derive each view from the globally measured axes and event placements.
 * Lifeline and Execution intervals continue through their page boundaries. */
export function layoutSequencePage(source: SequenceLayout, index: number): SequenceLayout {
  const breaks = source.pageBreaks ?? [], count = breaks.length + 1;
  if (!Number.isSafeInteger(index) || index < 0 || index >= count)
    throw new RangeError(`Logical page index must be from 0 through ${count - 1}.`);
  if (count === 1) return { ...source, page: { number: 1, count, from: 0, to: source.height } };

  const top = source.interactionTop ?? 0;
  const from = index === 0 ? top : breaks[index - 1]!.y;
  const to = breaks[index]?.y ?? source.interactionBottom ?? from;
  const title = index === 0 ? undefined : breaks[index - 1]!.title;
  const page: SequencePageWindow = { number: index + 1, count, from, to, ...(title !== undefined && { title }) };
  const { pageBreaks: _breaks, interactionTop: _top, interactionBottom: _bottom, durations: _durations, ...base } = source;
  if (!source.lifelines.length) return { ...base, page };

  const prepared = geometry(source, count);
  const localRows = prepared.rows.get(index) ?? [];
  const localReferences = prepared.references.get(index) ?? [];
  const visualTop = (row: Row) => {
    // A below caption starts after the shaft. The first paint on that
    // row is the send occurrence. Above captions need their full height.
    const captions = 'captionRows' in row ? row.captionRows : undefined;
    return row.event.type === 'message' && row.event.labelPosition !== 'below'
      ? ('captionTop' in row ? row.captionTop : undefined) ?? sequenceMessageCaptionTop(row.y, captions ? captionRowsHeight(captions) : row.lines.length * LINE_HEIGHT)
      : row.y;
  };
  // References have their own paint collection but occupy the same
  // page window as messages and notes.
  const firstPaint = Math.min(...localRows.map(visualTop), ...localReferences.map(reference => reference.y));
  const lead = index > 0 ? Math.max(0, from + 20 - firstPaint) : 0;
  const shift = top - from + lead;
  const pageBottom = top + Math.max(0, to - from) + lead + 12;
  const durations = paintOrder(prepared.durations.at(index)).map(duration => {
    const endpoint = (y: number, owner: number) => owner === index ? y + shift : owner < index ? top : pageBottom;
    const fromY = endpoint(duration.fromY, duration.fromPage!), toY = endpoint(duration.toY, duration.toPage!);
    return { ...duration, fromY, toY, labelY: (fromY + toY - duration.labelHeight) / 2,
      continuedFrom: duration.fromPage !== index, continuedTo: duration.toPage !== index };
  });
  const bottom = Math.max(pageBottom, ...durations.map(duration => duration.labelY + duration.labelHeight + 12));
  const headerTop = source.defaultHeaderY ?? 32;
  const rows = localRows.map(row => ({
    ...row, y: row.y + shift,
    ...('delayEnd' in row && { delayEnd: row.delayEnd + shift }),
    ...('noteAnchorY' in row && row.noteAnchorY !== undefined && { noteAnchorY: row.noteAnchorY + shift }),
    ...('captionTop' in row && row.captionTop !== undefined && { captionTop: row.captionTop + shift }),
    ...('receiveY' in row && row.receiveY !== undefined && { receiveY: Math.min(bottom, row.receiveY + shift) }),
  }));

  const references = localReferences.map(row => ({ ...row, y: row.y + shift }));
  const destructions = (prepared.destructions.get(index) ?? []).map(row => ({ ...row, y: row.y + shift }));
  const lifelines = source.lifelines.map(line => {
    const headerY = line.creationPage === index ? line.headerY + shift : headerTop;
    const headerBottom = headerY + line.headerHeight;
    if (line.segments) {
      const headers = (line.headers ?? []).flatMap(header => header === headerTop ? [headerTop]
        : header >= from && (index + 1 === count || header < to) ? [header + shift] : []);
      const segments = line.segments.flatMap(range => {
        if (range.end <= from && index > 0 || range.start >= to && index + 1 < count) return [];
        const start = range.start < from && index > 0 ? headerBottom : range.start + shift;
        const end = range.end >= to ? bottom : range.end + shift;
        return end > start ? [{ start, end }] : [];
      });
      const start = segments[0]?.start ?? bottom, end = segments.at(-1)?.end ?? start;
      return { ...line, headerY, headers, segments, start, end };
    }
    const beforeCreation = line.creationPage !== undefined && line.creationPage > index;
    const start = beforeCreation ? bottom : line.creationPage === index ? line.start + shift : headerBottom;
    const end = beforeCreation || (line.destroyPage !== undefined && line.destroyPage < index) ? start
      : line.destroyPage === index ? Math.max(start, line.end + shift) : bottom;
    const headers = line.creationPage === undefined || line.creationPage === index ? [headerY] : [];
    return { ...line, headerY, headers, start, end };
  });
  const byId = new Map(lifelines.map(line => [line.participant.id, line]));
  const executions = paintOrder(prepared.executions.at(index)).flatMap(span => {
    const line = byId.get(span.participant)!;
    const start = span.startPage! < index ? line.start : Math.max(line.start, span.start + shift);
    const end = Math.min(line.end, (span.endPage ?? count - 1) > index ? bottom : Math.max(start, span.end + shift));
    return end > start || end === start && span.start === span.end ? [{ ...span, start, end }] : [];
  });
  const frames = paintOrder(prepared.frames.at(index)).map(frame => {
    const continued = (frame.startPage ?? 0) < index;
    const y = continued ? top : frame.y + shift;
    const end = (frame.endPage ?? count - 1) > index ? bottom : frame.y + frame.height + shift;
    const guards = frame.guards.filter(guard => (guard.startPage ?? 0) <= index && (guard.endPage ?? count - 1) >= index)
      .map(guard => {
        const opensHere = guard.startPage === index;
        return {
          ...guard, lines: opensHere ? guard.lines : [], divider: opensHere && guard.divider,
          start: Math.max(y, opensHere ? guard.start + shift : y), y: opensHere ? guard.y + shift : y,
          end: Math.min(end, guard.endPage! > index ? end : guard.end + shift),
        };
      });
    return {
      ...frame, y, height: Math.max(0, end - y), guards,
      ...(continued && { continued, headerLines: [], labelLines: [], headerHeight: 0 }),
    };
  });
  const showFootbox = source.footboxY !== undefined;
  const height = Math.ceil(bottom + (showFootbox ? Math.max(...lifelines.map(line => line.headerHeight)) : 0) + 42);
  return {
    ...base, page, height, lifelines, rows, references, destructions, executions, frames,
    ...(source.boxes && { boxes: sizeSequenceBoxes(source.boxes, lifelines, bottom, showFootbox) }),
    ...(durations.length > 0 && { durations }),
    ...(showFootbox && { footboxY: bottom }),
    ...(source.mainframe && { mainframe: { ...source.mainframe, height: height - 32 } }),
  };
}
