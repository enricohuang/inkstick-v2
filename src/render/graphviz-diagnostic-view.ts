import { DiagramError, type Diagnostic } from '../diagnostics.js';
import type { Diagram, GraphDiagram } from '../model.js';
import { checkBundledGraphviz } from './bundled-graphviz.js';
import { checkGraphviz, graphvizProcessOptions, type GraphvizProcessOptions } from './graphviz-process.js';

type CheckedRuntime = Awaited<ReturnType<typeof checkGraphviz>> | Awaited<ReturnType<typeof checkBundledGraphviz>>;

export interface GraphvizDiagnosticReport {
  version: 1;
  kind: 'graphviz';
  ok: boolean;
  requested: { kind: 'wasm' | 'process'; executable?: string };
  runtime?: CheckedRuntime;
  diagnostics: Diagnostic[];
}

export function hasGraphvizDiagnosticView(diagram: Diagram): diagram is GraphDiagram & { diagnosticView: { kind: 'graphviz' } } {
  return 'nodes' in diagram && diagram.diagnosticView?.kind === 'graphviz';
}

// XML 1.0 (Fifth Edition) §2.2 restricts XML characters. Keep the host
// diagnostic bounded and readable even when its process prints controls.
// https://www.w3.org/TR/xml/#charsets
const safeMessage = (value: string): string => Array.from(value.replace(
  /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\ufffd-\uffff\ud800-\udfff]/gu, '?',
)).slice(0, 2000).join('');

/** PlantUML “Testing” describes a live installation view. Verify a
 * working layout plugin as well as the version. Local executable
 * selection belongs to application options outside the model.
 * https://plantuml.com/graphviz-dot
 * https://graphviz.org/doc/info/command.html */
export async function graphvizDiagnosticReport(options?: GraphvizProcessOptions): Promise<GraphvizDiagnosticReport> {
  const host = options === undefined ? undefined : graphvizProcessOptions(options);
  const requested: GraphvizDiagnosticReport['requested'] = host
    ? { kind: 'process', executable: safeMessage(host.executable) } : { kind: 'wasm' };
  const path = 'diagnosticView';
  try {
    const checked = host ? await checkGraphviz(host) : await checkBundledGraphviz();
    const runtime = { ...checked, version: safeMessage(checked.version) };
    const diagnostics: Diagnostic[] = 'fallback' in runtime && runtime.fallback ? [{
      severity: 'warning', code: 'graphviz-fallback', path,
      message: `The requested Graphviz program is unavailable; the check used ${runtime.kind === 'process' ? safeMessage(runtime.executable) : 'bundled Graphviz'}.`,
      hint: 'Inspect the reported runtime, or require the requested program with fallback: error / --strict-graphviz.',
    }] : [];
    return { version: 1, kind: 'graphviz', ok: true, requested, runtime, diagnostics };
  } catch (error) {
    const diagnostics: Diagnostic[] = error instanceof DiagramError ? error.diagnostics.map(row => ({
      ...row, path, message: safeMessage(row.message), ...(row.hint && { hint: safeMessage(row.hint) }),
    })) : [{
      severity: 'error', code: 'graphviz-check', path, message: safeMessage(error instanceof Error ? error.message : String(error)),
      hint: 'Run check-graphviz to inspect the local installation or the bundled runtime.',
    }];
    return { version: 1, kind: 'graphviz', ok: false, requested, diagnostics };
  }
}

/** The live report is a measured document notice. Its plain-text
 * content is inert, and the view has no synthetic UML elements. */
export function graphvizDiagnosticPresentation(diagram: GraphDiagram, report: GraphvizDiagnosticReport): GraphDiagram {
  const { runtime, requested } = report;
  const lines = [
    `Status: ${report.ok ? 'PASS' : 'FAIL'}`,
    `Requested: ${requested.kind === 'wasm' ? 'bundled Graphviz' : requested.executable}`,
    ...(runtime ? [
      `Runtime: ${runtime.kind === 'process' ? runtime.executable : 'bundled WebAssembly'}`,
      `Version: ${runtime.version}`, 'Measured-box layout: OK',
    ] : []),
    ...report.diagnostics.flatMap(row => [row.message, ...(row.hint ? [`Hint: ${row.hint}`] : [])]),
  ];
  return {
    ...diagram, title: diagram.title || 'Graphviz installation',
    description: diagram.description || `Graphviz installation check ${report.ok ? 'passed' : 'failed'}.`,
    notices: [{ text: lines.map(safeMessage).join('\n'), textFormat: 'plain', alignment: 'left',
      style: { color: report.ok ? 'green' : 'red', fill: 'none', text: { font: 'mono', size: 14, wrapWidth: 640 } } }, ...diagram.notices ?? []],
  };
}
