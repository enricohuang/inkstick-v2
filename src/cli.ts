#!/usr/bin/env node
import { createReadStream } from 'node:fs';
import { readFile, mkdir, stat, writeFile, chmod } from 'node:fs/promises';
import { basename, dirname, extname, isAbsolute, relative, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { z } from 'zod';
import {
  DiagramError, DirectionSchema, SemanticDataError, editNativeProfiles, formatDiagnostic,
  authorNativeUmlRequest, getNativeUmlAuthoringCapabilities, getNativeProfileCapabilities, getNativeActivityViewCapabilities, getNativeClassViewCapabilities, getNativeSequenceViewCapabilities, getNativeStateViewCapabilities, getNativeStaticValidationCapabilities, getNativeStructuralUmlDiCapabilities, getNativeTimingViewCapabilities, inspectNativeDocument, parseNativeProfileDisplay,
  prepareNativeSemanticViewArtifacts, prepareNativeStaticValidationArtifacts, render, rendererNames, validate,
  getEclipseUml2XmiCapabilities, getNativeXmiIdentityCapabilities, umlDiagramXmiProfileCapabilities,
  exportScxmlDocuments, exportXmiDocuments, isDocumentSetInput, iterateDocumentExports,
  planDocumentExports, validateDocumentSet, defaultUmlVersion, supportedUmlVersions, umlProfiles,
  type DocumentExportOptions, type NativeStaticValidationOptions, type SourceLog,
} from './index.js';
import { DiagramThemeSchema, diagramThemeNames, diagramTypes } from './model.js';
import { notation } from './registry.js';
import { diagramJsonSchema } from './schema-discovery.js';
import { hasCliModuleSuffix, selectCliIncludes, selectCliInputs } from './cli-input-selection.js';
import { cliJobLimit, orderedCliJobs } from './cli-jobs.js';
import { CliRunStatistics } from './cli-run-statistics.js';
import { readCliPipeSource } from './cli-pipe-source.js';
import { cliDiagnostic, selectCliReport } from './cli-reports.js';
import type { Diagnostic } from './diagnostics.js';
import { parseNativeSequenceIdentity } from './semantic/sequence-workspace.js';
import { parseNativeStateIdentity } from './semantic/state-workspace.js';
import { parseNativeActivityIdentity } from './semantic/project-activity.js';
import { publishNativeArtifactBundle } from './cli-native-output.js';
import { parseNativeStructuralUmlDiOptions } from './semantic/structural-umldi.js';
import { NativeValidationWorkLimitError } from './semantic/validation-work.js';
import { parseNativeXmiIdentityOptions } from './semantic/xmi-identities.js';
import { readSemanticJson } from './semantic/resources.js';
import {
  parseSemanticXmiExtensions, prepareSemanticXmiExportArtifacts, prepareSemanticXmiImportArtifacts,
  selectSemanticXmiProfile, semanticXmiProfiles,
} from './semantic/semantic-xmi-artifacts.js';
import { exportXmi, xmiDialects } from './export/xmi.js';
import { exportScxml, scxmlProfiles } from './export/scxml.js';
import { exportHtmlDocuments } from './export/html-documents.js';
import { hasAutomaticVisualPages } from './render/document-exports.js';
import { drawingExportOptions, encodeSvgExport, exportExtension, exportFormats, isSvgExportFormat, isTextExportFormat } from './render/export-format.js';
import { describeLayoutTrace, type LayoutTrace } from './render/layout-trace.js';
import { writeRenderArtifact } from './cli-render-output.js';
import { iterateTextDocumentExports, renderText } from './render/text-export.js';
import { checkMetadataSize, decodeMetadataUtf8, ImageMetadataError, imageMetadataDiagnostic, maxMetadataBytes } from './image-errors.js';
import { decodePlantUmlSource, encodePlantUmlSource, plantUmlSourceEncodings, type PlantUmlSourceEncoding } from './source-codecs.js';
import { createSourceDecoder, SourceDecodingError, type SourceDecoder } from './source-decoding.js';
import { createFileSourceCatalog } from './preprocess/catalog-files.js';
import { extractLibrarySources } from './cli-source-library.js';
import { obfuscate } from './obfuscation.js';
import { checkSmetana } from './render/smetana-runtime.js';
import { checkBundledGraphviz } from './render/bundled-graphviz.js';
import { checkGraphviz } from './render/graphviz-process.js';
import { graphvizHostOptions } from './graphviz-host-options.js';
import { smetanaHostOptions } from './smetana-host-options.js';
import { cliSourceDefaults } from './cli-source-defaults.js';
import { sourceKeywords, sourceLanguage } from './source-language.js';
import { imageToSprite, spriteSource } from './sprite-encoding.js';

import { extractDiagramMetadata, maxImageBytes, metadataSource } from './image-metadata.js';

import { createFileIncludeResolver } from './preprocess/files.js';
import { createFileImageResolver, createWebImageResolver } from './image-resolvers.js';
import type { AsyncAuthoringOptions } from './image-resources.js';
import { createWebIncludeResolver } from './preprocess/web.js';
import { createFileLibraryResolver, createWebLibraryResolver } from './preprocess/library-resolvers.js';
import { preprocessTextAsync, includeBehaviors, type AsyncPreprocessOptions, type IncludeSource } from './preprocess/index.js';
import { usesPreprocessor } from './text-preprocessing.js';
import { configurationLimits } from './preprocess/configurations.js';
import { validateAutomaticTextAsync } from './text-auto.js';
import { renderFreshFiles } from './cli-source-freshness.js';
import { braillePngOption } from './render/png-presentation.js';
import { replaceAuthoringSource, transferAuthoring } from './authoring-context.js';
import { fontFamily, FontNameSchema, FontsSchema, maxFontFaceBytes, maxFontRegistryBytes, type FontFamily, type Fonts } from './fonts.js';

const usage = `Inkstick — declarative UML diagrams

  inkstick validate <files|directories|patterns...|-> [--exclude PATTERN] [--recursive] [--json]
  inkstick preprocess <file.ink|file.puml|-> [-o expanded.ink] [--json]
    render --format preproc, render --preproc and render -preproc select this operation.
    Text inputs accept repeatable --include-path DIR and --include-behavior documented|plantuml-1.2026.8.
    Use !import to add local or HTTP ZIP/JAR source libraries.
    Repeat --theme-path DIR or --stdlib-path DIR to supply installed source catalogs.
    Use --source-theme NAME for an initial source theme in each text document.
    Use repeatable -I PATH or --include PATH to prepend files or * / ** patterns before configurations.
    Use repeatable --config PATH (or -config PATH) for ordered source configurations.
    Use -PKEY=VALUE for pragma defaults or -SKEY=VALUE for locked skin settings.
    Use --charset NAME (or -charset NAME) to decode local source, defaults and includes (default UTF-8).
    Use repeatable --font NAME=PATH to capture local TTF or OTF faces for text.
    Use --time-zone NAME for preprocessing and Timing dates (default UTC).
    Use --locale NAME for preprocessing dates and Sequence numbers.
    Use --now MILLISECONDS to set the preprocessing clock.
    Use --random-seed NUMBER to set the preprocessing random stream (default 23).
    Supply repeatable --env NAME=VALUE entries and --runtime-version VERSION for text expansion.
    Use -DNAME=VALUE for an initial string and --verbose to print memory receipts.
  inkstick extract <file.svg|file.png|file.excalidraw> [-o source.ink] [--expanded|--model|--json]
  inkstick encode <file|-> [--encoding deflate|zlib|hex] [-o token.txt] [--json]
  inkstick decode <TOKEN|-> [-o source.ink] [--json]
  inkstick check-graphviz [--dot-path PATH|vizjs] [--json]
    Select a local dot executable through --dot-path or GRAPHVIZ_DOT.
    --strict-graphviz requires the selected executable to be available.
    --graphviz-timeout SECONDS limits each process call.
  inkstick check-smetana --smetana-jar PATH [--json]
    Use --java-path PROGRAM or --smetana-timeout SECONDS for a supplied runtime.
    The INKSTICK_SMETANA_JAR environment setting supplies a caller default.
  inkstick versions [--json]
  inkstick version [--json]
  inkstick about [--json]
  inkstick types [--json]
  inkstick sprite <image> [--levels 4|8|16] [--name NAME] [--compressed] [-o sprite.ink] [--json]
  inkstick keywords [--json]
  inkstick language [--json]
  inkstick stdlib [--stdlib-path DIR] [--extract-stdlib DIR] [--charset NAME] [--json]
  inkstick schema [--document-set] [-o schema.json]
  inkstick semantic-xmi-export <model-or-diagrams.json|-> --profile ID [-o bundle.json | --output-dir NEW_DIR] [--diagram-profiles] [--xmi-schemas]
  inkstick semantic-xmi-import <bundle.json|-> [-o import.json | --output-dir NEW_DIR] [--diagram-profiles] [--xmi-schemas]
  inkstick semantic-author <request.json|-> [-o result.json] [--json]
  inkstick semantic-profile-edit <request.json|-> [-o result.json] [--json]
  inkstick semantic-inspect <native.json|-> [--json] [--diagram-rules]
    Query options with --json: --template-transfers JSON, --classifier-compositions JSON, --package-merge-traits JSON, --package-merge-expansions JSON, --value-queries JSON, --redefinition-checks
      --activity-checks, --control-node-checks, --pin-checks, --loop-checks, --conditional-checks, --node-queries JSON, --fuml-evaluations JSON, --fuml-execution JSON
    Work limits: --max-reference-facts COUNT, --max-classifier-steps COUNT, --max-template-transfer-steps COUNT, --max-template-bindings COUNT
  inkstick semantic-inspect <workspace.json|-> --static-validation JSON_OPTIONS --json [--output-dir NEW_DIR]
  inkstick semantic-capabilities [--class-views|--activity-views|--state-views|--sequence-views|--timing-views|--static-validation-capabilities|--structural-umldi-capabilities|--authoring]
    Interchange selectors: --eclipse-uml2-adapter, --xmi-identity-capabilities, --diagram-profile-capabilities.
    Use --json with any selector.
  inkstick semantic-render <workspace.json|-> --view ID --output-dir NEW_DIR [--renderer inkstick|excalidraw] [--format svg|png] [--umldi JSON] [--json]
    Semantic base appearance: --theme ${diagramThemeNames.join('|')}.
    Activity render options: --activity JSON --max-activity-steps COUNT
    State render options: --state-machine JSON --region-layout stacked|side-by-side --max-state-steps COUNT
    Sequence and Timing render options: --interaction JSON --max-interaction-steps COUNT
    Class render options: --show-operations, --show-associations, --show-nary-associations, --show-association-classes, --show-association-qualifiers, --show-association-end-modifiers, --show-ownership-dots, --show-interfaces, --show-structural-types, --hide-attributes, --profile-display JSON
    Member render options: --show-inherited-members, --show-member-modifiers, --max-member-steps COUNT
    Template render options: --show-templates, --max-template-view-steps COUNT
    Value render options: --show-member-values, --max-value-steps COUNT
  inkstick compile <file.json|file.ink|file.puml|-> [-o model.json]
    Use --input-format auto|json|text to choose how the input is read.
    Use --module to load a trusted local JavaScript default export (diagram or builder).
  inkstick obfuscate <file.json|file.ink|file.puml|-> [-o anonymous.json]
  inkstick render <file.json|file.ink|file.puml|-> [-o PATH] [--format svg|png|map|pdf|eps|eps:text|vdx|excalidraw|latex|latex:nopreamble|scxml|xmi|html|atxt|utxt] [--scale NUMBER] [--renderer inkstick|excalidraw]
  inkstick render <files|directories|patterns...> [--exclude PATTERN] [--recursive] [--output-dir DIR]
    --check-syntax validates the inputs without drawing.
    --check-before-run validates every selected source before rendering.
    --stop-on-error ends the run after the first failed input.
    --jobs N|auto bounds concurrent inputs. --threads is an alias.
    --progress-bar lists completed input attempts. --duration prints the elapsed time.
    --enable-stats reports this command's input counts and timings.
    --stats-format text|json|html|xml selects a report. --stats-output PATH writes it to a file.
    --realtime-stats reports completions. --loop-stats also reports periodically.
    --report default|single|verbose selects a diagnostic report.
    For render -, @@@format can select PNG, SVG, ATXT or UTXT.
    --pipe-delimiter TEXT separates complete stdout artifacts. --pipe-no-stderr keeps errors quiet.
    Use --json for structured source diagnostics from compile or render.
    Appearance for validate, compile and render: --theme NAME, --seed NUMBER, --dark-mode.
    Use --responsive-colors to let the SVG switch between measured light/dark appearances.
    Source metadata: --metadata or --no-metadata. Use --skip-fresh to reuse a current SVG or PNG.
    Braille PNG: --format braille or --format png --braille.
    XML options: --json. Choose --scxml-profile diagram|statechart,
      or --xmi-dialect standard|star|argo|script.
    HTML: --html-no-overview. An output named catalog.html creates catalog/index.html.
    Document sets: --document-set, --document ID|NUMBER, --page NUMBER, --pages auto|all|whole,
      --output-dir PATH and --collisions number|error|overwrite.
`;

let quietPipe = false;
const stderr = (message: string): void => { if (!quietPipe) process.stderr.write(message); };

function inputDiagnostics(error: unknown): Diagnostic[] {
  if (error instanceof DiagramError) return error.diagnostics;
  if (error instanceof SourceDecodingError) return [error.diagnostic];
  return [{ severity: 'error', code: 'cli-input', path: '$', message: error instanceof Error ? error.message : String(error) }];
}

function writeSourceLogs(logs: SourceLog[] | undefined, verbose: boolean, preprocessingCommand = false): void {
  for (const entry of logs ?? []) {
    if (entry.kind === 'memory-dump' && !verbose) continue;
    const file = entry.location.file ?? (preprocessingCommand ? '<input>' : undefined);
    stderr(`preprocess: ${file ? file + ':' : ''}${entry.location.line}: ${entry.text}\n`);
  }
}

async function readLimitedInput(input: string, maximum: number, subject: string): Promise<Buffer> {
  const chunks: Buffer[] = [];
  let length = 0;
  for await (const chunk of input === '-' ? process.stdin : createReadStream(input)) {
    length += chunk.length;
    checkMetadataSize(length, maximum, subject);
    chunks.push(chunk);
  }
  return Buffer.concat(chunks, length);
}

const defaultSourceDecoder = createSourceDecoder();
const jsonDecoder = new TextDecoder('utf-8', { fatal: true });
const decodeJsonSource: SourceDecoder = bytes => jsonDecoder.decode(bytes);
const cliSourceId = (input: string): string => input === '-' ? '<stdin>' : resolve(input);

/** PlantUML Command line, “Configuration File”. Snapshot explicit local
 * inputs before preprocessing. Include lookup still uses the root.
 * https://plantuml.com/command-line */
async function readCliConfigurations(paths: readonly string[] | undefined, decode?: SourceDecoder): Promise<IncludeSource[] | undefined> {
  if (!paths?.length) return;
  if (paths.length > configurationLimits.fragments) throw new Error('Configurations require at most 1000 fragments.');
  const settings: IncludeSource[] = [];
  let characters = 0;
  for (const path of paths) {
    const id = resolve(path);
    const bytes = await readLimitedInput(id, 4 * configurationLimits.fragmentCharacters, 'Configuration ' + id);
    let source: string;
    try {
      source = (decode ?? defaultSourceDecoder)(bytes, id);
    } catch (error) {
      if (decode) throw error;
      throw new Error(`Configuration ${id} must contain valid UTF-8 source.`);
    }
    characters += source.length;
    if (source.length > configurationLimits.fragmentCharacters || characters > 1_000_000)
      throw new Error(`Configuration ${id} exceeds the fragment/input character budget.`);
    settings.push({ id, source });
  }
  return settings;
}

async function readCliFonts(entries: readonly string[] | undefined): Promise<Fonts | undefined> {
  if (!entries?.length) return;
  const inputs = entries.map(entry => {
    const divider = entry.indexOf('=');
    if (divider < 1 || divider === entry.length - 1) throw new Error('--font requires NAME=PATH.');
    return { name: FontNameSchema.parse(entry.slice(0, divider)), path: resolve(entry.slice(divider + 1)) };
  });
  const families = new Map<string, FontFamily>();
  let total = 0;
  for (const { name, path } of inputs) {
    const bytes = await readLimitedInput(path, maxFontFaceBytes, 'Font face ' + basename(path));
    total += bytes.length;
    if (total > maxFontRegistryBytes) throw new RangeError('Font resources exceed 64000000 decoded bytes.');
    // Keep provenance portable, including when the input path is absolute.
    const imported = fontFamily([bytes], { source: basename(path) });
    const previous = families.get(name);
    families.set(name, previous ? fontFamily([...previous.faces, ...imported.faces], {
      license: [previous.license, imported.license].filter(Boolean).join('\n\n'),
    }) : imported);
  }
  return FontsSchema.parse(Object.fromEntries(families));
}

async function readSourceText(input: string, decode = defaultSourceDecoder): Promise<string> {
  let bytes: Buffer;
  if (input === '-') {
    const chunks: Buffer[] = [];
    for await (const chunk of process.stdin) chunks.push(chunk);
    bytes = Buffer.concat(chunks);
  } else {
    bytes = await readFile(input);
  }
  return decode(bytes, cliSourceId(input));
}

type CliInputFormat = 'auto' | 'json' | 'text';

function cliInputFormat(value: string | undefined): CliInputFormat {
  if (value === undefined || value === 'auto') return 'auto';
  if (value === 'json' || value === 'text') return value;
  throw new Error('--input-format must be auto, json, or text.');
}

async function readSource(input: string, decode?: SourceDecoder, format: CliInputFormat | 'module' = 'auto'): Promise<unknown> {
  // Data readers never enter this branch. Convert an explicit local
  // file path into a URL so path punctuation stays literal to Node.
  if (format === 'module') {
    if (input === '-') throw new Error('--module requires a local module file.');
    const loaded: { default?: unknown } = await import(pathToFileURL(resolve(input)).href);
    const source = loaded.default;
    if (!source) throw new Error('Export the diagram or builder as the module’s default export.');
    return typeof source === 'object' && 'build' in source && typeof source.build === 'function' ? source.build() : source;
  }
  if (format === 'auto' && hasCliModuleSuffix(input)) throw new Error('For a local JavaScript module, pass --module.');
  const extension = extname(input).toLowerCase();
  const source = await readSourceText(input, decode);
  if (format === 'text') return source;
  // An initial State marker can be the first token of a stdin document.
  const stateInitial = source.trimStart().startsWith('[*]');
  const json = format === 'json' || extension === '.json' ||
    (!stateInitial && !['.ink', '.puml', '.uml'].includes(extension) && /^[\s\uFEFF]*[\[{]/.test(source));
  if (!json) return source;
  try {
    return JSON.parse(source.replace(/^\uFEFF/, ''));
  } catch (error) {
    throw new Error(`Invalid JSON in ${input === '-' ? '<stdin>' : input}: ${error instanceof Error ? error.message : String(error)}`);
  }
}

/** Validate and generate everything before opening a destination file. */
async function writeOutput(data: string | Uint8Array, file: string | undefined, overwrite: boolean): Promise<void> {
  if (file === undefined) {
    process.stdout.write(data);
    return;
  }
  await mkdir(dirname(file), { recursive: true });
  const info = await stat(file).catch((error: NodeJS.ErrnoException) => {
    if (error.code === 'ENOENT') return undefined;
    throw error;
  });
  const mode = info?.mode ?? 0;
  const readOnly = info?.isFile() && (mode & 0o222) === 0;
  if (readOnly && !overwrite) throw new Error(`Output is read-only: ${file}. Use --overwrite to replace it.`);
  if (readOnly) await chmod(file, mode | 0o200);
  try {
    await writeFile(file, data);
  } finally {
    if (readOnly) await chmod(file, mode);
  }
}

const xmiLimitFlags = {
  'max-xmi-bytes': 'maxBytes',
  'max-xmi-depth': 'maxDepth',
  'max-xmi-elements': 'maxElements',
  'max-xmi-nodes': 'maxXmlNodes',
} as const;
const xmiSharedFlags = [
  'output-dir', 'max-profile-steps', 'complete-profiles', 'diagram-profiles',
  'xmi-schemas', 'max-xmi-steps', ...Object.keys(xmiLimitFlags),
];
const xmiExportFlags = ['profile', 'loss-mode', 'extensions', 'extension-decision'];
const xmiImportFlags = ['expanded-profiles', 'xmi-identities'];
const nativeViewFlags = [
  'view', 'activity', 'max-activity-steps', 'state-machine', 'region-layout', 'max-state-steps', 'interaction', 'max-interaction-steps', 'direction', 'seed', 'theme', 'umldi', 'profile-display', 'show-operations', 'show-associations',
  'show-interfaces', 'show-structural-types', 'show-nary-associations', 'show-association-classes', 'show-association-qualifiers', 'show-association-end-modifiers', 'show-ownership-dots', 'hide-attributes', 'max-operation-steps', 'max-association-steps',
  'max-interface-steps', 'max-structural-steps',
  'show-inherited-members', 'show-member-modifiers', 'max-member-steps',
  'show-templates', 'max-template-view-steps', 'show-member-values', 'max-value-steps',
] as const;
const inspectQueryFlags = ['template-transfers', 'classifier-compositions', 'package-merge-traits', 'package-merge-expansions', 'value-queries', 'redefinition-checks',
  'activity-checks', 'control-node-checks', 'pin-checks', 'loop-checks', 'conditional-checks', 'node-queries', 'fuml-evaluations', 'fuml-execution'] as const;
const inspectFlags = [
  ...inspectQueryFlags, 'diagram-rules', 'max-template-transfer-steps', 'max-template-bindings',
] as const;
const discovery = {
  authoring: getNativeUmlAuthoringCapabilities,
  'class-views': getNativeClassViewCapabilities,
  'activity-views': getNativeActivityViewCapabilities,
  'state-views': getNativeStateViewCapabilities,
  'sequence-views': getNativeSequenceViewCapabilities,
  'timing-views': getNativeTimingViewCapabilities,
  'static-validation-capabilities': getNativeStaticValidationCapabilities,
  'structural-umldi-capabilities': getNativeStructuralUmlDiCapabilities,
  'eclipse-uml2-adapter': getEclipseUml2XmiCapabilities,
  'xmi-identity-capabilities': getNativeXmiIdentityCapabilities,
  'diagram-profile-capabilities': () => umlDiagramXmiProfileCapabilities,
};
const discoveryFlags = Object.keys(discovery) as (keyof typeof discovery)[];
const nativeNumber = (value: string | undefined) => value === undefined ? undefined : Number(value);

interface AppearanceOverrides {
  theme?: string;
  seed?: number;
  colorScheme?: 'dark';
  responsiveColors?: true;
}

const settingsRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

/** The CLI overrides presentation on each diagram before validation.
 * Keep its editable source context when the override creates a new model. */
function applyAppearance<T>(diagram: T, overrides: AppearanceOverrides): T {
  if (diagram === null || typeof diagram !== 'object' || Array.isArray(diagram)) return diagram;
  const { responsiveColors, ...appearance } = overrides;
  const changed = { ...diagram, ...appearance };
  if (responsiveColors) {
    const exportOptions = 'exportOptions' in diagram ? diagram.exportOptions : undefined;
    if (exportOptions === undefined || settingsRecord(exportOptions)) {
      const svg = exportOptions?.svg;
      // Update one leaf while retaining authored sizing and accessible labels.
      // Malformed settings still reach the ordinary validator.
      if (svg === undefined || settingsRecord(svg))
        Object.assign(changed, { exportOptions: { ...exportOptions, svg: { ...svg, responsiveColorScheme: true } } });
    }
  }
  transferAuthoring(diagram, changed);
  return changed;
}

function applyInputAppearance(input: unknown, overrides: AppearanceOverrides): unknown {
  if (input && typeof input === 'object' && isDocumentSetInput(input) && 'documents' in input && Array.isArray(input.documents)) {
    return { ...input, documents: input.documents.map((entry: unknown) =>
      entry && typeof entry === 'object' && 'diagram' in entry
        ? { ...entry, diagram: applyAppearance(entry.diagram, overrides) } : entry) };
  }
  return applyAppearance(input, overrides);
}

function applyDefaultGraphviz(input: unknown): unknown {
  if (!input || typeof input !== 'object') return input;
  if (isDocumentSetInput(input) && 'documents' in input && Array.isArray(input.documents)) {
    return { ...input, documents: input.documents.map(entry => entry && typeof entry === 'object' && 'diagram' in entry
      ? { ...entry, diagram: applyDefaultGraphviz(entry.diagram) } : entry) };
  }
  if (!('nodes' in input)) return input;
  const options = 'layoutOptions' in input ? input.layoutOptions : undefined;
  if (options !== undefined && (!options || typeof options !== 'object' || Array.isArray(options) || 'engine' in options)) return input;
  const selected = { ...input, layoutOptions: { ...options, engine: 'graphviz' } };
  transferAuthoring(input,selected);
  return selected;
}

async function main(): Promise<void> {
  const argv = process.argv.slice(2);
  const positionalOnly = argv.indexOf('--');
  // PlantUML Command line documents single-dash compatibility spellings.
  // https://plantuml.com/command-line
  const aliases = new Map([
    ['-checkmetadata', '--checkmetadata'], ['-config', '--config'], ['-charset', '--charset'],
    ['-graphvizdot', '--dot-path'], ['--graphvizdot', '--dot-path'],
    ['-testdot', 'check-graphviz'], ['--check-graphviz', 'check-graphviz'],
    ['--list-keywords', 'keywords'], ['--language', 'language'], ['-language', 'language'],
    ['--version', 'version'], ['--author', 'about'],
    ['-pipedelimitor', '--pipe-delimiter'], ['-pipeNoStderr', '--pipe-no-stderr'],
    ['--threads', '--jobs'],
    ['--help-more', '--help'], ['-verbose', '--verbose'],
    ['-failfast', '--stop-on-error'], ['-failfast2', '--check-before-run'],
  ]);
  const statisticsAliases = new Map([
    ['--export-stats', 'text'], ['--export-stats-html', 'html'], ['--html-stats', 'html'], ['--xml-stats', 'xml'],
  ]);
  const args = argv.flatMap((token, index) => {
    if (positionalOnly !== -1 && index >= positionalOnly) return [token];
    // PlantUML Standard Library documents both compatibility commands.
    // https://plantuml.com/stdlib
    // PlantUML Command line, “Output format (choose one)” and “Available
    // formats”. Both spellings select the canonical JSON conversion here.
    // https://plantuml.com/command-line
    const statistics = statisticsAliases.get(token);
    if (statistics) return ['--stats-format', statistics];
    if (token.startsWith('--threads=')) return ['--jobs=' + token.slice('--threads='.length)];
    if (token === '--obfuscate') return ['--format', 'obfuscate'];
    if (token === '--preproc' || token === '-preproc') return ['--format', 'preproc'];
    if (token === '-stdrpt' || token === '-stdrpt:2') return ['--report', 'single'];
    if (token === '-stdrpt:1') return ['--report', 'verbose'];
    if (token === '-extractstdlib') return ['stdlib', '--extract-stdlib', 'stdlib'];
    return [token === '-stdlib' ? 'stdlib' : aliases.get(token) ?? token];
  });
  const { values, positionals } = parseArgs({
    args, allowPositionals: true,
    options: {
      help: { type: 'boolean', short: 'h' },
      json: { type: 'boolean' },
      'input-format': { type: 'string' },
      module: { type: 'boolean' },
      exclude: { type: 'string', short: 'x', multiple: true },
      recursive: { type: 'boolean' },
      report: { type: 'string' },
      jobs: { type: 'string' },
      duration: { type: 'boolean' },
      'progress-bar': { type: 'boolean' },
      'enable-stats': { type: 'boolean' },
      'disable-stats': { type: 'boolean' },
      'stats-format': { type: 'string' },
      'stats-output': { type: 'string' },
      'realtime-stats': { type: 'boolean' },
      'loop-stats': { type: 'boolean' },
      'stop-on-error': { type: 'boolean' },
      'check-before-run': { type: 'boolean' },
      'check-syntax': { type: 'boolean' },
      'pipe-delimiter': { type: 'string' },
      'pipe-no-stderr': { type: 'boolean' },
      output: { type: 'string', short: 'o' },
      encoding: { type: 'string' },
      levels: { type: 'string' },
      name: { type: 'string' },
      compressed: { type: 'boolean' },
      charset: { type: 'string' },
      'include-path': { type: 'string', multiple: true },
      'theme-path': { type: 'string', multiple: true },
      'source-theme': { type: 'string' },
      'stdlib-path': { type: 'string', multiple: true },
      'extract-stdlib': { type: 'string' },
      'include-behavior': { type: 'string' },
      config: { type: 'string', multiple: true },
      include: { type: 'string', short: 'I', multiple: true },
      pragma: { type: 'string', short: 'P', multiple: true },
      skinparam: { type: 'string', short: 'S', multiple: true },
      font: { type: 'string', multiple: true },
      'time-zone': { type: 'string' },
      locale: { type: 'string' },
      now: { type: 'string' },
      'random-seed': { type: 'string' },
      env: { type: 'string', multiple: true },
      'runtime-version': { type: 'string' },
      define: { type: 'string', short: 'D', multiple: true },
      verbose: { type: 'boolean', short: 'v' },
      format: { type: 'string' },
      braille: { type: 'boolean' },
      metadata: { type: 'boolean' },
      'skip-fresh': { type: 'boolean' },
      'dot-path': { type: 'string' }, 'graphviz-timeout': { type: 'string' }, 'strict-graphviz': { type: 'boolean' },
      'smetana-jar': { type: 'string' }, 'java-path': { type: 'string' }, 'smetana-timeout': { type: 'string' },
      checkmetadata: { type: 'boolean' },
      'no-metadata': { type: 'boolean' },
      'html-no-overview': { type: 'boolean' },
      expanded: { type: 'boolean' },
      model: { type: 'boolean' },
      'scxml-profile': { type: 'string' },
      'xmi-dialect': { type: 'string' },
      'document-set': { type: 'boolean' },
      document: { type: 'string' },
      page: { type: 'string' },
      pages: { type: 'string' },
      collisions: { type: 'string' },
      scale: { type: 'string' },
      renderer: { type: 'string' },
      overwrite: { type: 'boolean', default: false },
      'max-reference-facts': { type: 'string' },
      'max-classifier-steps': { type: 'string' },
      'template-transfers': { type: 'string' },
      'classifier-compositions': { type: 'string' },
      'package-merge-traits': { type: 'string' },
      'package-merge-expansions': { type: 'string' },
      'value-queries': { type: 'string' },
      'redefinition-checks': { type: 'boolean' },
      'activity-checks': { type: 'boolean' },
      'control-node-checks': { type: 'boolean' },
      'pin-checks': { type: 'boolean' },
      'loop-checks': { type: 'boolean' },
      'conditional-checks': { type: 'boolean' },
      'node-queries': { type: 'string' },
      'fuml-evaluations': { type: 'string' },
      'fuml-execution': { type: 'string' },
      'diagram-rules': { type: 'boolean' },
      'max-template-transfer-steps': { type: 'string' },
      'max-template-bindings': { type: 'string' },
      'output-dir': { type: 'string' },
      profile: { type: 'string' },
      'loss-mode': { type: 'string' },
      extensions: { type: 'string' },
      'extension-decision': { type: 'string' },
      'expanded-profiles': { type: 'boolean' },
      'complete-profiles': { type: 'boolean' },
      'xmi-identities': { type: 'string' },
      'diagram-profiles': { type: 'boolean' },
      'xmi-schemas': { type: 'boolean' },
      'max-xmi-steps': { type: 'string' },
      'max-profile-steps': { type: 'string' },
      'max-xmi-bytes': { type: 'string' },
      'max-xmi-depth': { type: 'string' },
      'max-xmi-elements': { type: 'string' },
      'max-xmi-nodes': { type: 'string' },
      view: { type: 'string' },
      direction: { type: 'string' },
      seed: { type: 'string' },
      theme: { type: 'string' },
      'dark-mode': { type: 'boolean' },
      'responsive-colors': { type: 'boolean' },
      umldi: { type: 'string' },
      'profile-display': { type: 'string' },
      'show-operations': { type: 'boolean' },
      'show-associations': { type: 'boolean' },
      'show-nary-associations': { type: 'boolean' },
      'show-association-classes': { type: 'boolean' },
      'show-association-qualifiers': { type: 'boolean' },
      'show-association-end-modifiers': { type: 'boolean' },
      'show-ownership-dots': { type: 'boolean' },
      'show-interfaces': { type: 'boolean' },
      'show-structural-types': { type: 'boolean' },
      'show-inherited-members': { type: 'boolean' },
      'show-templates': { type: 'boolean' },
      'show-member-values': { type: 'boolean' },
      'max-value-steps': { type: 'string' },
      'max-template-view-steps': { type: 'string' },
      'show-member-modifiers': { type: 'boolean' },
      'max-member-steps': { type: 'string' },
      'hide-attributes': { type: 'boolean' },
      'max-operation-steps': { type: 'string' },
      'max-association-steps': { type: 'string' },
      'max-interface-steps': { type: 'string' },
      'max-structural-steps': { type: 'string' },
      authoring: { type: 'boolean' },
      'class-views': { type: 'boolean' },
      'activity-views': { type: 'boolean' },
      'state-views': { type: 'boolean' },
      'sequence-views': { type: 'boolean' },
      'timing-views': { type: 'boolean' },
      'static-validation': { type: 'string' },
      'static-validation-capabilities': { type: 'boolean' },
      'interaction': { type: 'string' },
      'max-interaction-steps': { type: 'string' },
      'state-machine': { type: 'string' },
      'region-layout': { type: 'string' },
      'max-state-steps': { type: 'string' },
      'activity': { type: 'string' },
      'max-activity-steps': { type: 'string' },
      'structural-umldi-capabilities': { type: 'boolean' },
      'eclipse-uml2-adapter': { type: 'boolean' },
      'xmi-identity-capabilities': { type: 'boolean' },
      'diagram-profile-capabilities': { type: 'boolean' },
    },
  });

  const [requestedCommand, input] = positionals;
  // The PlantUML CLI exposes syntax checking and preprocessed source
  // through render flags. Dispatch before selecting drawing outputs.
  // https://plantuml.com/command-line
  const validatingRender = requestedCommand === 'render' && values['check-syntax'];
  const preprocessingAlias = requestedCommand === 'render' && !validatingRender && values.format === 'preproc';
  const obfuscationAlias = requestedCommand === 'render' && !validatingRender && values.format === 'obfuscate';
  const command = validatingRender ? 'validate' : preprocessingAlias ? 'preprocess' : obfuscationAlias ? 'obfuscate' : requestedCommand;
  if (values.help || command === undefined || command === 'help') {
    process.stdout.write(usage);
    return;
  }
  const inputFormat = cliInputFormat(values['input-format']);
  if (values['input-format'] !== undefined && !['compile', 'render', 'validate', 'preprocess', 'obfuscate'].includes(command))
    throw new Error('--input-format applies to compile, render, validate, preprocess or obfuscate.');
  if (values.module) {
    if (!['compile', 'render', 'validate', 'obfuscate'].includes(command))
      throw new Error('--module applies to compile, render, validate or obfuscate.');
    if (inputFormat !== 'auto') throw new Error('--module cannot be combined with --input-format.');
  }
  const batchCommand = command === 'render' || command === 'validate';
  if (values.jobs !== undefined && !batchCommand) throw new Error('--jobs/--threads applies to render or validate.');
  const jobs = cliJobLimit(values.jobs);
  const statisticsFlags = ['duration', 'progress-bar', 'enable-stats', 'disable-stats', 'stats-format', 'stats-output', 'realtime-stats', 'loop-stats'];
  const statisticsOutput = values['stats-output'];
  if (statisticsOutput !== undefined && values.output !== undefined && resolve(statisticsOutput) === resolve(values.output))
    throw new Error('--stats-output must differ from the diagram output path.');
  const observe = (files: readonly string[]) => new CliRunStatistics(files, {
    enable: values['enable-stats'], disable: values['disable-stats'],
    format: values['stats-format'], output: statisticsOutput,
    duration: values.duration, progress: values['progress-bar'], realtime: values['realtime-stats'], loop: values['loop-stats'],
  }, stderr);
  const completeRun = (run: CliRunStatistics) => run.finish((report, file) => writeOutput(report, file, values.overwrite));
  const report = selectCliReport(values.report);
  if (values.json && values.report !== undefined) throw new DiagramError([
    { severity: 'error', code: 'cli', path: '$', message: 'Choose --json or --report for diagnostics.' },
  ]);
  const delimiter = values['pipe-delimiter'];
  if (delimiter !== undefined || values['pipe-no-stderr']) {
    if (command !== 'render' || input !== '-' || positionals.length !== 2 || values.output !== undefined || values['output-dir'] !== undefined)
      throw new Error('--pipe-delimiter and --pipe-no-stderr require render - without output paths.');
    if (delimiter !== undefined && (delimiter.length === 0 || delimiter.length > 8000))
      throw new Error('--pipe-delimiter needs 1–8000 characters.');
    quietPipe = Boolean(values['pipe-no-stderr']);
  }
  if ((values.exclude || values.recursive) && !batchCommand)
    throw new Error('--exclude and --recursive apply to render or validate.');
  if (values.braille && command !== 'render') throw new Error('--braille applies to render.');
  if (command === 'sprite') {
    if (!input || input === '-' || positionals.length !== 2) throw new Error('sprite requires one local image file.');
    // PlantUML Sprites, “Encoding Sprite”, uses three gray depths and
    // a z suffix for compressed declarations. Reuse the SDK encoder.
    // https://plantuml.com/sprite
    const levels = Number(values.levels ?? 16);
    if (levels !== 4 && levels !== 8 && levels !== 16) throw new Error('--levels must be 4, 8 or 16.');
    const name = values.name ?? basename(input, extname(input)).replace(/[^\p{L}\p{N}_-]/gu, '_');
    const sprite = imageToSprite(await readFile(input), levels);
    const source = spriteSource(sprite, { name, compressed: values.compressed });
    if (values.output) await writeOutput(source, values.output, values.overwrite);
    else process.stdout.write(values.json ? JSON.stringify({ source, sprite }) + '\n' : source);
    return;
  }
  if (values.levels !== undefined || values.name !== undefined || values.compressed)
    throw new Error('--levels, --name and --compressed apply to sprite.');
  if (command === 'version' || command === 'about') {
    if (positionals.length !== 1) throw new Error(`${command} takes no input files.`);
    const { name, version, license } = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));
    const authors = 'Inkstick contributors';
    const node = process.version;
    if (values.json) process.stdout.write(JSON.stringify({ name, version, license, authors, node }) + '\n');
    else if (command === 'version') process.stdout.write(`Inkstick ${version} (${node})\n`);
    else process.stdout.write(`${authors}\n${license} license\nSee LICENSE and THIRD_PARTY_NOTICES.md.\n`);
    return;
  }
  if (command === 'types') {
    if (positionals.length !== 1) throw new Error('types takes no input files.');
    const entries = diagramTypes.map(type => type === 'sequence' || type === 'timing'
      ? { type, layout: type === 'sequence' ? 'chronological' : 'time-scale' }
      : { type, ...notation[type] });
    process.stdout.write(values.json ? JSON.stringify(entries, null, 2) + '\n' : diagramTypes.join('\n') + '\n');
    return;
  }
  const graphvizCommands = ['render', 'validate', 'compile', 'preprocess', 'obfuscate', 'check-graphviz'];
  if (values['dot-path'] !== undefined && !graphvizCommands.includes(command))
    throw new Error('--dot-path/-graphvizdot applies to render, validate, compile or check-graphviz.');
  if (values['graphviz-timeout'] !== undefined && command !== 'render' && command !== 'check-graphviz')
    throw new Error('--graphviz-timeout applies to render or check-graphviz.');
  const dotPath = graphvizCommands.includes(command) ? values['dot-path'] ?? process.env.GRAPHVIZ_DOT : undefined;
  const { graphviz, selection: selectGraphviz, bundled, timeoutMs } =
    graphvizHostOptions(dotPath,values['graphviz-timeout'],values['strict-graphviz']);
  if (command === 'check-graphviz') {
    if (positionals.length !== 1) throw new Error('check-graphviz takes options, not an input file.');
    const result = bundled ? await checkBundledGraphviz() : await checkGraphviz(graphviz ?? {executable:'dot',timeoutMs});
    process.stdout.write(values.json ? JSON.stringify({ok:true,...result}) + '\n' : result.version + '\nLayout output: OK\n');
    return;
  }
  const smetanaCommands = ['render', 'validate', 'compile', 'preprocess', 'obfuscate', 'check-smetana'];
  for (const flag of ['smetana-jar','java-path','smetana-timeout'] as const) {
    if (values[flag] !== undefined && !smetanaCommands.includes(command))
      throw new Error(`--${flag} applies to render, validate, compile or check-smetana.`);
  }
  const smetana = smetanaCommands.includes(command) ? smetanaHostOptions({
    jar: values['smetana-jar'] ?? process.env.INKSTICK_SMETANA_JAR,
    javaExecutable: values['java-path'], timeoutSeconds: values['smetana-timeout'],
  }) : undefined;
  if (command === 'check-smetana') {
    if (positionals.length !== 1) throw new Error('check-smetana takes options, not an input file.');
    if (!smetana) throw new Error('check-smetana needs --smetana-jar or INKSTICK_SMETANA_JAR.');
    const result = await checkSmetana(smetana);
    process.stdout.write(values.json ? JSON.stringify({ok:true,...result}) + '\n' : result.version + '\nLayout output: OK\n');
    return;
  }
  const cliDefaults = cliSourceDefaults(values.pragma, values.skinparam);
  if (cliDefaults && !['preprocess', 'compile', 'validate', 'render', 'obfuscate'].includes(command))
    throw new Error('--pragma and --skinparam apply to source authoring commands.');
  if (command === 'keywords' || command === 'language') {
    if (positionals.length !== 1) throw new Error(`${command} takes no input files.`);
    const { dialect, cssProperties, ignoredHistoricalCssProperties, skinParameters, applicability } = sourceLanguage;
    if (values.json) {
      const report = command === 'keywords' ? { dialect, keywords: sourceKeywords } : sourceLanguage;
      process.stdout.write(JSON.stringify(report) + '\n');
    } else {
      const rows = command === 'keywords' ? sourceKeywords : [
        'CSS properties', ...cssProperties, 'Historical CSS properties (ignored)', ...ignoredHistoricalCssProperties,
        'Recognized skin parameters', ...skinParameters, applicability,
      ];
      process.stdout.write(rows.join('\n') + '\n');
    }
    return;
  }
  if (values.charset !== undefined && !['preprocess', 'compile', 'validate', 'render', 'obfuscate', 'encode', 'stdlib'].includes(command))
    throw new DiagramError([{ severity: 'error', code: 'cli', path: '$',
      message: '--charset applies to source input: preprocess, compile, validate, render, encode and stdlib.' }]);
  const sourceDecoder = values.charset === undefined ? undefined : createSourceDecoder(values.charset);
  if (command === 'stdlib') {
    const allowed = ['stdlib-path', 'extract-stdlib', 'charset', 'json', 'overwrite'];
    if (positionals.length !== 1 || Object.entries(values).some(([key, value]) => value !== false && !allowed.includes(key)))
      throw new Error('stdlib takes --stdlib-path DIR and optional --extract-stdlib DIR, without input files.');
    const catalog = createFileSourceCatalog({ standardLibraryPaths: values['stdlib-path'], decode: sourceDecoder });
    const libraries = Object.values(catalog.standardLibraries);
    const extraction = values['extract-stdlib'] === undefined ? undefined :
      await extractLibrarySources(catalog, values['extract-stdlib'], (source, file) => writeOutput(source, file, values.overwrite));
    if (values.json) process.stdout.write(JSON.stringify({ libraries, ...(extraction && { extraction }) }, null, 2) + '\n');
    else {
      process.stdout.write(libraries.length
        ? libraries.map(library => [library.name, library.version && 'Version ' + library.version,
          library.source && 'Source ' + library.source].filter(Boolean).join('\n')).join('\n\n') + '\n'
        : 'No installed standard libraries. Use --stdlib-path DIR to supply compatible source modules.\n');
      if (extraction) stderr(`Extracted ${extraction.files} source modules → ${extraction.directory}\n`);
    }
    return;
  }
  if (values['extract-stdlib'] !== undefined) throw new Error('--extract-stdlib applies to stdlib.');

  if (values.metadata && values['no-metadata']) throw new Error('Choose --metadata or --no-metadata.');
  const metadata = values['no-metadata'] ? false : values.metadata;
  if (command === 'extract') {
    const allowed = ['json', 'output', 'overwrite', 'expanded', 'model'];
    if (!input || input === '-' || positionals.length !== 2 ||
        Object.entries(values).some(([key, value]) => value !== false && !allowed.includes(key)))
      throw new Error('extract requires one local SVG, PNG, or Excalidraw file.');
    if ([values.expanded, values.model, values.json].filter(Boolean).length > 1)
      throw new Error('Choose --expanded, --model or --json for extraction.');
    const record = extractDiagramMetadata(await readLimitedInput(input, maxImageBytes, 'Image'));
    if (!record) throw new ImageMetadataError('metadata-missing', 'Image has no embedded source metadata.',
      'Render with --metadata before extracting source.');
    if (values.model && record.model === undefined)
      throw new ImageMetadataError('metadata-missing', 'Image has no canonical Inkstick model.',
        'Extract PlantUML source, or export an Inkstick diagram with --metadata.');
    const output = values.json || values.model
      ? JSON.stringify(values.model ? record.model : record, null, 2) + '\n'
      : metadataSource(record, values.expanded ?? false);
    await writeOutput(output, values.output, values.overwrite);
    return;
  }
  if (values.expanded || values.model) throw new Error('--expanded and --model apply to extract.');
  if (values.encoding !== undefined && command !== 'encode')
    throw new Error('--encoding is only valid with encode.');
  if (command === 'encode' || command === 'decode') {
    const allowed = ['json', 'output', 'overwrite', 'encoding', 'charset'];
    if (!input || positionals.length !== 2 ||
        Object.entries(values).some(([key, value]) => value !== false && !allowed.includes(key)))
      throw new Error(`${command} expects one ${command === 'encode' ? 'source file' : 'token'} or "-" for stdin.`);
    const encoding = (values.encoding ?? 'deflate') as PlantUmlSourceEncoding;
    if (!plantUmlSourceEncodings.includes(encoding)) throw new Error('--encoding must be deflate, zlib or hex.');
    if (command === 'encode') {
      const bytes = await readLimitedInput(input, maxMetadataBytes, 'Source');
      const source = sourceDecoder ? sourceDecoder(bytes, cliSourceId(input)) : decodeMetadataUtf8(bytes);
      const token = encodePlantUmlSource(source, encoding);
      await writeOutput((values.json ? JSON.stringify({ ok: true, encoding, token }) : token) + '\n',
        values.output, values.overwrite);
    } else {
      // A piped token line may end with whitespace. A positional token is exact.
      const token = input === '-' ? decodeMetadataUtf8(
        await readLimitedInput('-', maxMetadataBytes * 2 + 2 + 4096, 'Encoded source input')).trim() : input;
      const source = decodePlantUmlSource(token);
      await writeOutput(values.json ? JSON.stringify({ ok: true, source }) + '\n' : source,
        values.output, values.overwrite);
    }
    return;
  }
  const runtimeFlags = ['time-zone', 'locale', 'now', 'random-seed', 'env', 'runtime-version'] as const;
  const runtimeFlag = runtimeFlags.find(flag => values[flag] !== undefined);
  if (values.font && !['preprocess', 'compile', 'validate', 'render', 'obfuscate'].includes(command))
    throw new Error('--font applies to preprocess, compile, validate and render.');
  const catalogRoots = values['theme-path'] !== undefined || values['stdlib-path'] !== undefined;
  const sourceTheme = values['source-theme'];
  if (sourceTheme !== undefined && (!sourceTheme || sourceTheme.length > 8000 || /[\r\n\0]/.test(sourceTheme)))
    throw new DiagramError([{ severity: 'error', code: 'cli', path: '$',
      message: '--source-theme needs one bounded theme name.' }]);
  const localPreprocess = cliDefaults !== undefined || catalogRoots || sourceTheme !== undefined || values['include-path'] !== undefined || values['include-behavior'] !== undefined ||
    values.config !== undefined || values.include !== undefined || values.font !== undefined ||
    values.define !== undefined || runtimeFlag !== undefined;
  if (localPreprocess && !['preprocess', 'compile', 'validate', 'render', 'obfuscate'].includes(command))
    throw new Error(values.config ? '--config applies to preprocess, compile, validate and render.'
      : values.include ? '--include applies to source authoring commands.'
      : runtimeFlag ? '--' + runtimeFlag + ' applies to preprocess, compile, validate and render.'
        : sourceTheme !== undefined ? '--source-theme applies to text authoring commands.'
          : 'Include options apply to preprocess, compile, validate and render.');
  const sourceOptions = async (file: string): Promise<AsyncPreprocessOptions> => {
    const localReaders = { paths: values['include-path'], decode: sourceDecoder ?? defaultSourceDecoder };
    const local = createFileIncludeResolver(localReaders);
    const web = createWebIncludeResolver();
    const localLibrary = createFileLibraryResolver(localReaders);
    const webLibrary = createWebLibraryResolver();
    // Preinclude fragments run before explicit configurations. Both
    // retain physical origins and use the root diagram for relative imports.
    const configurationFiles = values.include
      ? [...await selectCliIncludes(values.include), ...(values.config ?? [])] : values.config;
    let configurations = await readCliConfigurations(configurationFiles, sourceDecoder);
    if (selectGraphviz) configurations = [{ id: '<layout-engine>', source: '!pragma layout vizjs' }, ...(configurations ?? [])];
    // Match other source defaults by inserting the selected theme into
    // the configuration stream before each independent root body.
    if (sourceTheme !== undefined) configurations = [...(configurations ?? []), {
      id: '<command-line-theme>', source: '!theme ' + JSON.stringify(sourceTheme),
    }];
    if (cliDefaults) configurations = [...(configurations ?? []), cliDefaults];
    return {
      sourceName: file === '-' ? undefined : resolve(file),
      implicitSkin: file !== '-',
      configurations,
      fonts: await readCliFonts(values.font),
      includeBehavior: z.enum(includeBehaviors).optional().parse(values['include-behavior']),
      // The file resolver leaves URL-owned relative paths to the web
      // resolver. Render and export reuse the compiled source snapshot.
      include: request => local(request) ?? web(request),
      library: request => localLibrary(request) ?? webLibrary(request),
      // Capture installed catalogs with the same local decoder as includes.
      // They retain their physical identities and reach no ambient paths.
      ...(catalogRoots && { catalog: createFileSourceCatalog({
        themePaths: values['theme-path'], standardLibraryPaths: values['stdlib-path'], decode: localReaders.decode,
      }) }),
      ...(runtimeFlag && { runtime: {
        timeZone: values['time-zone'], locale: values.locale,
        now: values.now === undefined ? undefined : Number(values.now),
        seed: values['random-seed'] === undefined ? undefined : Number(values['random-seed']),
        version: values['runtime-version'],
        environment: values.env && Object.fromEntries(values.env.map(entry => {
          const separator = entry.indexOf('=');
          if (separator < 1) throw new Error('--env requires NAME=VALUE.');
          return [entry.slice(0, separator), entry.slice(separator + 1)];
        })),
      } }),
      ...(values.define && { variables: Object.fromEntries(values.define.map(definition => {
        const equals = definition.indexOf('=');
        return equals === -1 ? [definition, ''] : [definition.slice(0, equals), definition.slice(equals + 1)];
      })) }),
    };
  };
  const authoringOptions = async (file: string): Promise<AsyncAuthoringOptions> => {
    const local = createFileImageResolver({ paths: values['include-path'] });
    const web = createWebImageResolver();
    return { ...await sourceOptions(file), image: request => local(request) ?? web(request) };
  };
  if (command === 'preprocess') {
    const allowed = ['json', 'input-format', 'output', 'overwrite', 'charset', 'include-path', 'include-behavior', 'theme-path', 'stdlib-path', 'source-theme', 'config', 'include', 'pragma', 'skinparam', 'dot-path', 'strict-graphviz', 'font', 'define', 'verbose', 'smetana-jar', 'java-path', 'smetana-timeout', ...runtimeFlags, ...statisticsFlags];
    if (preprocessingAlias) allowed.push('format');
    if (!input || positionals.length !== 2 ||
        Object.entries(values).some(([key, value]) => value !== false && !allowed.includes(key)))
      throw new Error('preprocess requires one text input file or "-" for stdin.');
    const statistics = observe([input]);
    try {
      await statistics.track(input, 'execute', async () => {
        const textOptions = values.config ? '--config' : values.include ? '--include' : values.pragma ? '--pragma' : values.skinparam ? '--skinparam' : values.font ? '--font' : undefined;
        const authored = textOptions || inputFormat !== 'auto'
          ? await readSource(input, sourceDecoder, inputFormat) : await readSourceText(input, sourceDecoder);
        if (typeof authored !== 'string') throw new Error((textOptions ?? 'preprocess') + ' requires text input.');
        const checked = await preprocessTextAsync(authored, await sourceOptions(input));
        writeSourceLogs(checked.ok ? checked.value.logs : checked.logs, values.verbose ?? false, true);
        if (!checked.ok) throw new DiagramError(checked.diagnostics, checked.logs);
        const { source, diagnostics, logs } = checked.value;
        await writeOutput(values.json ? JSON.stringify({ ok: true, source, diagnostics, logs }, null, 2) + '\n' : source,
          values.output, values.overwrite);
      });
    } finally {
      await completeRun(statistics);
    }
    return;
  }
  if (command === 'versions') {
    if (positionals.length !== 1 ||
        Object.entries(values).some(([key, value]) => value !== false && key !== 'json'))
      throw new Error('Use inkstick versions [--json].');
    const versions = { defaultUmlVersion, supportedUmlVersions, profiles: umlProfiles };
    process.stdout.write(values.json ? JSON.stringify(versions, null, 2) + '\n'
      : `UML ${supportedUmlVersions.join(', ')} (notation subsets; default ${defaultUmlVersion})\n`);
    return;
  }
  if (command === 'semantic-capabilities') {
    const allowed = ['json', ...discoveryFlags];
    const selected = discoveryFlags.filter(flag => values[flag]);
    if (positionals.length !== 1 || selected.length > 1 ||
      Object.entries(values).some(([key, value]) => value !== false && !allowed.includes(key))) {
      throw new Error('semantic-capabilities accepts --json and one optional discovery selector.');
    }
    const report = selected[0] ? discovery[selected[0]]() : getNativeProfileCapabilities();
    process.stdout.write(JSON.stringify(report, null, 2) + '\n');
    return;
  }
  const foreignSelector = discoveryFlags.find(flag => values[flag]);
  if (foreignSelector) throw new Error('--' + foreignSelector + ' applies only to semantic-capabilities.');
  if (command === 'semantic-author') {
    const allowed = ['output', 'json'];
    if (!input || positionals.length !== 2 ||
      Object.entries(values).some(([key, value]) => value !== false && !allowed.includes(key))) {
      throw new Error('semantic-author requires one passive request JSON file or stdin and accepts optional -o and --json.');
    }
    const sourceName = input === '-' ? '<stdin>' : resolve(input);
    const result = authorNativeUmlRequest(await readSourceText(input, decodeJsonSource), { sourceName });
    await writeOutput(JSON.stringify(result, null, 2) + '\n', values.output, false);
    return;
  }
  if (command === 'semantic-render') {
    const allowed = ['json', 'output-dir', 'format', 'renderer', 'max-reference-facts', ...nativeViewFlags];
    const target = values['output-dir'];
    if (!input || positionals.length !== 2 || !values.view || !target ||
      Object.entries(values).some(([key, value]) => value !== false && !allowed.includes(key))) {
      throw new Error('semantic-render requires one workspace JSON input, --view ID and --output-dir NEW_DIR.');
    }
    const renderer = z.enum(rendererNames).optional().parse(values.renderer);
    const direction = DirectionSchema.optional().parse(values.direction);
    const format = z.enum(['svg', 'png']).optional().parse(values.format);
    const theme = DiagramThemeSchema.optional().parse(values.theme);
    const sourceName = input === '-' ? '<stdin>' : resolve(input);
    const workspace = await readSourceText(input, decodeJsonSource);
    const umlDi = values.umldi === undefined ? undefined :
      parseNativeStructuralUmlDiOptions(readSemanticJson(values.umldi, {sourceName: '--umldi'}));
    const display = values['profile-display'];
    const profileDisplay = display === undefined ? undefined :
      parseNativeProfileDisplay(readSemanticJson(display, {sourceName: '--profile-display'}));
    const activity = values.activity === undefined ? undefined
      : parseNativeActivityIdentity(readSemanticJson(values.activity, { sourceName: '--activity' }));
    const stateMachine = values['state-machine'] === undefined ? undefined
      : parseNativeStateIdentity(readSemanticJson(values['state-machine'], { sourceName: '--state-machine' }));
    const regionLayout = z.enum(['stacked', 'side-by-side']).optional().parse(values['region-layout']);
    const interaction = values.interaction === undefined ? undefined
      : parseNativeSequenceIdentity(readSemanticJson(values.interaction, { sourceName: '--interaction' }));
    const bundle = await prepareNativeSemanticViewArtifacts(workspace, values.view, {
      sourceName, renderer, direction, format, theme, umlDi, profileDisplay,
      activity, maxActivitySteps: nativeNumber(values['max-activity-steps']),
      stateMachine, regionLayout, maxStateSteps: nativeNumber(values['max-state-steps']),
      interaction, maxInteractionSteps: nativeNumber(values['max-interaction-steps']),
      seed: nativeNumber(values.seed), maxReferenceFacts: nativeNumber(values['max-reference-facts']),
      showOperations: values['show-operations'], maxOperationSteps: nativeNumber(values['max-operation-steps']),
      showAssociations: values['show-associations'], maxAssociationSteps: nativeNumber(values['max-association-steps']),
      showNaryAssociations: values['show-nary-associations'],
      showAssociationClasses: values['show-association-classes'],
      showAssociationQualifiers: values['show-association-qualifiers'],
      showAssociationEndModifiers: values['show-association-end-modifiers'],
      showOwnershipDots: values['show-ownership-dots'],
      showInterfaces: values['show-interfaces'], maxInterfaceSteps: nativeNumber(values['max-interface-steps']),
      showStructuralTypes: values['show-structural-types'], maxStructuralSteps: nativeNumber(values['max-structural-steps']),
      showInheritedMembers: values['show-inherited-members'], showMemberModifiers: values['show-member-modifiers'],
      maxMemberSteps: nativeNumber(values['max-member-steps']),
      showTemplates: values['show-templates'], maxTemplateViewSteps: nativeNumber(values['max-template-view-steps']),
      showMemberValues: values['show-member-values'], maxValueSteps: nativeNumber(values['max-value-steps']),
      ...(values['hide-attributes'] ? { showAttributes: false } : {}),
    });
    const directory = await publishNativeArtifactBundle(bundle, target);
    const report = {
      status: 'partial', nativeConformance: 'unverified', fullModelValidation: false,
      directory, manifest: bundle.manifest,
    };
    if (values.json) {
      process.stdout.write(JSON.stringify(report, null, 2) + '\n');
    } else {
      let family = stateMachine ? 'StateMachine' : activity ? 'Activity' : 'Class';
      if (interaction) {
        const projection = bundle.files.find(file => file.fileName === 'projection.json')!;
        family = JSON.parse(projection.content).diagram.type === 'timing' ? 'Timing' : 'Sequence';
      }
      process.stdout.write(`Native ${family} view bundle: ${directory}\n`);
    }
    return;
  }
  const diagramCommand = command === 'compile' || command === 'render' || command === 'validate';
  const hasNativeViewFlags = nativeViewFlags.some(flag =>
    flag in values && (!diagramCommand || flag !== 'theme' && flag !== 'seed'));
  if (hasNativeViewFlags || discoveryFlags.some(flag => flag in values)) {
    throw new Error('Use native view flags with semantic-render and discovery flags with semantic-capabilities.');
  }
  if (values['dark-mode'] && !diagramCommand) throw new Error('--dark-mode applies to validate, compile and render.');
  if (values['responsive-colors'] && !diagramCommand)
    throw new Error('--responsive-colors applies to validate, compile and render.');
  if (command === 'semantic-xmi-export' || command === 'semantic-xmi-import') {
    const exporting = command === 'semantic-xmi-export';
    const allowed = ['json', 'output', ...xmiSharedFlags, ...(exporting ? xmiExportFlags : xmiImportFlags)];
    if (!input || positionals.length !== 2 || Object.entries(values).some(([key, value]) => value !== false && !allowed.includes(key))) {
      throw new Error(`${command} requires one passive JSON input and native XMI options.`);
    }
    if (values.output !== undefined && values['output-dir'] !== undefined) {
      throw new Error('Choose -o JSON_FILE or --output-dir NEW_DIR.');
    }
    if (values['xmi-schemas'] && !values['output-dir']) {
      throw new Error('--xmi-schemas requires --output-dir NEW_DIR.');
    }
    const lossMode = values['loss-mode'];
    if (lossMode !== undefined && lossMode !== 'strict' && lossMode !== 'allow') {
      throw new Error('--loss-mode must be strict or allow.');
    }
    const extensionDecision = values['extension-decision'];
    if (extensionDecision !== undefined && !['reject', 'preserve', 'drop'].includes(extensionDecision)) {
      throw new Error('--extension-decision must be reject, preserve or drop.');
    }

    const profile = exporting ? selectSemanticXmiProfile(values.profile) : undefined;
    const sourceName = input === '-' ? '<stdin>' : resolve(input);
    const source = await readSourceText(input, decodeJsonSource);
    const limits = Object.fromEntries(
      Object.entries(xmiLimitFlags).flatMap(([flag, limit]) => {
        const value = values[flag as keyof typeof xmiLimitFlags];
        return value === undefined ? [] : [[limit, Number(value)]];
      }),
    );
    const options = {
      limits,
      sourceName,
      diagramProfiles: values['diagram-profiles'] ? true as const : undefined,
      includeSchemas: values['xmi-schemas'],
      maxSteps: values['max-xmi-steps'] === undefined ? undefined : Number(values['max-xmi-steps']),
      maxProfileSteps: values['max-profile-steps'] === undefined ? undefined : Number(values['max-profile-steps']),
      completeApplications: values['complete-profiles'],
    };
    const identityOption = values['xmi-identities'];
    const prepared = profile === undefined
      ? prepareSemanticXmiImportArtifacts(source, {
        ...options,
        expandedProfiles: values['expanded-profiles'],
        identities: identityOption === undefined ? undefined : parseNativeXmiIdentityOptions(
          readSemanticJson(identityOption, { sourceName: '--xmi-identities' }),
        ),
      })
      : prepareSemanticXmiExportArtifacts(source, {
        ...options,
        profile,
        lossMode,
        extensionDecision: extensionDecision as 'reject' | 'preserve' | 'drop' | undefined,
        extensions: values.extensions === undefined ? undefined : parseSemanticXmiExtensions(
          await readSourceText(values.extensions, decodeJsonSource), profile, resolve(values.extensions),
        ),
      });
    if (values['output-dir'] !== undefined) {
      const directory = await publishNativeArtifactBundle(prepared, values['output-dir']);
      process.stdout.write(JSON.stringify({ status: 'partial', directory, manifest: prepared.manifest }, null, 2) + '\n');
    } else {
      const data = 'bundle' in prepared ? prepared.bundle : prepared.imported;
      await writeOutput(JSON.stringify(data, null, 2) + '\n', values.output, false);
    }
    return;
  }
  if (values['static-validation'] !== undefined) {
    const allowed = ['json', 'static-validation', 'output-dir'];
    if (command !== 'semantic-inspect' || !input || positionals.length !== 2 || !values.json ||
        Object.entries(values).some(([key, value]) => value !== false && !allowed.includes(key))) {
      throw new Error('Selected static validation requires semantic-inspect, one workspace input, --static-validation JSON_OPTIONS and --json. Use --output-dir NEW_DIR for the artifact set.');
    }
    const sourceName = input === '-' ? '<stdin>' : resolve(input);
    const raw = await readSourceText(input, decodeJsonSource);
    const selected = readSemanticJson(values['static-validation'], { sourceName: '--static-validation' });
    const opts = selected && typeof selected === 'object' && !Array.isArray(selected) && !('sourceName' in selected)
      ? { ...selected, sourceName } : selected;
    const prepared = prepareNativeStaticValidationArtifacts(raw, opts as NativeStaticValidationOptions);
    const directory = 'files' in prepared && values['output-dir']
      ? await publishNativeArtifactBundle(prepared, values['output-dir']) : undefined;
    const data = {
      report: prepared.report, ...('manifest' in prepared ? { manifest: prepared.manifest } : {}),
      ...(directory ? { directory } : {}),
    };
    process.stdout.write(JSON.stringify(data, null, 2) + '\n');
    process.exitCode = prepared.report.status === 'pass-selected-facets' ? 0 : prepared.report.status === 'inconclusive' ? 2 : 1;
    return;
  }
  if ([...xmiSharedFlags, ...xmiExportFlags, ...xmiImportFlags]
    .some(flag => flag in values && !(flag === 'output-dir' && command === 'render'))) {
    throw new Error('Native XMI options apply to semantic-xmi-export and semantic-xmi-import.');
  }
  if (command === 'semantic-inspect') {
    const allowed = ['json', 'max-reference-facts', 'max-classifier-steps', ...inspectFlags];
    if (!input || positionals.length !== 2 ||
      Object.entries(values).some(([key, value]) => value !== false && !allowed.includes(key))) {
      throw new Error('semantic-inspect requires one canonical native JSON file or stdin and optional inspection arguments.');
    }
    const query = inspectQueryFlags.find(flag => values[flag] !== undefined);
    if (query && !values.json) throw new Error(`--${query} requires --json for selected inspection results.`);
    const sourceName = input === '-' ? '<stdin>' : resolve(input);
    const report = inspectNativeDocument(await readSourceText(input, decodeJsonSource), {
      sourceName,
      maxReferenceFacts: nativeNumber(values['max-reference-facts']),
      maxClassifierSteps: nativeNumber(values['max-classifier-steps']),
      maxTemplateTransferSteps: nativeNumber(values['max-template-transfer-steps']),
      maxTemplateBindings: nativeNumber(values['max-template-bindings']),
      templateTransfers: values['template-transfers'],
      classifierCompositions: values['classifier-compositions'],
      packageMergeTraits: values['package-merge-traits'],
      packageMergeExpansions: values['package-merge-expansions'],
      valueQueries: values['value-queries'],
      redefinitionChecks: values['redefinition-checks'],
      activityChecks: values['activity-checks'],
      controlNodeChecks: values['control-node-checks'],
      pinChecks: values['pin-checks'],
      loopChecks: values['loop-checks'],
      conditionalChecks: values['conditional-checks'],
      nodeQueries: values['node-queries'],
      fumlEvaluations: values['fuml-evaluations'],
      fumlExecution: values['fuml-execution'],
      diagramRules: values['diagram-rules'],
    });
    const summary = [
      `Native UML inspection: ${report.status};conformance unverified.`,
      ...report.facets.map(facet => `${facet.id}: ${facet.status}`),
      ...report.diagnostics.map(diagnostic =>
        `${diagnostic.category} ${diagnostic.code} ${diagnostic.resourceUri ?? sourceName}${diagnostic.path}: ${diagnostic.message} ${diagnostic.hint}`),
    ];
    process.stdout.write((values.json ? JSON.stringify(report, null, 2) : summary.join('\n')) + '\n');
    process.exitCode = report.status === 'partial' ? 0 : report.status === 'inconclusive' ? 2 : 1;
    return;
  }
  if (inspectFlags.some(flag => values[flag] !== undefined)) throw new Error('Inspection options apply to semantic-inspect.');
  if (command === 'semantic-profile-edit') {
    if (!input || positionals.length !== 2 || values.format !== undefined || values.renderer !== undefined || values.scale !== undefined || values.overwrite) {
      throw new Error('semantic-profile-edit requires one passive request JSON file or stdin, optional -o, --json and native work budgets.');
    }
    const sourceName = input === '-' ? '<stdin>' : resolve(input);
    const source = (await readSourceText(input)).replace(/^\uFEFF/, '');
    const options = {
      sourceName,
      maxReferenceFacts: values['max-reference-facts'] === undefined ? undefined : Number(values['max-reference-facts']),
      maxClassifierSteps: values['max-classifier-steps'] === undefined ? undefined : Number(values['max-classifier-steps']),
    };
    const result = editNativeProfiles(source, options);
    await writeOutput(JSON.stringify(result, null, 2) + '\n', values.output, false);
    return;
  }
  if (values['max-reference-facts'] !== undefined || values['max-classifier-steps'] !== undefined) {
    throw new Error('Native work budgets apply to semantic-inspect or semantic-profile-edit.');
  }
  if (command === 'schema') {
    if (positionals.length !== 1) throw new Error('schema takes no input file.');
    const schema = diagramJsonSchema(values['document-set'] ? 'document-set' : 'diagram');
    await writeOutput(JSON.stringify(schema, null, 2) + '\n', values.output, values.overwrite);
    return;
  }
  if (!input || !batchCommand && positionals.length !== 2 ||
      !['compile', 'render', 'validate', 'obfuscate'].includes(command)) {
    throw new Error('Use inkstick validate, compile or render with one input file. See --help.');
  }
  if (values.renderer !== undefined && values.renderer !== 'inkstick' && values.renderer !== 'excalidraw') {
    throw new Error(`Unknown renderer "${values.renderer}". Use inkstick or excalidraw.`);
  }
  const renderer = values.renderer;
  if (command !== 'render' && !obfuscationAlias && !validatingRender && (values.format !== undefined || values.renderer !== undefined || values.scale !== undefined)) {
    throw new Error('The --format, --renderer and --scale flags apply to render.');
  }

  const extension = values.output ? extname(values.output).slice(1) : 'svg';
  const defaultFormat = values.format ?? (values.braille ? 'png' : extension === 'tex' ? 'latex' : extension);
  let stdoutFrames = 0;
  const emitFrame = async (data: string | Uint8Array, file?: string) => {
    if (file === undefined && delimiter !== undefined && stdoutFrames++ > 0) process.stdout.write(delimiter);
    await writeOutput(data, file, values.overwrite);
  };
  const writeTrace = async (trace: LayoutTrace | undefined, output?: string) => {
    if (!trace) return;
    const directory = resolve(output === undefined ? 'inkstick.trace' : output + '.trace');
    for (const artifact of trace.artifacts) await writeOutput(artifact.text,resolve(directory,artifact.fileName),values.overwrite);
    await writeOutput(JSON.stringify(describeLayoutTrace(trace),null,2)+'\n',resolve(directory,'trace.json'),values.overwrite);
    stderr(`Layout trace → ${directory}\n`);
  };
  const collectionFlags = [values.document, values.page, values.pages, values.collisions, values['output-dir']];
  const selected = collectionFlags.some(value => value !== undefined);
  const freshness = Boolean(values['skip-fresh'] || values.checkmetadata);
  if (freshness && command !== 'render') throw new Error('--skip-fresh applies to render.');
  if (command !== 'render' && selected)
    throw new Error('Document selection and artifact options apply to render.');
  const overrideAppearance: AppearanceOverrides | undefined =
    values.theme !== undefined || values.seed !== undefined || values['dark-mode'] || values['responsive-colors']
      ? {
        ...(values.theme !== undefined && { theme: values.theme }),
        ...(values.seed !== undefined && { seed: Number(values.seed) }),
        ...(values['dark-mode'] && { colorScheme: 'dark' }),
        ...(values['responsive-colors'] && { responsiveColors: true }),
      }
      : undefined;
  type Validation = { kind: string; ok: boolean; diagnostics: Diagnostic[] };
  const runInput = async (
    input: string, outputDirectory = values['output-dir'], validationOnly = false, beforeWrite?: () => Promise<void>,
  ): Promise<Validation | undefined> => {
    const write: typeof writeOutput = async (...args) => {
      await beforeWrite?.();
      await writeOutput(...args);
    };
    const writeFrame: typeof emitFrame = async (...args) => {
      await beforeWrite?.();
      await emitFrame(...args);
    };
    const writeEncoded = (artifact: Parameters<typeof writeRenderArtifact>[0], target?: string) =>
      writeRenderArtifact(artifact, target, writeFrame);
    const supplied = await readSource(input, sourceDecoder, values.module ? 'module' : inputFormat);
    const fromPipe = command === 'render' && input === '-';
    const transport = fromPipe && typeof supplied === 'string' ? readCliPipeSource(supplied) : undefined;
    if (transport?.diagnostics.length) throw new DiagramError(transport.diagnostics);
    const rawSource = transport?.source ?? supplied;
    const requestedFormat = transport?.format ?? defaultFormat;
    // PlantUML 1.2026.8 accepts -tbraille. PNG carries the Braille
    // presentation through the normal raster and paging pipeline.
    // https://plantuml.com/command-line
    const format = requestedFormat === 'braille' ? 'png' : requestedFormat;
    const pngPresentation = braillePngOption(format, Boolean(values.braille) || requestedFormat === 'braille');
    const scxml = command === 'render' && format === 'scxml';
    const xmi = command === 'render' && format === 'xmi';
    const html = command === 'render' && format === 'html';
    const terminal = isTextExportFormat(format);
    const appeared = overrideAppearance && typeof rawSource !== 'string' ? applyInputAppearance(rawSource, overrideAppearance) : rawSource;
    const source = selectGraphviz && typeof appeared !== 'string' ? applyDefaultGraphviz(appeared) : appeared;
    if (localPreprocess && typeof source !== 'string')
      throw new Error(values.config ? '--config requires text input.'
        : values.include ? '--include requires text input. Put presentation and semantics directly in JSON/modules.'
        : cliDefaults ? (values.pragma ? '--pragma' : '--skinparam') + ' requires text input.'
        : values.font ? '--font requires text input. Supply fonts directly in canonical JSON.'
        : runtimeFlag ? '--' + runtimeFlag + ' requires text input.'
          : sourceTheme !== undefined ? '--source-theme requires text source.' : 'Include options require text input.');
    const requestedPacket = Boolean(values['document-set'] || values.document !== undefined ||
      outputDirectory !== undefined || isDocumentSetInput(source));
    const requestedCollection = requestedPacket || selected;
    // Plain compact input may refer to a local image without any
    // preprocessing directive. Use the same capture path as includes.
    // A plain stdin diagram follows direct validation so its metadata
    // matches the corresponding SDK drawing export byte for byte.
    const automatic = typeof source === 'string' &&
      (input !== '-' || transport?.format !== undefined || command === 'obfuscate' || overrideAppearance || localPreprocess || selectGraphviz || usesPreprocessor(source) || /<img(?::|\s+src=)/.test(source))
      ? await validateAutomaticTextAsync(source, await authoringOptions(input), requestedPacket,
        overrideAppearance && (diagram => applyAppearance(diagram, overrideAppearance)))
      : undefined;
    if (transport?.format && typeof supplied === 'string') {
      for (const { diagram } of automatic?.documentSet?.documents ?? []) replaceAuthoringSource(diagram, supplied);
      if (automatic?.diagram) replaceAuthoringSource(automatic.diagram, supplied);
    }
    if (command === 'obfuscate') {
      if (automatic && !automatic.ok) throw new DiagramError(automatic.diagnostics);
      const model = automatic ? automatic.collection ? automatic.documentSet : automatic.diagram : source;
      await write(JSON.stringify(obfuscate(model), null, 2) + '\n', values.output, values.overwrite);
      return;
    }
    writeSourceLogs(automatic?.logs, values.verbose ?? false);
    const authoredCollection = requestedCollection || automatic?.collection === true;
    const initial = automatic ?? (command === 'render' && (isSvgExportFormat(format) || terminal) && !authoredCollection
      ? validate(source) : undefined);
    const collection = authoredCollection || (command === 'render' && initial?.ok && hasAutomaticVisualPages(initial.diagram, format));
    if (validationOnly) {
      const result = collection ? automatic ?? validateDocumentSet(source, { sourceName: cliSourceId(input) }) : initial ?? validate(source);
      return { kind: collection ? 'document set' : 'diagram', ok: result.ok, diagnostics: result.diagnostics };
    }
    if (!scxml && values['scxml-profile'] !== undefined) throw new Error('--scxml-profile applies to SCXML.');
    if (!xmi && values['xmi-dialect'] !== undefined) throw new Error('--xmi-dialect applies to XMI.');
    if (metadata !== undefined && command !== 'render')
      throw new Error('--metadata and --no-metadata apply to render.');
    const dialect = z.enum(xmiDialects).default('star').parse(values['xmi-dialect']);

    const exportSelection = (): Pick<DocumentExportOptions, 'collisions' | 'pages' | 'page' | 'document'> => ({
      collisions: z.enum(['number', 'error', 'overwrite']).optional().parse(values.collisions),
      pages: z.enum(['auto', 'all', 'whole']).optional().parse(values.pages),
      page: values.page === undefined ? undefined : Number(values.page),
      document: values.document === undefined || !/^\d+$/.test(values.document) ? values.document : Number(values.document),
    });

    if (html) {
      const { pages, ...selection } = exportSelection();
      if (pages === 'all') throw new RangeError('HTML has one classifier catalog per document; visual grids do not split catalogs.');
      if (values.output && outputDirectory) throw new Error('Choose -o PATH or --output-dir PATH.');
      const requestedPath = values.output ?? (input === '-' ? undefined : input.replace(/\.[^./\\]+$/, '') + '.html');
      const directory = outputDirectory ?? (requestedPath && dirname(requestedPath));
      if (directory === undefined) throw new Error('Linked HTML catalogs need -o PATH or --output-dir PATH for their pages and assets.');
      const checked = automatic ?? validateDocumentSet(source, { sourceName: input === '-' ? '<stdin>' : input });
      if (!checked.ok || !checked.documentSet) throw new DiagramError(checked.diagnostics, checked.logs);
      const results = await exportHtmlDocuments(checked.documentSet, { ...selection, pages, metadata, renderer, smetana, graphviz,
        baseName: requestedPath ? basename(requestedPath, extname(requestedPath)) : 'diagram',
        overrideNames: values.output !== undefined, overview: !values['html-no-overview'] });
      const target = resolve(directory);
      const destinations = results.flatMap(catalog => catalog.files.map(file => {
        const path = resolve(target, file.fileName);
        const local = relative(target, path);
        if (!local || local === '..' || local.startsWith('../') || local.startsWith('..\\') || isAbsolute(local))
          throw new Error('Catalog output must remain inside its requested directory.');
        return { text: file.text, path };
      }));
      // Generate and check all selected catalogs before opening an output.
      for (const { text, path } of destinations) await write(text, path, values.overwrite);
      const emitted = new Map([...checked.diagnostics, ...results.flatMap(result => result.diagnostics)].map(row => [JSON.stringify(row), row]));
      for (const diagnostic of emitted.values()) stderr(formatDiagnostic(diagnostic) + '\n');
      for (const catalog of results) stderr(
        `Exported ${catalog.classifierCount} classifiers, ${catalog.files.length} files → ${resolve(target, catalog.artifact.fileName)}\n`);
      return;
    }

    if (freshness && metadata !== false && (format === 'svg' || format === 'png')) {
      if (values.output && outputDirectory) throw new Error('Choose -o PATH or --output-dir PATH.');
      const packet = requestedPacket || automatic?.collection === true;
      if (automatic && !automatic.ok) throw new DiagramError(automatic.diagnostics, automatic.logs);
      const single = packet ? undefined : initial ?? validate(source);
      if (single && (!single.ok || !single.diagram)) throw new DiagramError(single.diagnostics, single.logs);
      const checked = packet ? automatic ?? validateDocumentSet(source, { sourceName: input === '-' ? '<stdin>' : input })
        : validateDocumentSet(single!.diagram);
      if (!checked.ok || !checked.documentSet) throw new DiagramError(checked.diagnostics, checked.logs);
      for (const row of single?.diagnostics ?? checked.diagnostics) stderr(formatDiagnostic(row) + '\n');
      // Trace sidecars are observations of this run, so a debug render
      // executes its measurement pass even when the SVG cache could hit.
      if (!checked.documentSet.documents.some(entry => entry.diagram.exportOptions?.layoutTrace)) {
        const path = values.output ?? (input === '-' ? undefined : input.replace(/\.[^./\\]+$/, '') + '.' + format);
        // Freshness checks read attachments written by preceding inputs.
        await beforeWrite?.();
        await renderFreshFiles(checked.documentSet, {
          ...exportSelection(), format, renderer, smetana, graphviz, path, pngPresentation,
          scale: values.scale === undefined ? 1 : Number(values.scale),
          outputDirectory, collection: packet, explicitOutput: values.output !== undefined, stdoutMultiplex: delimiter !== undefined,
        }, writeFrame,
        row => stderr(formatDiagnostic(row) + '\n'), message => stderr(message + '\n'));
        return;
      }
    }

    if (collection) {
      const checked = automatic ?? validateDocumentSet(source, { sourceName: input === '-' ? '<stdin>' : input });
      if (command === 'validate') return { kind: 'document set', ok: checked.ok, diagnostics: checked.diagnostics };
      if (!checked.ok || !checked.documentSet) throw new DiagramError(checked.diagnostics);
      if (command === 'compile') {
        await write(JSON.stringify(checked.documentSet, null, 2) + '\n', values.output, values.overwrite);
        return;
      }
      if (values.output && outputDirectory) throw new Error('Choose -o PATH or --output-dir PATH.');
      const target = outputDirectory ?? (values.output ? dirname(values.output) : input === '-' ? undefined : dirname(input));
      const name = values.output ?? (input === '-' ? 'diagram' : input);
      const options: DocumentExportOptions = {
        format: z.enum(exportFormats).parse(format), renderer, metadata, smetana, graphviz, pngPresentation,
        baseName: basename(name, extname(name)),
        overrideNames: values.output !== undefined,
        ...exportSelection(),
      };
      const plan = planDocumentExports(checked.documentSet, options);
      const descriptors = [...plan.descriptors()];
      if (descriptors.length > 1 && target === undefined && delimiter === undefined) {
        if (terminal && !requestedPacket && automatic?.collection !== true)
          throw new Error('Multiple text pages need -o PATH; select --page for stdout.');
        throw new Error('Multiple document outputs need -o PATH or --output-dir PATH, or select --document or --page for stdout.');
      }
      const destinations = new Map(descriptors.map(({ artifact }, index) => {
        if (values.output && descriptors.length === 1) return [artifact.number, values.output];
        if (terminal && values.output && !requestedPacket && automatic?.collection !== true) {
          const extension = extname(values.output);
          const stem = extension ? values.output.slice(0, -extension.length) : values.output;
          return [artifact.number, index === 0 ? values.output : stem + '_' + String(index).padStart(3, '0') + extension];
        }
        if (target === undefined) return [artifact.number, undefined];
        const output = resolve(target, artifact.fileName);
        const local = relative(resolve(target), output);
        if (local === '' || local === '..' || local.startsWith('../') || local.startsWith('..\\') || isAbsolute(local))
          throw new Error('Document output name must remain inside its output directory.');
        return [artifact.number, output];
      }));
      for (const row of checked.diagnostics) stderr(formatDiagnostic(row) + '\n');
      if (isTextExportFormat(options.format)) {
        for await (const result of iterateTextDocumentExports(checked.documentSet, { ...options, format: options.format })) {
          const path = destinations.get(result.artifact.number);
          await writeFrame(result.text, path);
          for (const row of result.diagnostics.filter(row => row.code === 'terminal-reflow' || row.code === 'graphviz-fallback' || row.code.startsWith('sequence-parallel-')))
            stderr(formatDiagnostic(row) + '\n');
          if (path) stderr(`Rendered ${result.columns} × ${result.rows} cells → ${path}\n`);
        }
      } else if (options.format === 'scxml' || options.format === 'xmi') {
        const settings = { ...options, maxExports: 1000 };
        const results = options.format === 'xmi'
          ? await exportXmiDocuments(checked.documentSet, { ...settings, dialect })
          : await exportScxmlDocuments(checked.documentSet, {
            ...settings, profile: z.enum(scxmlProfiles).default('diagram').parse(values['scxml-profile']),
          });
        for (const result of results) {
          await writeFrame(result.xml, destinations.get(result.artifact.number));
          for (const row of result.diagnostics) stderr(formatDiagnostic(row) + '\n');
        }
      } else {
        const drawing = options.format ?? 'svg';
        if (!isSvgExportFormat(drawing)) throw new Error('Output format must be ' + exportFormats.join(', ') + '.');
        const scale = values.scale === undefined ? 1 : Number(values.scale);
        for await (const result of iterateDocumentExports(checked.documentSet, options)) {
          const data = await encodeSvgExport(result.svg, drawing, scale);
          const path = destinations.get(result.artifact.number);
          await writeEncoded(data, path);
          await writeTrace(result.layoutTrace,path);
          const units = data.outputUnits === 'Visio inches' ? ' in' : data.outputUnits === 'TeX big points (1/72 inch)' ? ' pt' : '';
          if (path && units) stderr(`Rendered ${data.width} × ${data.height}${units} → ${path}\n`);
          for (const row of result.diagnostics) stderr(formatDiagnostic(row) + '\n');
        }
      }
      return;
    }
    if (command === 'validate') {
      const { ok, diagnostics } = initial ?? validate(source);
      return { kind: 'diagram', ok, diagnostics };
    }
    const atSource = (diagnostic: Parameters<typeof formatDiagnostic>[0]) => ({
      ...diagnostic,
      ...(diagnostic.location && {
        location: { ...diagnostic.location, file: diagnostic.location.file ?? (input === '-' ? '<stdin>' : input) },
      }),
    });
    if (scxml || xmi) {
      let result: ReturnType<typeof exportScxml> | ReturnType<typeof exportXmi>;
      try {
        if (automatic && !automatic.ok) throw new DiagramError(automatic.diagnostics);
        const model = automatic?.diagram ?? source;
        result = xmi ? exportXmi(model, { dialect, metadata }) : exportScxml(model, {
          profile: z.enum(scxmlProfiles).default('diagram').parse(values['scxml-profile']), metadata,
        });
      } catch (error) {
        if (error instanceof DiagramError) throw new DiagramError(error.diagnostics.map(atSource));
        throw error;
      }
      const output = values.output ?? (input === '-' ? undefined : input.replace(/\.[^./\\]+$/, '') + '.' + format);
      await write(result.xml, output, values.overwrite);
      if (result.diagnostics.length || automatic?.diagnostics.length) {
        const diagnostics = [...(automatic?.diagnostics ?? []), ...result.diagnostics].map(atSource);
        stderr((values.json ? JSON.stringify({ diagnostics })
          : diagnostics.map(formatDiagnostic).join('\n')) + '\n');
      }
      return;
    }
    const { ok, diagram: model, diagnostics } = initial ?? validate(source);
    const located = diagnostics.map(atSource);
    if (!ok || !model) throw new DiagramError(located);
    for (const diagnostic of located) stderr(formatDiagnostic(diagnostic) + '\n');

    if (command === 'compile') {
      await write(JSON.stringify(model, null, 2) + '\n', values.output, values.overwrite);
      return;
    }
    const defaultOutput = input === '-' ? undefined : input.replace(/\.[^./\\]+$/, '') + `.${exportExtension(format)}`;
    const output = values.output ?? defaultOutput;
    if (isTextExportFormat(format)) {
      const result = await renderText(model, { format,smetana,graphviz });
      await write(result.text, output, values.overwrite);
      for (const row of result.diagnostics.filter(row => row.code === 'terminal-reflow' || row.code === 'graphviz-fallback' || row.code.startsWith('sequence-parallel-')))
        stderr(formatDiagnostic(row) + '\n');
      if (output) stderr(`Rendered ${result.columns} × ${result.rows} cells → ${output}\n`);
      return;
    }
    if (!isSvgExportFormat(format))
      throw new Error('Output format must be ' + exportFormats.join(', ') + '.');
    const image = await render(model, drawingExportOptions(format, { renderer, metadata, smetana, graphviz, pngPresentation }));
    for (const row of image.diagnostics.filter(row => row.code === 'graphviz-fallback' || row.code.startsWith('sequence-parallel-'))) stderr(formatDiagnostic(row) + '\n');
    const scale = values.scale === undefined ? 1 : Number(values.scale);
    const encoded = await encodeSvgExport(image.svg, format, scale);
    const { width, height, outputUnits } = encoded;
    const units = outputUnits === 'Visio inches' ? ' in' : outputUnits ? ' pt' : '';
    await writeEncoded(encoded, output);
    await writeTrace(image.layoutTrace,output);
    if (output) stderr(`Rendered ${width} × ${height}${units} → ${output}\n`);
  };

  if (!batchCommand) {
    const statistics = observe([input]);
    try { await statistics.track(input, 'execute', () => runInput(input)); }
    finally { await completeRun(statistics); }
    return;
  }
  const selection = await selectCliInputs(positionals.slice(1), { exclude: values.exclude, recursive: values.recursive, module: values.module });
  if (selection.files.length > 1 && values.output)
    throw new Error('Multiple inputs need their own outputs. Use --output-dir for batch rendering.');
  // PlantUML Command line, “Output Directory”. A relative destination
  // follows each input in a batch. https://plantuml.com/command-line
  const outputFor = (file: string) => selection.batch && values['output-dir'] !== undefined
    ? resolve(dirname(file), values['output-dir']) : values['output-dir'];
  const reportText = (file: string, diagnostics: Diagnostic[]): string => diagnostics.map(row => {
    const location = row.location;
    const origin = location && { ...location, file: !location.file || location.file === file ? cliSourceId(file) : location.file };
    return cliDiagnostic(report === 'default' || !origin ? row : { ...row, location: origin }, report);
  }).join('\n');
  const statistics = observe(selection.files);
  try {
    if (command === 'render' && values['check-before-run']) {
      if (input === '-') throw new Error('--check-before-run requires local files. Use validate - before piping a render.');
      let valid = true;
      // Check every input before opening any output path, including when
      // stop-on-error also applies to the subsequent render pass.
      // https://plantuml.com/command-line
      const attempts = orderedCliJobs(selection.files, jobs, file => statistics.track(file, 'preflight',
        () => runInput(file, outputFor(file), true), result => result?.ok === true));
      for await (const { input: file, result: checked } of attempts) {
        const result: Validation = checked.status === 'fulfilled' ? checked.value!
          : { kind: 'diagram', ok: false, diagnostics: inputDiagnostics(checked.reason) };
        if (result.ok) continue;
        valid = false;
        stderr((values.json ? JSON.stringify({ ok: false, file, diagnostics: result.diagnostics }) :
          reportText(file, result.diagnostics)) + '\n');
      }
      if (!valid) {
        process.exitCode = 1;
        return;
      }
    }
    const results: { file: string; ok: boolean; diagnostics: Diagnostic[] }[] = [];
    const attempts = orderedCliJobs(selection.files, values['stop-on-error'] ? 1 : jobs,
      (file, beforeWrite) => statistics.track(file, 'execute',
        () => runInput(file, outputFor(file), false, beforeWrite), result => result?.ok ?? true));
    for await (const { input: file, result: attempt } of attempts) {
      let result: Validation | undefined;
      if (attempt.status === 'fulfilled') result = attempt.value;
      else {
        const error = attempt.reason;
        if (!selection.batch && (values.json || report === 'default')) throw error;
        const diagnostics = inputDiagnostics(error);
        if (command === 'render') {
          process.exitCode = 1;
          stderr(values.json ? JSON.stringify({ ok: false, file, diagnostics }) + '\n' :
            (report === 'default' ? file + ': ' : '') + reportText(file, diagnostics) + '\n');
          if (values['stop-on-error']) break;
          continue;
        }
        result = { kind: 'diagram', ok: false, diagnostics };
      }
      if (!result) continue;
      const { ok, diagnostics, kind } = result;
      if (!ok) process.exitCode = 1;
      if (selection.batch) results.push({ file, ok, diagnostics });
      if (values.json && !selection.batch) process.stdout.write(JSON.stringify({ ok, diagnostics }, null, 2) + '\n');
      else if (!values.json) {
        if (report !== 'default' && diagnostics.length) process.stdout.write(reportText(file, diagnostics) + '\n');
        else {
          if (ok || selection.batch) process.stdout.write(`${selection.batch ? file + ': ' : ''}${ok ? 'Valid' : 'Invalid'} ${kind}\n`);
          if (!ok) stderr(reportText(file, diagnostics) + '\n');
        }
      }
      if (!ok && values['stop-on-error']) break;
    }
    if (values.json && selection.batch && command === 'validate')
      process.stdout.write(JSON.stringify({ ok: results.every(row => row.ok), results }, null, 2) + '\n');
  } finally {
    await completeRun(statistics);
  }
}

await main().catch((error: unknown) => {
  const diagnostics = error instanceof SemanticDataError ? error.diagnostics
    : error instanceof NativeValidationWorkLimitError ? [error.diagnostic] : undefined;
  if (diagnostics) {
    const inconclusive = diagnostics.every(diagnostic => diagnostic.category === 'inconclusive');
    if (process.argv.includes('--json')) {
      stderr(JSON.stringify({
        status: inconclusive ? 'inconclusive' : 'rejected',
        nativeConformance: 'unverified', fullModelValidation: false, diagnostics,
      }) + '\n');
    } else {
      for (const diagnostic of diagnostics) stderr(`${diagnostic.code}: ${diagnostic.message}\n`);
    }
    process.exitCode = inconclusive ? 2 : 1;
    return;
  }
  if (error instanceof SourceDecodingError) {
    stderr(process.argv.includes('--json')
      ? JSON.stringify({ ok: false, diagnostics: [error.diagnostic] }) + '\n' : formatDiagnostic(error.diagnostic) + '\n');
  } else if (error instanceof ImageMetadataError && process.argv.includes('--json')) {
    stderr(JSON.stringify({ ok: false, diagnostics: [imageMetadataDiagnostic(error, '$')] }) + '\n');
  } else if (error instanceof DiagramError && process.argv.includes('--json')) {
    stderr(JSON.stringify({ ok: false, diagnostics: error.diagnostics }) + '\n');
  } else {
    stderr((error instanceof Error ? error.message : String(error)) + '\n');
  }
  process.exitCode = 1;
});
