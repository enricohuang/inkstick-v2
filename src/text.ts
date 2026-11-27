import { compileStructural, structuralFamily } from './text-structural.js';
import { compileSequence } from './text-sequence.js';
import { compileWorkflow, workflowFamily } from './text-workflow.js';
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
  const workflow = workflowFamily(lines);
  if (workflow) return compileWorkflow(lines, workflow);
  const family = structuralFamily(lines);
  return family ? compileStructural(lines, family) : compileSequence(lines);
}
