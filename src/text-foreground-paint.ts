import { colorHex } from './colors.js';
import type { TextColor } from './model.js';
import { backgroundValue } from './text-colors.js';

type Foreground = { color: TextColor; warning?: string } | { error: string };
const literal = (value: string): string | undefined => colorHex(value) ?? colorHex('#' + value);

/** PlantUML “Colors”, Automatic Font Color, documents the light and
 * dark branches. Source fallbacks and quoting are resolved here so the
 * canonical model carries only valid literals and two-branch values.
 * https://plantuml.com/color */
export function annotationFontColor(raw: string, dialect: 'css' | 'skin'): Foreground {
  // Only compact CSS removes quotes and validates its colon separators.
  const quoted = dialect === 'css' && raw.length >= 2 && raw.startsWith('"') && raw.endsWith('"');
  const value = (quoted ? raw.slice(1, -1) : raw).trim();
  const fallback = (kind: string): Foreground => ({ color: '#ffffff', warning: `This ${kind} FontColor uses the native white fallback.` });
  if (/^#?\?/.test(value)) {
    if (dialect === 'css' && !quoted && (value.endsWith(':') || value.includes('::')))
      return { error: 'An unquoted CSS conditional color needs a value after every colon.' };
    const tokens = value.replace(/^#?\?/, '').split(':');
    while (tokens.length > 1 && tokens.at(-1) === '') tokens.pop();
    const parts = [tokens[0]!, ...tokens.slice(1).filter(Boolean)];
    const tail = parts[2];
    // A third ordinary color is tolerated. It supplies no branch.
    if (parts.length < 2 || tokens.length > 3 || (tail !== undefined && (!literal(tail) || /^#?transparent$/i.test(tail))))
      return fallback('conditional');
    const light = literal(parts[0]!.trim()), dark = literal(parts[1]!.trim());
    return light && dark ? { color: { kind: 'conditional-color', light, dark } }
      : { error: 'Invalid FontColor branch. Use two literal colors.' };
  }

  if (/^none$/i.test(value)) return { color: '#00000000' };
  const scalar = literal(value);
  if (scalar) return { color: scalar };
  if (value.startsWith('##') && !value.startsWith('###') && !/^transparent$/i.test(value.slice(2))) {
    const alternate = literal(value.slice(2));
    if (alternate) return { color: alternate };
  }
  if (!/[-|/\\]/.test(value)) return fallback('literal');
  // Background gradients may use transparency. Source foreground
  // gradients take the first color and reject named transparent stops.
  if (value.split(/[-|/\\]/).some(stop => /^#?(?:transparent|none)$/i.test(stop))) return fallback('gradient');
  const paint = backgroundValue(value, false);
  return 'message' in paint || typeof paint.paint === 'string' ? fallback('gradient') : { color: colorHex(paint.paint.from)! };
}
