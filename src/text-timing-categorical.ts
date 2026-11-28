import type { Diagnostic, SourceLocation } from './diagnostics.js';
import type { FrameStyle, TimingTrack, TimingValue } from './model.js';
import { structuralDisplay } from './text-structural-ends.js';

export type TimingSourceValue = {
  state: TimingValue;
  style?: FrameStyle;
  caption?: ReturnType<typeof structuralDisplay>;
  warnings: Diagnostic[];
} | { error: Diagnostic };

const quote = /^"(?:[^"\\]|\\.)*"$/;
const word = /^[\p{L}\p{N}_-][\p{L}\p{N}_.-]*$/u;

export function timingBraceAlternatives(token: string): [string, string] | undefined {
  if (!token.endsWith('}')) return undefined;
  const parts = token.slice(1, -1).split(',');
  if (parts.length !== 2 || !parts.every(part => word.test(part))) return undefined;
  return [parts[0]!, parts[1]!];
}

/** PlantUML Timing, “Intricated state”. The brace alternatives are
 * values in one interval. A ribbon can show the first as its display
 * caption while preserving both. https://plantuml.com/timing-diagram#intricated-state */
export function readCategoricalValue(token: string, at: SourceLocation, track: TimingTrack['mode'], path: string): TimingSourceValue {
  const isQuoted = token.startsWith('"');
  const refusal = (message: string, hint: string, code = 'text-syntax') => ({
    error: { severity: 'error' as const, code, path: '$', location: at, message, hint,
      endLocation: { ...at, column: at.column + token.length } },
  });
  if (isQuoted && !quote.test(token)) return refusal('Invalid quoted timing text.', 'Use a complete quoted display string.');
  if (!isQuoted && token.includes('#'))
    return refusal('This timing value is not implemented.', 'Use a plain state label, quoted caption, or {hidden}.', 'text-unsupported');
  if (/^\{hidden\}$/i.test(token)) return { state: { kind: 'hidden' }, warnings: [] };
  const ribbon = track === 'concise' || track === 'rectangle';
  if (ribbon && token === '{-}') return { state: { kind: 'gap' }, warnings: [] };
  if (token.startsWith('{') && token !== '{-}') {
    const parts = timingBraceAlternatives(token);
    if (!parts) return refusal('Malformed categorical brace value.',
      'Use exactly two unquoted words without spaces, such as {Ready,Waiting}.');
    if (parts[0] !== parts[1]) return {
      state: { kind: 'ambiguous', states: parts, ...(ribbon && { label: parts[0] }) },
      ...(ribbon && { style: { fill: 'solid' } }), warnings: [],
    };
    return { state: parts[0], caption: structuralDisplay(token, at), warnings: [{
      severity: 'warning', code: 'timing-ambiguous-normalization', path, location: at, endLocation: { ...at, column: at.column + token.length },
      message: 'Repeated brace alternatives resolve to one named value.',
      hint: 'Use distinct names for ambiguity or write one state value directly.',
    }] };
  }
  const caption = structuralDisplay(token, at, isQuoted);
  if (!caption.text) return refusal('Expected a state value after is.', 'Use a nonempty caption.');
  return { state: caption.text, caption, warnings: [] };
}
