import type { Diagnostic, SourceLocation } from './diagnostics.js';
import type { TimingValue } from './model.js';
import { timingBraceAlternatives, type TimingSourceValue } from './text-timing-categorical.js';

const word = /^[\p{L}\p{N}_-][\p{L}\p{N}_.-]*$/u;
const quoted = /^"(?:[^"\\]|\\.)*"/;

/** PlantUML Timing, “Binary and Clock”. Source words resolve to one of
 * two levels. Canonical JSON distinguishes gaps and hidden spans.
 * https://plantuml.com/timing-diagram#binary-and-clock */
export function readBinaryValue(raw: string, location: SourceLocation, path: string): TimingSourceValue {
  const diagnostics: Diagnostic[] = [];
  const token = raw.startsWith('"') ? quoted.exec(raw)?.[0] : raw.split('#', 1)[0]!.trimEnd();
  const at = (offset: number): SourceLocation => ({ ...location, column: location.column + offset });
  const warning = (code: string, message: string, hint: string, start: number, length: number) =>
    diagnostics.push({ severity: 'warning', code, path, location: at(start), endLocation: at(start + length), message, hint });
  const refuse = (message: string, hint: string, start: number, length: number, code = 'text-syntax') => ({
    error: { severity: 'error' as const, code, path: '$', location: at(start), endLocation: at(start + length), message, hint },
  });
  if (!token) return refuse('Invalid timing value.', 'Write low, high, 0 or 1.', 0, raw.length);
  const suffix = raw.slice(token.length).trimStart();
  if (suffix && !suffix.startsWith('#')) return refuse('Unexpected text after the timing value.',
    'After a quoted value, use only a color suffix or a caption.', token.length, suffix.length);
  let state: TimingValue = 'low';
  if (/^\{(?:hidden|-)\}$/i.test(token)) {
    warning('timing-binary-sentinel', 'Binary source ' + token + ' draws low in the native renderer.',
      'Use canonical JSON hidden or gap for an explicit missing interval.', 0, token.length);
  } else if (token.startsWith('{')) {
    if (!timingBraceAlternatives(token)) return refuse('Malformed binary brace value.',
      'Use {low,high} with exactly two unquoted words and no spaces.', 0, token.length);
    state = { kind: 'ambiguous', states: ['low', 'high'] };
  } else {
    const isQuoted = token.startsWith('"');
    if (!isQuoted && !word.test(token)) return refuse('Malformed binary state word.',
      'Quote a value containing spaces or punctuation. Use high or 1 for high, and low or 0 for low.', 0, token.length);
    // Decode quoted text lexically. Display escapes can change which
    // source token is being compared with the two reserved binary words.
    const literal = isQuoted ? token.slice(1, -1).replace(/\\(["\\])/g, '$1') : token;
    const folded = literal.replace(/[ıİ]/g, 'i').toLowerCase();
    if (folded === 'high' || literal === '1') state = 'high';
    else if (folded !== 'low' && literal !== '0') warning('timing-binary-coercion',
      'Binary source value ' + JSON.stringify(literal) + ' resolves to low under native source semantics.',
      'Use high or the exact string 1 for high. Canonical JSON uses low and high.', 0, token.length);
  }
  if (suffix) warning('timing-paint-ignored', 'This signal mode ignores interval color suffixes in native source.',
    'Use binary level values without color suffixes.', raw.length - suffix.length, suffix.length);
  return { state, warnings: diagnostics };
}
