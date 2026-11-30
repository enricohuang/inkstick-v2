import { definitionReceipt } from './text-definition-receipt.js';
import { applySourceSvgOptions, readSourceSvgOptions } from './text-svg-options.js';
import { rememberAuthoring } from './authoring-context.js';
import { selectsCreole } from './display-text.js';
import { preprocessInSession, preprocessInSessionAsync, type AsyncPreprocessOptions, type PreprocessOptions, type PreprocessResult } from './preprocess/index.js';
import { locatePreprocessed, readerSource, rootPreprocessed, usesPreprocessor } from './text-preprocessing.js';
import { splitStructuralPages } from './text-source-pages.js';
import { compileStructural, structuralFamily, type StructuralTextFamily } from './text-structural.js';
import { compileSequence } from './text-sequence.js';
import { compileTiming, timingFamily, timingHeader } from './text-timing.js';
import { outsidePageStyleBlocks } from './text-page-style.js';
import { outsideDocumentAnnotations } from './text-document-annotations.js';
import type { TextPageBorderSettings } from './text-page-border.js';
import { compileWorkflow, workflowFamily } from './text-workflow.js';
import { locateSourceEnvelope } from './source-wrappers.js';
import { configuredSourceEnvelopes } from './text-configured-envelopes.js';
import { LibrarySession } from './preprocess/library-session.js';
import { DiagramError, withSourceContext } from './diagnostics.js';
import { captureSourceFonts } from './text-fonts.js';
import { captureSourceImages, resolveDiagramImages, type AsyncAuthoringOptions } from './image-resources.js';
import { scopedReaderText, sourceLines, type TextCompilation } from './text-source.js';
import { readSourceSprites } from './text-sprites.js';
import { compileEmojiCatalog } from './text-emoji.js';
import { compileOpenIconicCatalog } from './text-open-iconic.js';
import type { SequenceEventInput } from './model.js';

export { sourceLines, sourceLocation, type SourceMap, type TextDiagramInput, type TextCompilation } from './text-source.js';
export const maxTextLength = 200_000;

type TextTransport = ReturnType<typeof configuredSourceEnvelopes>;
type ReadyText = { ok: true; transport: TextTransport; lines: string[] };
type FailedText = Extract<TextCompilation, { ok: false }>;

function readSingleText(source: string, options?: AsyncPreprocessOptions): ReadyText | FailedText {
  if (source.length > maxTextLength) {
    return { ok: false, diagnostics: [{
      severity: 'error', code: 'text-size', path: '$', message: `Diagram text exceeds ${maxTextLength} characters.`,
    }] };
  }
  const transport = configuredSourceEnvelopes(source, options);
  if (transport.diagnostics.some(row => row.severity === 'error'))
    return { ok: false, diagnostics: transport.diagnostics };
  const lines = sourceLines(source);
  if (transport.documents.length > 1) {
    const location = transport.documents[1]!.start;
    const configuration = location.file && transport.configurations?.find(row => row.id === location.file);
    return { ok: false, diagnostics: [
      ...transport.diagnostics, withSourceContext({
        severity: 'error', code: 'text-unsupported', path: '$', location,
        message: `This source contains ${transport.documents.length} independent UML documents.`,
        hint: 'Use compileDocumentSet/parseDocumentSet and document exports, or select one source envelope. CLI/MCP accept document sets automatically.',
      }, configuration ? sourceLines(configuration.source) : lines),
    ] };
  }
  return { ok: true, transport, lines };
}

function lowerText(source: string, ready: ReadyText, outcome?: PreprocessResult, options?: AsyncPreprocessOptions): TextCompilation {
  const { transport, lines } = ready;
  const document = transport.documents[0]!;
  if (outcome) outcome = rootPreprocessed(outcome, source, options?.sourceName);
  if (outcome?.ok === false) return {
    ok: false, diagnostics: [...transport.diagnostics, ...outcome.diagnostics],
    ...(outcome.logs?.length && { logs: outcome.logs }),
    ...(outcome.partial && { preprocessed: outcome.partial }),
  };
  const expanded = outcome?.value;
  if (document.definitionHeader !== undefined && expanded) {
    const receipt = definitionReceipt(document.definitionHeader, document.start, expanded);
    rememberAuthoring(receipt.compilation.input, source, receipt.reader, 0, sourceLines(receipt.reader).length, undefined, document.scope);
    return captureSourceFonts({ ...receipt.compilation, diagnostics: [...transport.diagnostics, ...receipt.compilation.diagnostics] }, options?.fonts);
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
  const compiled = captureSourceFonts(compileTextBody(reader, undefined, undefined, options?.runtime), options?.fonts);
  if (expanded) {
    const located = locatePreprocessed(compiled, expanded, source, options?.sourceName);
    const diagnostics = [...transport.diagnostics, ...expanded.diagnostics, ...located.diagnostics];
    if (!compiled.ok) return {
      ok: false, diagnostics, ...(expanded.logs.length && { logs: expanded.logs }),
      ...(compiled.sourceMap && { sourceMap: located.sourceMap }),
    };
    const svg = readSourceSvgOptions(expanded);
    if (svg && 'diagnostic' in svg) return { ok: false, diagnostics: [...diagnostics, svg.diagnostic],
      ...(expanded.logs.length && { logs: expanded.logs }) };
    if (svg) applySourceSvgOptions(compiled.input, located.sourceMap, svg);
    rememberAuthoring(compiled.input, source, reader, 0, sourceLines(reader).length, undefined, document.scope);
    return { ...compiled, ...located, diagnostics, preprocessed: expanded };
  }
  if (compiled.ok) rememberAuthoring(compiled.input, source, document.source, document.lineOffset, lines.length, undefined, document.scope);
  if (!transport.wrapped) return compiled;
  const located = locateSourceEnvelope(compiled, document, lines);
  const diagnostics = [...transport.diagnostics, ...located.diagnostics];
  return compiled.ok || compiled.sourceMap ? { ...compiled, sourceMap: located.sourceMap, diagnostics } : { ok: false, diagnostics };
}

export function compileText(source: string, options?: PreprocessOptions): TextCompilation {
  const ready = readSingleText(source, options);
  if (!ready.ok) return ready;
  const { source: reader, lineOffset, definitionHeader, readerRows } = ready.transport.documents[0]!;
  if (definitionHeader === undefined && !usesPreprocessor(reader, options))
    return captureSourceImages(lowerText(source, ready, undefined, options), source, options);
  const input = readerRows ? source : scopedReaderText(reader, lineOffset, ready.lines.length);
  const settings = { ...options, configurations: ready.transport.configurations };
  const libraries = new LibrarySession();
  const expanded = preprocessInSession(input, settings, libraries, readerRows);
  return captureSourceImages(lowerText(source, ready, expanded, settings), source, settings, libraries);
}

export async function compileTextAsync(source: string, options?: AsyncAuthoringOptions): Promise<TextCompilation> {
  const synchronous = options && { ...options, image: undefined };
  const ready = readSingleText(source, synchronous);
  if (!ready.ok) return ready;
  const { source: reader, lineOffset, definitionHeader, readerRows } = ready.transport.documents[0]!;
  const settings = { ...synchronous, configurations: ready.transport.configurations };
  const libraries = new LibrarySession();
  const expanded = definitionHeader !== undefined || usesPreprocessor(reader, synchronous)
    ? await preprocessInSessionAsync(readerRows ? source : scopedReaderText(reader, lineOffset, ready.lines.length),
      settings, libraries, readerRows)
    : undefined;
  // An explicit async loader takes part in the archive search after
  // an owning member and before the imported fallback libraries.
  const compiled = captureSourceImages(lowerText(source, ready, expanded, settings), source, settings,
    libraries, options?.image !== undefined);
  if (!compiled.ok || !options?.image) return compiled;
  // The source has already been expanded, including any includes and log
  // statements. Resolve images directly against that retained source map.
  const { preprocessed, sourceMap } = compiled;
  try {
    const input = await resolveDiagramImages(compiled.input, options.image, { ...settings, sourceMap, sources: preprocessed?.sources });
    return { ...compiled, input };
  } catch (error) {
    if (!(error instanceof DiagramError)) throw error;
    return { ok: false, sourceMap, diagnostics: [...compiled.diagnostics, ...error.diagnostics],
      ...(preprocessed?.logs.length && { logs: preprocessed.logs }) };
  }
}

/** Read one body after envelope transport has been resolved. */
export function compileTextBody(
  source: string, pageFamily?: StructuralTextFamily, borderSettings?: TextPageBorderSettings,
  runtime?: AsyncPreprocessOptions['runtime'],
): TextCompilation {
  const authored = sourceLines(source);
  const resources = readSourceSprites(authored);
  if (resources && 'diagnostic' in resources) return { ok: false, diagnostics: [withSourceContext(resources.diagnostic, authored)] };
  const lines = resources?.lines ?? authored;
  const detection = pageFamily ? lines : outsidePageStyleBlocks(outsideDocumentAnnotations(lines));
  const explicitTiming = !pageFamily && timingFamily(detection, timingHeader);
  const workflow = pageFamily || explicitTiming ? undefined : workflowFamily(detection);
  const family = pageFamily ?? (workflow || explicitTiming ? undefined : structuralFamily(detection));
  const result = compileOpenIconicCatalog(lines) ?? compileEmojiCatalog(lines) ?? (family ? compileStructural(lines, family, Boolean(pageFamily), borderSettings)
    : workflow ? compileWorkflow(lines, workflow)
    : explicitTiming || timingFamily(detection) ? compileTiming(lines, runtime?.timeZone)
    : compileSequence(lines));
  if (result.ok && resources) {
    result.input.sprites = resources.sprites;
    Object.assign(result.sourceMap, resources.sourceMap);
    result.diagnostics.unshift(...resources.diagnostics);
  }
  if (result.ok && selectsCreole(result.input)) result.input.textFormat = 'creole';
  if (result.ok && result.input.type === 'sequence' && runtime?.locale !== undefined
    && (result.input.numbering || hasNumberingControl(result.input.events))) {
    result.input.numberingFormat = { locale: runtime.locale };
  }
  return result;
}

function hasNumberingControl(events: readonly SequenceEventInput[]): boolean {
  return events.some(event => event.type === 'numbering'
    || (event.type === 'group' && hasNumberingControl(event.events))
    || (event.type === 'fragment' && event.operands.some(operand => hasNumberingControl(operand.events))));
}
