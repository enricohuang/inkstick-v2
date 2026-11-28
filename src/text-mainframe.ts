import { withSourceContext, type Diagnostic, type SourceLocation } from './diagnostics.js';
import type { Mainframe } from './model.js';
import type { SourceMap } from './text-source.js';

const directive = /^mainframe(?:\s+(.*))?$/id;
export const isMainframeDirective = (statement: string): boolean => directive.test(statement);

/** PlantUML Common commands, “Mainframe”. Read the whole label as display
 * text, retaining quotes, color-looking tokens and escaped line breaks.
 * https://plantuml.com/commons */
export class TextMainframe {
  readonly fields: { mainframe?: Mainframe } = {};
  error?: Diagnostic;

  constructor(private readonly lines: readonly string[], private readonly map: SourceMap) {}

  read(statement: string, location: SourceLocation): boolean {
    const match = directive.exec(statement);
    if (!match) return false;
    const label = match[1];
    if (!label) {
      this.error = withSourceContext({
        severity: 'error', code: 'text-syntax', path: '$', message: 'A mainframe needs a display label.',
        hint: 'Write mainframe followed by a heading.', location: { ...location, column: location.column + statement.length },
      }, this.lines);
      return true;
    }
    const prefix = 'mainframe.label.$display.';
    const staleRows = this.fields.mainframe?.label.split('\n').length ?? 0;
    for (let row = 0; row < staleRows; row++) delete this.map[prefix + row];
    const rows = label.split(/\\n/);
    let column = location.column + match.indices![1]![0];
    this.map.mainframe = location;
    this.map['mainframe.label'] = { ...location, column };
    for (const [row, text] of rows.entries()) {
      this.map[prefix + row] = { ...location, column };
      column += text.length + 2;
    }
    this.fields.mainframe = { label: rows.join('\n') };
    return true;
  }
}
