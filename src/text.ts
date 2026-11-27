import { compileStructural, structuralFamily } from './text-structural.js';
import { compileSequence } from './text-sequence.js';
import { compileFlowchart, hasFlowchartHeader } from './text-workflow.js';
import { sourceLines, type TextCompilation } from './text-source.js';

export { sourceLines, sourceLocation, type SourceMap, type TextDiagramInput, type TextCompilation } from './text-source.js';
export const maxTextLength = 200_000;

export function compileText(source: string): TextCompilation {
  if (source.length > maxTextLength) {
    return { ok: false, diagnostics: [{
      severity: 'error', code: 'text-size', path: '$', message: `Diagram text exceeds ${maxTextLength} characters.`,
    }] };
  }
  const lines = sourceLines(source);
  if (hasFlowchartHeader(lines)) return compileFlowchart(lines);
  const family = structuralFamily(lines);
  return family ? compileStructural(lines, family) : compileSequence(lines);
}
