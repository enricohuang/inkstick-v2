import { withSourceContext, type Diagnostic } from './diagnostics.js';
import { TextPageStyles } from './text-page-style.js';
import { isSequenceConversationLine } from './text-sequence.js';
import type { TextCompilation } from './text-source.js';

const envelope = /^@(?:startuml(?:\s|$)|enduml\s*$)/i;
const prelude = /^(?:skinparam(?:locked)?|!pragma)\s+\S/i;

/** PlantUML Graphviz installation, “Testing”, admits a standalone
 * testdot document. Read only its presentation request here. A trusted
 * SVG consumer can later select its own Graphviz installation.
 * https://plantuml.com/graphviz-dot */
export function readGraphvizCheck(lines: readonly string[]): TextCompilation | undefined {
  const commands = lines.flatMap((line, index) => {
    const text = line.trim();
    if (!text || text.startsWith("'") || envelope.test(text)) return [];
    return [{ text, location: { line: index + 1, column: line.length - line.trimStart().length + 1 } }];
  });
  const first = commands.findIndex(command => !prelude.test(command.text));
  const command = commands[first];
  if (!command) return;
  if (!/^testdot(?:\s|$)/i.test(command.text)) {
    // Title and multiline skin blocks are ordinary diagram syntax.
    // Preserve their located diagnostics before rejecting a subsequent
    // standalone check. Bodies of UML elements use their usual reader.
    const candidate = commands.findIndex(row => /^testdot$/i.test(row.text));
    if (candidate < 1) return;
    const before = commands.slice(0, candidate);
    const check = commands[candidate]!;
    const styles = new TextPageStyles(lines, {});
    const opening = before[0]!;
    const multiline = /^skinparam\s+.*\{\s*$/i.test(opening.text)
      && styles.readBlock(opening.location.line - 1, opening.location) === before.at(-1)!.location.line - 1;
    if (multiline || before.every(row => prelude.test(row.text) || /^title\s+\S/i.test(row.text))) {
      const location = { ...check.location, column: check.location.column + check.text.length };
      return { ok: false, diagnostics: [...styles.diagnostics, ...(styles.error ? [styles.error] : [withSourceContext({
        severity: 'error', code: 'text-syntax', path: '$', location,
        message: 'The Graphviz check requires a standalone document.', hint: 'Use a separate @startuml document for testdot.',
      }, lines)])] };
    }
    return;
  }
  if (isSequenceConversationLine(command.text)) return;

  const { location } = command;
  const error = (message: string, hint: string, at = location): TextCompilation => ({
    ok: false, diagnostics: [withSourceContext({ severity: 'error', code: 'text-syntax', path: '$', message, hint, location: at }, lines)],
  });
  if (!/^testdot$/i.test(command.text)) return error('The Graphviz check takes no arguments.',
    'Use testdot alone. Choose the local executable through trusted host options.', { ...location, column: location.column + 7 });
  if (location.column !== 1) return error('The Graphviz check starts in the first column.', 'Remove indentation before testdot.');
  const closing = lines.findIndex((line, index) => index >= location.line && /^\s*@enduml\s*$/i.test(line));
  for (let index = location.line; index < closing; index++) {
    if (!lines[index]!.trim()) return error('A Graphviz check cannot have blank lines before @enduml.',
      'Put @enduml on the next line after testdot.', { line: index + 1, column: 1 });
  }
  const trailing = commands[first + 1];
  if (trailing) return error('The Graphviz check requires a standalone document.',
    'Use separate @startuml documents for testdot and diagram content.', trailing.location);
  const diagnostics: Diagnostic[] = commands.slice(0, first).map(({ location }) => withSourceContext({
    severity: 'warning', code: 'text-diagnostic-noop', path: 'diagnosticView', location,
    message: 'Standalone testdot ignores this style or layout prelude.',
    hint: 'Configure the runtime through trusted host options. Use canonical JSON for document presentation.',
  }, lines));
  return {
    ok: true, sourceStyleFamily: 'class', input: { type: 'class', nodes: [], edges: [], emptyView: true, diagnosticView: { kind: 'graphviz' } },
    sourceMap: { $: location, emptyView: location, diagnosticView: location, 'diagnosticView.kind': location }, diagnostics,
  };
}
