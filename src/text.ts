import { compileClass } from './text-class.js';
import { compileSequence } from './text-sequence.js';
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
  const graph = lines.some(raw => {
    const line = raw.trim();
    return /^(?:(?:abstract\s+)?class\b|diagram\s+)/i.test(line) || /^[\w-]+\s+(?:-{1,2}\|>|<\|-{1,2})\s+/.test(line);
  });
  return graph ? compileClass(lines) : compileSequence(lines);
}
