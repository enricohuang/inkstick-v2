import { compileStructural, structuralFamily } from './text-structural.js';
import { compileSequence } from './text-sequence.js';
import { compileWorkflow, workflowFamily } from './text-workflow.js';
import { extractSourceEnvelopes, locateSourceEnvelope } from './source-wrappers.js';
import { withSourceContext } from './diagnostics.js';
import { sourceLines, type TextCompilation } from './text-source.js';

export { sourceLines, sourceLocation, type SourceMap, type TextDiagramInput, type TextCompilation } from './text-source.js';
export const maxTextLength = 200_000;

export function compileText(source: string): TextCompilation {
  if (source.length > maxTextLength) {
    return { ok: false, diagnostics: [{
      severity: 'error', code: 'text-size', path: '$', message: `Diagram text exceeds ${maxTextLength} characters.`,
    }] };
  }
  const transport = extractSourceEnvelopes(source);
  if (transport.diagnostics.some(row => row.severity === 'error'))
    return { ok: false, diagnostics: transport.diagnostics };
  if (!transport.wrapped) return compileTextBody(source);
  const lines = sourceLines(source);
  if (transport.documents.length > 1) return { ok: false, diagnostics: [
    ...transport.diagnostics, withSourceContext({
      severity: 'error', code: 'text-unsupported', path: '$',
      message: `This source contains ${transport.documents.length} independent UML documents.`,
      hint: 'Use compileDocumentSet/parseDocumentSet and document exports, or select one source envelope. CLI/MCP accept document sets automatically.',
      location: transport.documents[1]!.start,
    }, lines),
  ] };
  const document = transport.documents[0]!;
  const compiled = compileTextBody(document.source);
  const located = locateSourceEnvelope(compiled, document, lines);
  const diagnostics = [...transport.diagnostics, ...located.diagnostics];
  return compiled.ok ? { ...compiled, sourceMap: located.sourceMap, diagnostics } : { ok: false, diagnostics };
}

/** Read one body after envelope transport has been resolved. */
export function compileTextBody(source: string): TextCompilation {
  const lines = sourceLines(source);
  const workflow = workflowFamily(lines);
  if (workflow) return compileWorkflow(lines, workflow);
  const family = structuralFamily(lines);
  return family ? compileStructural(lines, family) : compileSequence(lines);
}
