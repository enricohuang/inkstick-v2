export interface Diagnostic {
  severity: 'error' | 'warning';
  code: string;
  path: string;
  message: string;
  hint?: string;
}

export function formatDiagnostic(diagnostic: Diagnostic): string {
  const { severity, path, message, hint } = diagnostic;
  const header = `${severity}: ${path}: ${message}`;
  return hint ? `${header}\nHint: ${hint}` : header;
}

export class DiagramError extends Error {
  constructor(public diagnostics: Diagnostic[]) {
    super(diagnostics.filter(diagnostic => diagnostic.severity === 'error').map(formatDiagnostic).join('\n'));
    this.name = 'DiagramError';
  }
}
