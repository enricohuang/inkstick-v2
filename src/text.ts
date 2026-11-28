import { definitionReceipt } from './text-definition-receipt.js';
import { rememberAuthoring } from './authoring-context.js';
import { selectsCreole } from './display-text.js';
import { preprocessText, preprocessTextAsync, type AsyncPreprocessOptions, type PreprocessOptions, type PreprocessResult } from './preprocess/index.js';
import { locatePreprocessed, readerSource, rootPreprocessed, usesPreprocessor } from './text-preprocessing.js';
import { splitStructuralPages } from './text-source-pages.js';
import { compileStructural, structuralFamily, type StructuralTextFamily } from './text-structural.js';
import { compileSequence } from './text-sequence.js';
import { compileTiming, timingFamily, timingHeader } from './text-timing.js';
import { outsidePageStyleBlocks } from './text-page-style.js';
import { outsideDocumentAnnotations } from './text-document-annotations.js';
import type { TextPageBorderSettings } from './text-page-border.js';
import { outsideReferenceBodies } from './text-sequence-reference.js';
import { compileWorkflow, workflowFamily } from './text-workflow.js';
import { extractSourceEnvelopes, locateSourceEnvelope } from './source-wrappers.js';
import { withSourceContext } from './diagnostics.js';
import { scopedReaderText, sourceLines, type TextCompilation } from './text-source.js';

export { sourceLines, sourceLocation, type SourceMap, type TextDiagramInput, type TextCompilation } from './text-source.js';
export const maxTextLength = 200_000;

type TextTransport = ReturnType<typeof extractSourceEnvelopes>;
type ReadyText = { ok: true; transport: TextTransport; lines: string[] };
type FailedText = Extract<TextCompilation, { ok: false }>;

function readSingleText(source: string, sourceName?: string): ReadyText | FailedText {
  if (source.length > maxTextLength) {
    return { ok: false, diagnostics: [{
      severity: 'error', code: 'text-size', path: '$', message: `Diagram text exceeds ${maxTextLength} characters.`,
    }] };
  }
  const transport = extractSourceEnvelopes(source, sourceName);
  if (transport.diagnostics.some(row => row.severity === 'error'))
    return { ok: false, diagnostics: transport.diagnostics };
  const lines = sourceLines(source);
  if (transport.documents.length > 1) return { ok: false, diagnostics: [
    ...transport.diagnostics, withSourceContext({
      severity: 'error', code: 'text-unsupported', path: '$',
      message: `This source contains ${transport.documents.length} independent UML documents.`,
      hint: 'Use compileDocumentSet/parseDocumentSet and document exports, or select one source envelope. CLI/MCP accept document sets automatically.',
      location: transport.documents[1]!.start,
    }, lines),
  ] };
  return { ok: true, transport, lines };
}

function lowerText(source: string, ready: ReadyText, outcome?: PreprocessResult, options?: AsyncPreprocessOptions): TextCompilation {
  const { transport, lines } = ready;
  const document = transport.documents[0]!;
  if (outcome) outcome = rootPreprocessed(outcome, source, options?.sourceName);
  if (outcome?.ok === false) return {
    ok: false, diagnostics: [...transport.diagnostics, ...outcome.diagnostics],
    ...(outcome.logs?.length && { logs: outcome.logs }),
    ...(document.definitionHeader !== undefined && outcome.partial && { preprocessed: outcome.partial }),
  };
  const expanded = outcome?.value;
  if (document.definitionHeader !== undefined && expanded) {
    const receipt = definitionReceipt(document.definitionHeader, document.start, expanded);
    rememberAuthoring(receipt.compilation.input, source, receipt.reader, 0, sourceLines(receipt.reader).length, undefined, document.scope);
    return { ...receipt.compilation, diagnostics: [...transport.diagnostics, ...receipt.compilation.diagnostics] };
  }
  const reader = expanded ? readerSource(expanded.source, options) : document.source;
  const split = splitStructuralPages(reader);
  if (split) {
    const diagnostic = 'error' in split ? split.error : {
      severity: 'error' as const, code: 'text-unsupported', path: '$',
      message: 'Structural newpage creates independent UML diagrams.',
      hint: 'Use compileDocumentSet/parseDocumentSet and renderDocuments. CLI/MCP collect structural pages automatically.',
      location: split.pages[1]!.start,
    };
    const rejected = { ok: false as const, diagnostics: [diagnostic] };
    const located = expanded ? locatePreprocessed(rejected, expanded, source, options?.sourceName)
      : locateSourceEnvelope(rejected, document, lines);
    return { ok: false, diagnostics: [...transport.diagnostics, ...located.diagnostics],
      ...(expanded?.logs.length && { logs: expanded.logs }),
    };
  }
  const compiled = compileTextBody(reader, undefined, undefined, options?.runtime?.timeZone);
  if (expanded) {
    const located = locatePreprocessed(compiled, expanded, source, options?.sourceName);
    const diagnostics = [...transport.diagnostics, ...expanded.diagnostics, ...located.diagnostics];
    if (!compiled.ok) return { ok: false, diagnostics, ...(expanded.logs.length && { logs: expanded.logs }) };
    rememberAuthoring(compiled.input, source, reader, 0, sourceLines(reader).length, undefined, document.scope);
    return { ...compiled, ...located, diagnostics, preprocessed: expanded };
  }
  if (compiled.ok) rememberAuthoring(compiled.input, source, document.source, document.lineOffset, lines.length, undefined, document.scope);
  if (!transport.wrapped) return compiled;
  const located = locateSourceEnvelope(compiled, document, lines);
  const diagnostics = [...transport.diagnostics, ...located.diagnostics];
  return compiled.ok ? { ...compiled, sourceMap: located.sourceMap, diagnostics } : { ok: false, diagnostics };
}

export function compileText(source: string, options?: PreprocessOptions): TextCompilation {
  const ready = readSingleText(source, options?.sourceName);
  if (!ready.ok) return ready;
  const { source: reader, lineOffset, definitionHeader } = ready.transport.documents[0]!;
  const expanded = definitionHeader !== undefined || usesPreprocessor(reader, options)
    ? preprocessText(scopedReaderText(reader, lineOffset, ready.lines.length), options) : undefined;
  return lowerText(source, ready, expanded, options);
}

export async function compileTextAsync(source: string, options?: AsyncPreprocessOptions): Promise<TextCompilation> {
  const ready = readSingleText(source, options?.sourceName);
  if (!ready.ok) return ready;
  const { source: reader, lineOffset, definitionHeader } = ready.transport.documents[0]!;
  const expanded = definitionHeader !== undefined || usesPreprocessor(reader, options)
    ? await preprocessTextAsync(scopedReaderText(reader, lineOffset, ready.lines.length), options) : undefined;
  return lowerText(source, ready, expanded, options);
}

/** Read one body after envelope transport has been resolved. */
export function compileTextBody(
  source: string, pageFamily?: StructuralTextFamily, borderSettings?: TextPageBorderSettings, timeZone?: string,
): TextCompilation {
  const lines = sourceLines(source);
  const detection = pageFamily ? lines : outsideReferenceBodies(outsidePageStyleBlocks(outsideDocumentAnnotations(lines)));
  const explicitTiming = !pageFamily && timingFamily(detection, timingHeader);
  const workflow = pageFamily || explicitTiming ? undefined : workflowFamily(detection);
  const family = pageFamily ?? (workflow || explicitTiming ? undefined : structuralFamily(detection));
  const result = family ? compileStructural(lines, family, Boolean(pageFamily), borderSettings)
    : workflow ? compileWorkflow(lines, workflow)
    : explicitTiming || timingFamily(detection) ? compileTiming(lines, timeZone)
    : compileSequence(lines);
  if (result.ok && selectsCreole(result.input)) result.input.textFormat = 'creole';
  return result;
}
