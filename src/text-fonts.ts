import { displayFontOccurrences } from './display-text.js';
import { fontNames, maxFontFamilies, type Fonts } from './fonts.js';
import type { TextCompilation } from './text-source.js';

/** PlantUML Creole, Special Characters and Legacy HTML, includes named
 * font spans. Capture the supplied resources and give each unbound name
 * an explicit bundled fallback while retaining the source characters.
 * https://plantuml.com/creole */
export function captureSourceFonts(compilation: TextCompilation, fonts?: Readonly<Fonts>): TextCompilation {
  if (!compilation.ok) return compilation;
  const { input, diagnostics } = compilation;
  if (fonts && Object.keys(fonts).length) input.fonts = { ...fonts };
  const registered = fontNames(input.fonts);
  const knownFont = (name: string) => registered.has(name.toLowerCase());
  const aliases = new Map<string, string>();
  const reported = new Map<string, Set<string>>();
  for (const { name, path, textLocation } of displayFontOccurrences(input, knownFont)) {
    if (name === 'mono' || name === 'diagram' || name === '__proto__' || knownFont(name)) continue;
    const key = name.toLowerCase();
    if (!aliases.has(key)) aliases.set(key, name);
    let names = reported.get(path);
    if (!names) reported.set(path, names = new Set());
    if (names.has(key)) continue;
    names.add(key);
    diagnostics.push({ severity: 'warning', code: 'font-fallback', path, textLocation,
      message: `Font family "${name}" uses the bundled diagram font because no snapshot was supplied.`,
      hint: 'Supply the family in authoring options.fonts. The diagram records its portable fallback in fontAliases.' });
  }
  if (aliases.size > maxFontFamilies) return { ok: false, diagnostics: [...diagnostics, {
    severity: 'error', code: 'text-unsupported', path: 'fontAliases', location: compilation.sourceMap.$,
    message: 'Source font fallback exceeds 64 distinct family names.', hint: 'Reuse font names or split the source into separate diagrams.',
  }] };
  if (aliases.size) input.fontAliases = Object.fromEntries([...aliases.values()].map(name => [name, 'diagram']));
  return compilation;
}
