import { withSourceContext, type Diagnostic } from './diagnostics.js';
import { openIconicNames } from './open-iconic.js';
import { sourceCatalogStatements } from './text-catalog-statements.js';
import { isSequenceConversationLine } from './text-sequence.js';
import { sourceCommandOrigin, type TextCompilation } from './text-source.js';

/** PlantUML Creole, “OpenIconic”, exposes listopeniconic for a standalone
 * specimen page. Use ordinary caption fields so the diagram can be
 * replayed and exported from its canonical model.
 * https://plantuml.com/creole */
export function compileOpenIconicCatalog(lines: readonly string[]): TextCompilation | undefined {
  const input = sourceCatalogStatements(lines);
  const command = input.next().value;
  const token = command?.text.match(/^listopeniconic(?=\s|$)/i)?.[0];
  if (!command || !token || isSequenceConversationLine(command.text)) return;
  const extra = input.next().value;
  if (extra) return { ok: false, sourceMap: { $: { line: 1, column: 1 } }, diagnostics: [withSourceContext({
    severity: 'error', code: 'text-syntax', path: '$', location: extra.location,
    message: 'The icon catalog requires a standalone document.',
    hint: 'Put listopeniconic and UML content in separate @startuml documents.',
  }, lines)] };

  const { location } = command;
  const rows: string[] = [];
  for (let start = 0; start < openIconicNames.length; start += 8) {
    const cells = openIconicNames.slice(start, start + 8).map(name => `<&${name}> ${name}`);
    rows.push('|' + cells.join('|') + '|');
  }
  const diagnostics: Diagnostic[] = command.text.length === token.length ? [] : [{
    severity: 'warning', code: 'text-icon-catalog-argument-noop', path: '$', location,
    message: 'The native icon catalog command ignores its trailing argument.',
    hint: 'Use listopeniconic alone; inspect openIconicNames for programmatic selection.',
  }];
  return {
    ok: true, sourceStyleFamily: 'sequence', [sourceCommandOrigin]: true,
    input: {
      version: 1, type: 'sequence', participants: [], events: [], textFormat: 'creole',
      title: `Open Iconic · ${openIconicNames.length} icons`,
      caption: { text: 'Copyright © 2014 Waybury · MIT · https://github.com/iconic/open-iconic', alignment: 'center' },
      legend: { text: rows.join('\n'), position: 'bottom', alignment: 'left', style: { text: { size: 12 } } },
    },
    sourceMap: { $: location, title: location, legend: location, 'legend.text': location, caption: location, 'caption.text': location },
    diagnostics,
  };
}
