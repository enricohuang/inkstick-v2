import type { SourceLocation } from './diagnostics.js';
import type { TimingPoint } from './model.js';
import type { SourceMap, TextDiagramInput } from './text-source.js';
import { structuralDisplay } from './text-structural-ends.js';
import { timingCoordinatePrefix, timingTrackReference, type TextTimingCoordinates } from './text-timing-coordinates.js';

type TimingText = Extract<TextDiagramInput, { type: 'timing' }>;
type Link = { from: TimingPoint; to: TimingPoint; label: string };
type Refusal = { message: string; hint: string; code: string; index: number };
type SourceEnd = { name: string; index: number; expression?: string; coordinateIndex?: number; end: number };

const constraint = new RegExp('^(?:(' + timingTrackReference + '))?@(\\S+?)\\s*<->\\s*@(.+)$', 'du');
const leftAlias = /^[\p{L}_](?:[\p{L}\p{N}_.]|-(?!-*>))*/u;
const rightAlias = new RegExp('^' + timingTrackReference, 'u');
const arrowRun = /^(?:<[-]+|[-]+>+)/;
const arrowHint = 'Write SOURCE -> TARGET with optional @TIME at each endpoint.';
const constraintHint = 'Write TRACK@FROM <-> @TO : label, or select a track with @TRACK.';

/** PlantUML Timing, “Adding message” and “Adding constraint”. Message
 * offsets use the current cursor independently. A constraint's second
 * offset uses its first endpoint. Both extend the observed window while
 * leaving the cursor and authored ruler ticks alone.
 * https://plantuml.com/timing-diagram */
export function readTimingLink(
  value: string, at: SourceLocation, coordinates: TextTimingCoordinates, selected: string | undefined,
  hasTrack: (name: string) => boolean, input: TimingText, map: SourceMap,
): 'handled' | Refusal | undefined {
  const duration = constraint.exec(value);
  if (duration) {
    const name = duration[1] ?? selected;
    if (!name) return reject('A timing constraint needs a track.', constraintHint);
    if (!hasTrack(name)) return unknown(name, 0);
    const tail = duration[3]!;
    const expression = timingCoordinatePrefix(tail) ?? /^[^:\s]+/.exec(tail)?.[0];
    if (!expression) return reject('Expected a timing endpoint coordinate.', constraintHint, duration.indices![3]![0]);
    const separator = afterSpace(tail, expression.length);
    if (tail[separator] !== ':')
      return reject('Expected : before a timing constraint label.', constraintHint, duration.indices![3]![0] + separator);
    const from = coordinates.resolve(duration[2]!, at);
    if (typeof from !== 'number') return { ...from, index: 0 };
    const to = coordinates.resolve(expression, at, from);
    if (typeof to !== 'number') return { ...to, index: 0 };
    coordinates.observe(from, at);
    coordinates.observe(to, at);
    const constraints = input.constraints ??= [];
    const key = 'constraints.' + constraints.length;
    const labelIndex = afterSpace(tail, separator + 1);
    const caption = structuralDisplay(tail.slice(labelIndex), shifted(at, duration.indices![3]![0] + labelIndex));
    constraints.push({ from: { track: name, at: from }, to: { track: name, at: to }, label: caption.text });
    map[key] = map[key + '.from'] = map[key + '.to'] = at;
    mapCaption(map, key, caption);
    return 'handled';
  }

  const from = scanEnd(value, 0, leftAlias);
  if (!from) return undefined;
  if ('message' in from) return /[-]>/.test(value) ? from : undefined;
  const arrowIndex = afterSpace(value, from.end);
  const arrow = arrowRun.exec(value.slice(arrowIndex))?.[0];
  if (!arrow) {
    if (/^-\[/.test(value.slice(arrowIndex)))
      return reject('This timing message arrow notation is not implemented.', arrowHint, arrowIndex, 'text-unsupported');
    return undefined;
  }
  if (!/^-+>$/.test(arrow))
    return reject('Native timing messages use a single right-facing filled head.', arrowHint, arrowIndex, 'text-unsupported');
  const receiverIndex = afterSpace(value, arrowIndex + arrow.length);
  const to = scanEnd(value, receiverIndex, rightAlias);
  if (!to) return reject('Expected a timing message receiver.', arrowHint, receiverIndex);
  if ('message' in to) return to;
  if (!hasTrack(from.name)) return unknown(from.name, from.index);
  if (!hasTrack(to.name)) return unknown(to.name, to.index);
  const labelIndex = afterSpace(value, to.end);
  const hasLabel = value[labelIndex] === ':';
  if (!hasLabel && labelIndex < value.length)
    return reject('Expected : before a timing message label.', 'Write SOURCE -> TARGET : label.', labelIndex);
  const senderTime = lowerEnd(from, at, coordinates);
  if (typeof senderTime !== 'number') return senderTime;
  const receiverTime = lowerEnd(to, at, coordinates);
  if (typeof receiverTime !== 'number') return receiverTime;
  const link: Link = { from: { track: from.name, at: senderTime }, to: { track: to.name, at: receiverTime }, label: '' };
  const messages = input.messages ??= [];
  const key = 'messages.' + messages.length;
  map[key] = at;
  map[key + '.from'] = map[key + '.from.track'] = shifted(at, from.index);
  map[key + '.to'] = map[key + '.to.track'] = shifted(at, to.index);
  map[key + '.from.at'] = shifted(at, from.coordinateIndex ?? from.index);
  map[key + '.to.at'] = shifted(at, to.coordinateIndex ?? to.index);
  if (hasLabel) {
    const index = afterSpace(value, labelIndex + 1);
    const caption = structuralDisplay(value.slice(index), shifted(at, index));
    link.label = caption.text;
    mapCaption(map, key, caption);
  }
  messages.push(link);
  return 'handled';
}

function scanEnd(value: string, index: number, alias: RegExp): SourceEnd | Refusal | undefined {
  const name = alias.exec(value.slice(index))?.[0];
  if (!name) return undefined;
  const end = index + name.length;
  if (value[end] !== '@') return { name, index, end };
  const coordinateIndex = end + 1;
  const expression = timingCoordinatePrefix(value.slice(coordinateIndex));
  if (!expression) return reject('Expected a timing endpoint coordinate.', arrowHint, coordinateIndex);
  return { name, index, expression, coordinateIndex, end: coordinateIndex + expression.length };
}

function lowerEnd(endpoint: SourceEnd, at: SourceLocation, coordinates: TextTimingCoordinates): number | Refusal {
  const index = endpoint.coordinateIndex ?? endpoint.index;
  const time = endpoint.expression ? coordinates.resolve(endpoint.expression, shifted(at, index)) : coordinates.cursor ?? 0;
  if (typeof time !== 'number') return { ...time, index };
  coordinates.observe(time, shifted(at, index));
  return time;
}

const shifted = (at: SourceLocation, index: number): SourceLocation => ({ ...at, column: at.column + index });
const afterSpace = (value: string, index: number) => value.length - value.slice(index).trimStart().length;
const reject = (message: string, hint: string, index = 0, code = 'text-syntax'): Refusal => ({ message, hint, index, code });
const unknown = (name: string, index: number) =>
  reject('Unknown timing track "' + name + '".', 'Declare the track before its annotations.', index);

function mapCaption(map: SourceMap, key: string, caption: ReturnType<typeof structuralDisplay>): void {
  map[key + '.label'] = caption.location;
  caption.rows.forEach((row, index) => { map[key + '.label.$display.' + index] = row; });
}
