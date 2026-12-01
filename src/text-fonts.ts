import { displayFontOccurrences } from './display-text.js';
import { fontNames, maxFontFamilies, type Fonts } from './fonts.js';
import { styleFontSlots } from './style-fonts.js';
import { fontFamily } from './rich-text.js';
import { reorderIndexedLocations, sourceLocation, type TextCompilation } from './text-source.js';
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
  for (const { style, field, path } of styleFontSlots(input)) {
    const declared = style[field];
    if (!declared) continue;
    const name = fontFamily(declared, 0, knownFont);
    style[field] = name;
    const origin = path.replace(/\.style\.text\.(?:font|monospacedFont)$|\.text\.(?:font|monospacedFont)$/, '');
    const location = sourceLocation(sourceMap, field === 'monospacedFont' ? path : origin);
    capture(name, location ? JSON.stringify(location) : origin, { path: '$', location });
  }
  for (const { name, path, textLocation } of displayFontOccurrences(input, knownFont)) {
    capture(name, path, { path, textLocation });
  }
  if (aliases.size > maxFontFamilies) return { ok: false, diagnostics: [...diagnostics, {
    severity: 'error', code: 'text-unsupported', path: 'fontAliases', location: compilation.sourceMap.$,
    message: 'Source font fallback exceeds 64 distinct family names.', hint: 'Reuse font names or split the source into separate diagrams.',
  }] };
  if (aliases.size) input.fontAliases = Object.fromEntries([...aliases.values()].map(name => [name, 'diagram']));
  // Font declarations still resolve resources in source order. A diagram
  // without owned ports drops the unused drawing rules after that pass.
  if (input.styleRules?.some(rule => rule.selector.target === 'port') &&
    (!('nodes' in input) || !input.nodes.some(node => node.ports?.length))) {
    const retained = input.styleRules.flatMap((rule, index) => rule.selector.target === 'port' ? [] : [index]);
    reorderIndexedLocations(sourceMap, 'styleRules', retained);
    if (retained.length) input.styleRules = retained.map(index => input.styleRules![index]!);
    else delete input.styleRules;
  }
  return compilation;
}
