import { formatDiagnostic, type Diagnostic } from './diagnostics.js';

export type CliReport = 'default' | 'single' | 'verbose';

export function selectCliReport(value: string | undefined): CliReport {
  switch (value) {
    case undefined:
    case 'none':
    case 'default': return 'default';
    case 'single':
    case 'verbose': return value;
    default: throw new Error('--report must be default, single or verbose.');
  }
}

const field = (value: string) => value.replace(/[\r\n\u2028\u2029]/gu, ' ');

/** PlantUML Command line, “Standard report [stdrpt]”. Flatten a
 * field before writing it so a multiline message stays in a single
 * record and cannot introduce an extra heading or source location.
 * https://plantuml.com/command-line */
export function cliDiagnostic(diagnostic: Diagnostic, report: CliReport): string {
  if (report === 'default') return formatDiagnostic(diagnostic);
  const { severity, code, location, message, hint } = diagnostic;
  const file = field(location?.file ?? '<input>');
  const line = location?.line ?? 1;
  const column = location?.column ?? 1;
  if (report === 'single')
    return `${file}:${line}:${column}:${severity}:${field(code)}: ${field(message)}${hint ? ' Hint: ' + field(hint) : ''}`;
  return [
    'protocolVersion=1',
    'status=' + severity.toUpperCase(),
    'file=' + file,
    'lineNumber=' + line,
    'columnNumber=' + column,
    'code=' + field(code),
    'label=' + field(message),
    ...(hint ? ['hint=' + field(hint)] : []),
  ].join('\n');
}
