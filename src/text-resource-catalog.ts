import { colorHex, namedColors, sourceColorAliases } from './colors.js';
import { withSourceContext, type Diagnostic, type SourceLocation } from './diagnostics.js';
import { combineSourceCatalogs, type SourceCatalog } from './preprocess/catalog.js';
import { builtinThemeCatalog } from './preprocess/stock-themes.js';
import { serializeRichRuns } from './rich-text.js';
import type { Fonts } from './fonts.js';
import type { Sprites } from './sprites.js';
import { sourceCatalogStatements } from './text-catalog-statements.js';
import { isSequenceConversationLine } from './text-sequence.js';
import { sourceCommandOrigin, type SourceMap, type TextCompilation } from './text-source.js';

const plain = (text: string) => serializeRichRuns([{ text, style: {} }]);
const topicHint = 'Use help themes, stdlib, listsprites, listfonts [sample], or colors [name|#RGB] in a standalone @startuml document.';
const fontsCaption = 'diagram follows the drawing backend; mono is bundled. Other names are supplied TTF/OTF snapshots; CJK fallback is bundled.';
const spriteCaption = 'Sprites available after includes and preprocessing.';

type Specimen = { title: string; caption: string; rows: string[] };
interface ResourceInputs { catalog?: SourceCatalog; fonts?: Readonly<Fonts>; sprites?: Readonly<Sprites> }

function themes(catalog: SourceCatalog): Specimen {
  return { title: 'Available themes', caption: 'Use !theme NAME to select a theme.', rows: catalog.themeNames.map(plain) };
}

function libraries(catalog: SourceCatalog): Specimen {
  const rows = Object.values(catalog.standardLibraries).flatMap(entry => [
    plain(entry.name), ...(entry.version ? [plain('Version ' + entry.version)] : []),
    ...(entry.source ? [plain('Source ' + entry.source)] : []),
  ]);
  if (!rows.length) rows.push('No installed standard libraries.');
  return { title: 'Installed standard libraries',
    caption: 'Compatible stock library sources are host-provided; discovery lists only installed or supplied data.', rows };
}

/** PlantUML Color, “View colors in PlantUML” and “Archimate colors”.
 * Use the same aliases as ordinary source. Sort neighboring swatches by
 * RGB distance and name so replay has a stable order across renderers.
 * https://plantuml.com/color */
function palette(argument: string): Specimen {
  const all = Object.entries({ ...namedColors, ...sourceColorAliases }).filter(([name]) => name !== 'transparent');
  const rgb = (hex: string) => [1, 3, 5].map(offset => parseInt(hex.slice(offset, offset + 2), 16));
  let selected: [string, string][];
  if (argument) {
    const base = (colorHex(argument) ?? '#ffffff').toLowerCase();
    const channels = rgb(base);
    const distance = (hex: string) => rgb(hex).reduce((sum, component, index) => sum + (component - channels[index]!) ** 2, 0);
    const other = all.filter(([name]) => name.toLowerCase() !== argument.replace(/^#/, '').toLowerCase());
    other.sort((a, b) => distance(a[1]) - distance(b[1]) || a[0].localeCompare(b[0]));
    selected = [[argument, base], ...other.slice(0, 18)];
  } else selected = all.sort((a, b) => a[0].localeCompare(b[0]));
  const rows = selected.map(([label, hex]) => {
    const [red, green, blue] = rgb(hex);
    const color = red! * 299 + green! * 587 + blue! * 114 < 128_000 ? '#ffffff' : '#000000';
    return '<' + hex + '>|' + serializeRichRuns([{ text: label, style: { color } }])
      + '|' + serializeRichRuns([{ text: hex.toUpperCase(), style: { color } }]) + '|';
  });
  return {
    title: argument ? 'Colors near ' + argument : 'Available color names',
    caption: argument ? 'Base swatch followed by18 nearby named colors in RGB distance order. Unknown names use the native white fallback.'
      : 'CSS color names and seven UML stencil palette aliases. Names and HEX values refer to the displayed swatches.',
    rows,
  };
}

/** PlantUML Font, “Font”, documents listfonts and optional sample text.
 * Resolving the existing resource names leaves font choice portable.
 * https://plantuml.com/font */
function fontSamples(value: string, fonts?: Readonly<Fonts>): Specimen {
  const sample = value || 'This is a test';
  const rows = ['diagram', 'mono', ...Object.keys(fonts ?? {}).sort()].map(font =>
    plain(font) + '\n' + serializeRichRuns([{ text: sample, style: { font } }]));
  return { title: 'Available font choices', caption: fontsCaption, rows };
}

/** PlantUML Sprites, “Listing Sprites”. Use only already captured
 * resources, preserving the same appearance as ordinary caption glyphs.
 * https://plantuml.com/sprite#listing-sprites */
function spriteSamples(sprites?: Readonly<Sprites>): Specimen {
  const rows = Object.keys(sprites ?? {}).sort().map(name => '<$' + name + '> ' + plain(name));
  if (!rows.length) rows.push('No sprites are declared.');
  return { title: 'Available sprites', caption: spriteCaption, rows };
}

/** PlantUML Themes, “List of available themes”, and Standard Library,
 * “List of Standard Library”. Reuse the same snapshot and discovered
 * names as preprocessing; a catalog page has ordinary caption fields.
 * https://plantuml.com/theme
 * https://plantuml.com/stdlib */
export function compileResourceCatalog(
  lines: readonly string[], resources: ResourceInputs,
): TextCompilation | undefined {
  const statements = sourceCatalogStatements(lines);
  const command = statements.next().value;
  const topic = command?.text.match(/^(help|stdlib|listsprites?|listfonts|colors)(?:\s+(.*))?$/i);
  if (!command || !topic || isSequenceConversationLine(command.text)) return;
  const { location } = command;
  const sourceMap: SourceMap = { $: location, title: location, caption: location, 'caption.text': location };
  const fail = (code: string, message: string, at: SourceLocation, hint = topicHint): TextCompilation => {
    const diagnostic: Diagnostic = { severity: 'error', code, message, path: '$', location: at, hint };
    return { ok: false, sourceMap, diagnostics: [withSourceContext(diagnostic, lines)] };
  };
  const name = topic[1]!.toLowerCase();
  const tail = topic[2] ?? '';
  if (name === 'help' && tail !== 'themes')
    return fail('text-unsupported', 'This resource help topic is not supported.', location);
  if (name !== 'help' && name !== 'listfonts' && name !== 'colors' && tail)
    return fail('text-syntax', 'This resource listing takes no arguments.', location);
  const extra = statements.next().value;
  if (extra) return fail('text-syntax', 'A resource listing requires a standalone document.', extra.location);
  let specimen: Specimen;
  if (name === 'colors') {
    if (tail && !/^#?[A-Za-z0-9_]+$/.test(tail)) return fail('text-syntax', 'A color palette needs one name or HEX value.',
      { ...location, column: location.column + command.text.indexOf(tail) }, 'Use colors, colors chocolate, or colors #D2691E.');
    specimen = palette(tail);
  } else if (name === 'listfonts') {
    if (tail.length > 1000) return fail('text-unsupported', 'Font catalog sample exceeds 1000 characters.', location,
      'Use a shorter sample, or inspect registered fonts through the SDK.');
    specimen = fontSamples(tail, resources.fonts);
  } else if (name === 'listsprite' || name === 'listsprites') {
    specimen = spriteSamples(resources.sprites);
  } else {
    const catalog = resources.catalog ? combineSourceCatalogs(resources.catalog, builtinThemeCatalog) : builtinThemeCatalog;
    specimen = name === 'help' ? themes(catalog) : libraries(catalog);
  }
  const chunks: string[] = [];
  for (const row of specimen.rows) {
    if (row.length > 6000) return fail('text-unsupported', 'Catalog entry exceeds the 6000-character display budget.',
      location, 'Shorten the displayed metadata; the SDK catalog retains complete source metadata.');
    const previous = chunks.at(-1);
    if (previous === undefined || previous.length + row.length + 1 > 6000) chunks.push(row);
    else chunks[chunks.length - 1] = previous + '\n' + row;
  }
  if (chunks.length > 100) return fail('text-unsupported', 'Resource catalog exceeds the 100-block display budget.',
    location, 'Select a smaller supplied catalog; inspect complete metadata through the SDK.');
  const notices = chunks.map((text, index) => {
    sourceMap[`notices.${index}`] = location;
    sourceMap[`notices.${index}.text`] = location;
    return { text, alignment: 'left' as const, style: { text: { size: 14 } } };
  });
  return {
    ok: true, [sourceCommandOrigin]: true, sourceStyleFamily: 'sequence', sourceMap, diagnostics: [],
    input: {
      version: 1, type: 'sequence', participants: [], events: [], textFormat: 'creole', notices,
      title: specimen.title, caption: { text: specimen.caption },
    },
  };
}
