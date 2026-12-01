import { compileLegacyWorkflow, legacyWorkflowFamily } from './text-legacy-workflow.js';
import { outsideGraphNoteBodies } from './text-graph-notes.js';
import { sourceCatalogCommand } from './text-catalog-statements.js';
import { layoutDirectiveOnly } from './text-layout-engine.js';
import { definitionReceipt } from './text-definition-receipt.js';
import { applySourceHandwrittenOptions } from './text-handwritten.js';
import { applySourceSvgOptions, readSourceSvgOptions } from './text-svg-options.js';
import { captureLayoutSource, captureSequencePlacementSources, rememberAuthoring } from './authoring-context.js';
import { locateDisplayDiagnostic, selectsCreole } from './display-text.js';
import { preprocessInSession, preprocessInSessionAsync, type AsyncPreprocessOptions, type PreprocessOptions, type PreprocessResult } from './preprocess/index.js';
import { locatePreprocessed, readerSource, rootPreprocessed, usesPreprocessor } from './text-preprocessing.js';
import { splitStructuralPages } from './text-source-pages.js';
import { compileStructural, structuralFamily, type StructuralTextFamily } from './text-structural.js';
import { compileSequence } from './text-sequence.js';
import { compileTiming, timingFamily, timingHeader } from './text-timing.js';
import { isPageStyleDirective, outsidePageStyleBlocks, TextPageStyles } from './text-page-style.js';
import { outsideDocumentAnnotations } from './text-document-annotations.js';
import type { TextPageBorderSettings } from './text-page-border.js';
import { compileWorkflow, workflowFamily } from './text-workflow.js';
import { locateSourceEnvelope } from './source-wrappers.js';
import { configuredSourceEnvelopes } from './text-configured-envelopes.js';
import { LibrarySession } from './preprocess/library-session.js';
import { DiagramError, sourceSpanLocation, withSourceContext } from './diagnostics.js';
import { captureSourceFonts } from './text-fonts.js';
import { captureSourceImages, resolveDiagramImages, type AsyncAuthoringOptions } from './image-resources.js';
import { reorderIndexedLocations, scopedReaderText, sourceLines, sourceLocation, type SourceMap, type TextCompilation } from './text-source.js';
import { readSourceSprites } from './text-sprites.js';
import { compileEmojiCatalog } from './text-emoji.js';
import { compileOpenIconicCatalog } from './text-open-iconic.js';
import { compileResourceCatalog } from './text-resource-catalog.js';
import type { SourceCatalog } from './preprocess/catalog.js';
import type { SequenceEventInput, Subdiagrams } from './model.js';
import type { Fonts } from './fonts.js';
import { validateModel } from './validate.js';
import { extractSubdiagrams, mapSubdiagramCompilation } from './text-subdiagrams.js';
import { subdiagramLimits } from './subdiagrams.js';
import { readGraphvizCheck } from './text-graphviz-check.js';

export { sourceLines, sourceLocation };
export type { SourceMap, TextDiagramInput, TextCompilation } from './text-source.js';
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
  const compiled = captureSourceFonts(compileTextBody(reader, undefined, undefined, options?.runtime, options?.fonts, options?.catalog), options?.fonts);
  if (expanded) {
    const located = locatePreprocessed(compiled, expanded, source, options?.sourceName);
    const diagnostics = [...transport.diagnostics, ...expanded.diagnostics, ...located.diagnostics];
    if (!compiled.ok) return {
      ok: false, diagnostics, ...(expanded.logs.length && { logs: expanded.logs }),
      ...(compiled.sourceMap && { sourceMap: located.sourceMap }),
    };
    const liveReport = 'nodes' in compiled.input && compiled.input.diagnosticView;
    if (liveReport) for (const row of expanded.svgOptionDirectives ?? []) {
      const location = sourceSpanLocation(row.origins, 0) ?? row.location;
      diagnostics.push({ severity: 'warning', code: 'text-diagnostic-noop', path: 'diagnosticView', location,
        message: 'Standalone testdot ignores this presentation option.', hint: 'Use canonical JSON to style the report.' });
    }
    const svg = liveReport ? undefined : readSourceSvgOptions(expanded);
    if (svg && 'diagnostic' in svg) return { ok: false, diagnostics: [...diagnostics, svg.diagnostic],
      ...(expanded.logs.length && { logs: expanded.logs }) };
    if (svg) applySourceSvgOptions(compiled.input, located.sourceMap, svg);
    diagnostics.push(...applySourceHandwrittenOptions(compiled.input, located.sourceMap, expanded));
    rememberAuthoring(compiled.input, source, reader, 0, sourceLines(reader).length, undefined, document.scope, undefined,
      captureLayoutSource(located.sourceMap, lines, file => expanded.sources[file]),
      compiled.input.type === 'sequence' ? captureSequencePlacementSources(located.sourceMap, lines, file => expanded.sources[file]) : undefined);
    return { ...compiled, ...located, diagnostics, preprocessed: expanded };
  }
  const located = transport.wrapped ? locateSourceEnvelope(compiled, document, lines) : undefined;
  if (compiled.ok) rememberAuthoring(compiled.input, source, document.source, document.lineOffset, lines.length, undefined,
    document.scope, undefined, captureLayoutSource(located?.sourceMap ?? compiled.sourceMap, lines),
    compiled.input.type === 'sequence' ? captureSequencePlacementSources(located?.sourceMap ?? compiled.sourceMap, lines) : undefined);
  if (!located) return compiled;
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
  const expanded = preprocessInSession(input, settings, libraries, readerRows,
    definitionHeader === undefined ? sourceConstructor(settings) : undefined);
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
      settings, libraries, readerRows, definitionHeader === undefined ? sourceConstructor(settings) : undefined)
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
  runtime?: AsyncPreprocessOptions['runtime'], fonts?: Readonly<Fonts>, catalog?: SourceCatalog,
): TextCompilation {
  return compileChildTree(source, { count: 1, runtime, fonts, catalog }, 0, pageFamily, borderSettings);
}

export function sourceConstructor(options: AsyncPreprocessOptions): (source: string) => number {
  return source => {
    const compiled = compileTextBody(readerSource(source, options), undefined, undefined, options.runtime, options.fonts, options.catalog);
    let first = Infinity;
    for (const [path, location] of Object.entries(compiled.sourceMap ?? {})) {
      if (/^(?:nodes|edges|participants|tracks|events)\.\d+(?:\.|$)/.test(path)) first = Math.min(first, location.line);
    }
    return first;
  };
}

interface ChildTreeContext { count: number; runtime?: AsyncPreprocessOptions['runtime']; fonts?: Readonly<Fonts>; catalog?: SourceCatalog }

function compileChildTree(
  source: string, context: ChildTreeContext, depth: number,
  pageFamily?: StructuralTextFamily, borderSettings?: TextPageBorderSettings,
): TextCompilation {
  const extracted = extractSubdiagrams(source, depth);
  if ('error' in extracted) return { ok: false, diagnostics: [withSourceContext(extracted.error, sourceLines(source))] };
  const parent = compileFamilyBody(extracted.source, pageFamily, borderSettings, context.runtime, context.catalog, context.fonts);
  if (!extracted.children.length) return parent;
  const lines = sourceLines(source);
  const located = mapSubdiagramCompilation(parent, extracted.map, lines);
  if (!located.ok) return located;
  const children: Subdiagrams = Object.create(null);
  for (const child of extracted.children) {
    if (++context.count > subdiagramLimits.diagrams) return { ok: false, sourceMap: located.sourceMap,
      diagnostics: [...located.diagnostics, withSourceContext({ severity: 'error', code: 'text-unsupported', path: '$',
        location: child.opening, message: 'A diagram tree is limited to 64 diagrams, including its root.',
        hint: 'Split the source into multiple documents or remove some embedded children.' }, lines)] };
    // This reader sees the once-expanded child source. It has its own
    // family, styles and model scope, with the caller's font snapshots.
    const parsed = captureSourceFonts(compileChildTree(child.source, context, depth + 1), context.fonts);
    let model;
    if (parsed.ok) {
      const validated = validateModel(parsed.input);
      for (const issue of validated.diagnostics) {
        // The resolver sees the final physical source map after lowering.
        // Report unavailable images only once that pass has finished.
        if (issue.code === 'rich-image-missing') continue;
        const at = locateDisplayDiagnostic(issue, parsed.sourceMap);
        parsed.diagnostics.push({ ...at, location: at.location ?? sourceLocation(parsed.sourceMap, at.path) });
      }
      model = validated.diagram;
    }
    const mapped = mapSubdiagramCompilation(parsed, child.map, lines, child);
    const prefix = `subdiagrams.${child.id}.diagram`;
    located.sourceMap[prefix] = child.opening;
    for (const [path, location] of Object.entries(mapped.sourceMap ?? {}))
      located.sourceMap[path === '$' ? prefix : `${prefix}.${path}`] = location;
    located.diagnostics.push(...mapped.diagnostics);
    if (model) children[child.id] = { diagram: model };
  }
  if (located.diagnostics.some(issue => issue.severity === 'error'))
    return { ok: false, sourceMap: located.sourceMap, diagnostics: located.diagnostics };
  located.input.subdiagrams = children;
  return located;
}

function compileFamilyBody(
  source: string, pageFamily?: StructuralTextFamily, borderSettings?: TextPageBorderSettings,
  runtime?: AsyncPreprocessOptions['runtime'], catalog?: SourceCatalog, fonts?: Readonly<Fonts>,
): TextCompilation {
  const authored = sourceLines(source);
  const report = readGraphvizCheck(authored);
  if (report) return report;
  const resources = readSourceSprites(authored);
  if (resources && 'diagnostic' in resources) return { ok: false, diagnostics: [withSourceContext(resources.diagnostic, authored)] };
  const lines = resources?.lines ?? authored;
  const detection = pageFamily ? lines : outsidePageStyleBlocks(outsideDocumentAnnotations(outsideGraphNoteBodies(lines)));
  const explicitTiming = !pageFamily && timingFamily(detection, timingHeader);
  const legacy = pageFamily || explicitTiming ? undefined : legacyWorkflowFamily(detection, lines);
  const workflow = pageFamily || explicitTiming || legacy ? undefined : workflowFamily(detection);
  const engineOnly = !workflow && !legacy && !explicitTiming && layoutDirectiveOnly(detection);
  const family = pageFamily ?? (workflow || legacy || explicitTiming ? undefined : structuralFamily(detection) ?? (engineOnly ? 'class' : undefined));
  const result = compileStandaloneCatalog(lines, { catalog, fonts, sprites: resources?.sprites }) ?? (family ? compileStructural(lines, family, Boolean(pageFamily) || engineOnly, borderSettings)
    : legacy ? compileLegacyWorkflow(lines, legacy)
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

/** PlantUML Creole “Emoji” and “OpenIconic” specimen commands can share
 * their document with Skinparam commands. The standalone compiler sees
 * only the document command. Its existing specimen blocks remain rich,
 * and any generated migration notices go before them in the document.
 * https://plantuml.com/creole
 * https://plantuml.com/skinparam */
function compileStandaloneCatalog(lines: readonly string[], resources: Parameters<typeof compileResourceCatalog>[1]): TextCompilation | undefined {
  if (!lines.some(line => sourceCatalogCommand.test(line.trimStart()))) return;
  const commands = outsidePageStyleBlocks(lines).map(line => isPageStyleDirective(line.trim()) ? '' : line);
  const result = compileResourceCatalog(commands, resources) ?? compileOpenIconicCatalog(commands) ?? compileEmojiCatalog(commands);
  if (!result?.ok || lines.every((line, index) => line === commands[index])) return result;

  const styleMap: SourceMap = {};
  const pageStyles = new TextPageStyles(lines, styleMap, { sequence: true });
  for (let index = 0; index < lines.length && !pageStyles.error; index++) {
    const raw = lines[index]!;
    if (raw === commands[index]) continue;
    const text = raw.trim();
    const location = { line: index + 1, column: raw.length - raw.trimStart().length + 1 };
    const end = pageStyles.readBlock(index, location);
    if (end !== undefined) index = end;
    else if (!pageStyles.readTheme(text, location)) pageStyles.read(text, location);
  }
  // Style finalization also inspects the document's active caption roles.
  // Preserve any earlier lexical or numeric failure before that pass.
  const fields = pageStyles.error ? undefined : pageStyles.finish(result.sourceStyleFamily, result.input);
  if (pageStyles.error) return { ok: false, sourceMap: styleMap, diagnostics: [...pageStyles.diagnostics, pageStyles.error] };
  const { notices, ...style } = fields!;

  Object.assign(result.input, style);
  if (notices?.length) {
    const specimens = result.input.notices ?? [];
    const order = Array.from({ length: notices.length + specimens.length }, (_, index) => index - notices.length);
    reorderIndexedLocations(result.sourceMap, 'notices', order);
    result.input.notices = [...notices, ...specimens];
  }
  Object.assign(result.sourceMap, styleMap);
  result.diagnostics.unshift(...pageStyles.diagnostics);
  return result;
}

function hasNumberingControl(events: readonly SequenceEventInput[]): boolean {
  return events.some(event => event.type === 'numbering'
    || (event.type === 'group' && hasNumberingControl(event.events))
    || (event.type === 'fragment' && event.operands.some(operand => hasNumberingControl(operand.events))));
}
