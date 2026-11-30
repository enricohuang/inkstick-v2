import { withSourceContext, type Diagnostic } from './diagnostics.js';
import { emojiCatalog } from './emoji.js';
import { sourceCatalogStatements } from './text-catalog-statements.js';
import { isSequenceConversationLine } from './text-sequence.js';
import { sourceCommandOrigin, type SourceMap, type TextCompilation } from './text-source.js';

const caption = 'Blocks: 26, 27, 1F3, 1F4, 1F5, 1F6, 1F9. SDK emojiCatalog / emojiNames expose the same pinned catalog.';

/** PlantUML Creole, “Escape character” and “Special characters”. The
 * prefix is user input even for a failed match. Quote markup and use
 * entities for characters that have a separate block-level meaning.
 * https://plantuml.com/creole */
function literalPrefix(value: string): string {
  return value.replace(/[&~#*=|_/"<\[\]-]/g, character =>
    '&~#*=|'.includes(character) ? `&#${character.charCodeAt(0)};` : '~' + character);
}

/** PlantUML Creole, “Emoji”, documents the standalone emoji BLOCK
 * specimen command. Use ordinary caption tables so the selection replays
 * from canonical JSON with the same artwork and credit as a caption run.
 * https://plantuml.com/creole */
export function compileEmojiCatalog(lines: readonly string[]): TextCompilation | undefined {
  const statements = sourceCatalogStatements(lines);
  const command = statements.next().value;
  const token = command?.text.match(/^emoji(?=\s|$)/i)?.[0];
  if (!command || !token || isSequenceConversationLine(command.text)) return;
  const extra = statements.next().value;
  if (extra) return { ok: false, sourceMap: { $: { line: 1, column: 1 } }, diagnostics: [withSourceContext({
    severity: 'error', code: 'text-syntax', path: '$', location: extra.location,
    message: 'The emoji catalog requires a standalone document.',
    hint: 'Put emoji BLOCK and UML content in separate @startuml documents.',
  }, lines)] };

  const block = command.text.slice(token.length).trim().toLowerCase() || '26';
  const selected = Object.entries(emojiCatalog).filter(([key]) => key.startsWith(block));
  const { location } = command;
  const sourceMap: SourceMap = { $: location, title: location, caption: location, 'caption.text': location };
  const diagnostics: Diagnostic[] = selected.length ? [] : [{
    severity: 'warning', code: 'text-emoji-catalog-empty', path: '$', location,
    message: `No catalog entries start with "${block}".`,
    hint: 'Use emoji 26, emoji 1F6, or a prefix from emojiCatalog.',
  }];
  const chunks: string[][] = [];
  let length = 0;
  for (let start = 0; start < selected.length; start += 3) {
    const cells = selected.slice(start, start + 3).map(([key, alias]) =>
      `<:${key}:> ${key}${alias && alias !== key ? ' · ' + alias : ''}`);
    const row = '|' + cells.join('|') + '|';
    // Keep a row whole when a large discovery result spans several
    // bounded caption fields. Each chunk remains a valid Creole table.
    if (!chunks.length || length + row.length + 1 > 6000) {
      chunks.push([row]);
      length = row.length;
    } else {
      chunks.at(-1)!.push(row);
      length += row.length + 1;
    }
  }
  const notices = chunks.map((rows, index) => {
    sourceMap[`notices.${index}`] = location;
    sourceMap[`notices.${index}.text`] = location;
    return { text: rows.join('\n'), alignment: 'left' as const, style: { text: { size: 16 } } };
  });
  return {
    ok: true, sourceStyleFamily: 'sequence', sourceMap, diagnostics, [sourceCommandOrigin]: true,
    input: {
      version: 1, type: 'sequence', participants: [], events: [], textFormat: 'creole',
      title: `Emoji · ${literalPrefix(block)} · ${selected.length} entries`,
      caption: { text: caption, alignment: 'center' },
      ...(notices.length && { notices }),
    },
  };
}
