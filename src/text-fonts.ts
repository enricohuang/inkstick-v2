import { displayFontOccurrences } from './display-text.js';
import { fontNames, maxFontFamilies, type Fonts } from './fonts.js';
import { documentFontStyles } from './document-fonts.js';
import { fontFamily } from './rich-text.js';
import { sourceLocation, type TextCompilation } from './text-source.js';
import type { Diagnostic } from './diagnostics.js';

/** PlantUML Creole, Special Characters and Legacy HTML, includes named
 * font spans. Capture the supplied resources and give each unbound name
 * an explicit bundled fallback while retaining the source characters.
 * https://plantuml.com/creole */
export function captureSourceFonts(compilation: TextCompilation, fonts?: Readonly<Fonts>): TextCompilation {
  if (!compilation.ok) return compilation;
  const { input, diagnostics, sourceMap } = compilation;
  if (fonts && Object.keys(fonts).length) input.fonts = { ...fonts };
  const registered = fontNames(input.fonts);
  const knownFont = (name: string) => registered.has(name.toLowerCase());
  const aliases = new Map<string, string>();
  const reported = new Set<string>();
  const capture = (name: string, owner: string, diagnostic: Pick<Diagnostic, 'path' | 'location' | 'textLocation'>) => {
    if (name === 'mono' || name === 'diagram' || name === '__proto__' || knownFont(name)) return;
    const key = name.toLowerCase();
    if (!aliases.has(key)) aliases.set(key, name);
    const identity = JSON.stringify([owner, key]);
    if (reported.has(identity)) return;
    reported.add(identity);
    diagnostics.push({ severity: 'warning', code: 'font-fallback', ...diagnostic,
      message: `Font family "${name}" uses the bundled diagram font because no snapshot was supplied.`,
      hint: 'Supply the family in authoring options.fonts. The diagram records its portable fallback in fontAliases.' });
  };
  for (const { style, path } of documentFontStyles(input)) {
    if (!style.font) continue;
    style.font = fontFamily(style.font, 0, knownFont);
    const origin = path.replace(/\.style\.text\.font$|\.text\.font$/, '');
    const location = sourceLocation(sourceMap, origin);
    capture(style.font, location ? JSON.stringify(location) : origin, { path: '$', location });
  }
  for (const { name, path, textLocation } of displayFontOccurrences(input, knownFont)) {
    capture(name, path, { path, textLocation });
  }
  if (aliases.size > maxFontFamilies) return { ok: false, diagnostics: [...diagnostics, {
    severity: 'error', code: 'text-unsupported', path: 'fontAliases', location: compilation.sourceMap.$,
    message: 'Source font fallback exceeds 64 distinct family names.', hint: 'Reuse font names or split the source into separate diagrams.',
  }] };
  if (aliases.size) input.fontAliases = Object.fromEntries([...aliases.values()].map(name => [name, 'diagram']));
  return compilation;
}
