import { withSourceContext, type Diagnostic, type SourceLocation } from './diagnostics.js';
import { combineSourceCatalogs, type SourceCatalog } from './preprocess/catalog.js';
import { builtinThemeCatalog } from './preprocess/stock-themes.js';
import { serializeRichRuns } from './rich-text.js';
import { sourceCatalogStatements } from './text-catalog-statements.js';
import { isSequenceConversationLine } from './text-sequence.js';
import { sourceCommandOrigin, type SourceMap, type TextCompilation } from './text-source.js';

const plain = (text: string) => serializeRichRuns([{ text, style: {} }]);
const topicHint = 'Use help themes or stdlib in a standalone @startuml document.';

/** PlantUML Themes, “List of available themes”, and Standard Library,
 * “List of Standard Library”. Reuse the same snapshot and discovered
 * names as preprocessing; a catalog page has ordinary caption fields.
 * https://plantuml.com/theme
 * https://plantuml.com/stdlib */
export function compileResourceCatalog(
  lines: readonly string[], supplied?: SourceCatalog,
): TextCompilation | undefined {
  const statements = sourceCatalogStatements(lines);
  const command = statements.next().value;
  const topic = command?.text.match(/^(help|stdlib)(?:\s+(.*))?$/i);
  if (!command || !topic || isSequenceConversationLine(command.text)) return;
  const { location } = command;
  const sourceMap: SourceMap = { $: location, title: location, caption: location, 'caption.text': location };
  const fail = (code: string, message: string, at: SourceLocation, hint = topicHint): TextCompilation => {
    const diagnostic: Diagnostic = { severity: 'error', code, message, path: '$', location: at, hint };
    return { ok: false, sourceMap, diagnostics: [withSourceContext(diagnostic, lines)] };
  };
  const help = topic[1]!.toLowerCase() === 'help';
  const tail = topic[2] ?? '';
  if (help && tail !== 'themes')
    return fail('text-unsupported', 'This resource help topic is not supported.', location);
  if (!help && tail)
    return fail('text-syntax', 'This resource listing takes no arguments.', location);
  const extra = statements.next().value;
  if (extra) return fail('text-syntax', 'A resource listing requires a standalone document.', extra.location);
  const catalog = supplied ? combineSourceCatalogs(supplied, builtinThemeCatalog) : builtinThemeCatalog;
  const rows = help ? catalog.themeNames.map(plain) : Object.values(catalog.standardLibraries).flatMap(entry => [
    plain(entry.name), ...(entry.version ? [plain('Version ' + entry.version)] : []),
    ...(entry.source ? [plain('Source ' + entry.source)] : []),
  ]);
  if (!rows.length) rows.push('No installed standard libraries.');
  const chunks: string[] = [];
  for (const row of rows) {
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
      title: help ? 'Available themes' : 'Installed standard libraries',
      caption: { text: help ? 'Use !theme NAME to select a theme.'
        : 'Compatible stock library sources are host-provided; discovery lists only installed or supplied data.' },
    },
  };
}
