import { readFileSync } from 'node:fs';
import { authoringFamilySource, authoringMetadata } from '../authoring-context.js';
import { GraphBuilder } from '../builder.js';
import { validate, validateSource } from '../compile.js';
import { DiagramError, type Diagnostic } from '../diagnostics.js';
import type { GraphDiagram } from '../model.js';
import { render } from '../render.js';
import { getRenderingBackend, type RenderOptions } from '../render/backend.js';
import { svgBundledFontNotices } from '../render/svg-fonts.js';
import { escapeXml, monoTextMetrics } from '../render/text.js';
import { richDocumentPlainText } from '../rich-blocks.js';
import { isCatalogClassifier, isCatalogContext, projectHtmlCatalog } from './html-catalog.js';

export { htmlClassifierKinds } from './html-catalog.js';

export const maxHtmlBytes = 128_000_000;
export const maxHtmlFiles = 5_000;

export interface HtmlOptions extends RenderOptions {
  overview?: boolean;
  maxBytes?: number;
}

export interface HtmlFile {
  fileName: string;
  mimeType: 'text/html' | 'text/css' | 'text/plain';
  text: string;
  entityId?: string;
}

export interface HtmlResult {
  format: 'html';
  mimeType: 'text/html';
  model: GraphDiagram;
  files: HtmlFile[];
  classifierCount: number;
  relationshipCount: number;
  diagnostics: Diagnostic[];
}

function shell(title: string, body: string, metadata: string): string {
  return '<!doctype html>\n<html lang="en"><head><meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width,initial-scale=1"><title>' + escapeXml(title) +
    '</title><link rel="stylesheet" href="inkstick.css"></head><body>' +
    '<header><a href="index.html">Classifier catalog</a></header><main>' + body +
    '</main><footer><a href="NOTICE.txt">Font and third-party notices</a></footer>' +
    metadata + '</body></html>\n';
}

function stylesheet(options: HtmlOptions, format: GraphDiagram['textFormat']): string {
  const { text } = getRenderingBackend(options.renderer, format);
  const mono = monoTextMetrics();
  const fontFace = (font: typeof mono) => `@font-face{font-family:'${font.family}';src:url(data:font/ttf;base64,${font.embeddedFont}) format('truetype')}\n`;
  return '/* Bundled fonts and their notices are in NOTICE.txt. */\n' + fontFace(text) + fontFace(mono) +
    `body{margin:0;background:#faf9f6;color:#263449;font:18px/1.55 '${text.family}',sans-serif}\n` +
    'header,footer{padding:1rem 2rem;background:#e9f1f5}\n' +
    'main{max-width:1100px;margin:auto;padding:2rem}h1{font-size:2rem;line-height:1.2}h2{font-size:1.35rem}\n' +
    'a{color:#245b82;text-underline-offset:.2em}a:focus-visible{outline:3px solid #e8a54b;outline-offset:4px}\n' +
    'section{margin:2rem 0}li{margin:.5rem 0;overflow-wrap:anywhere}.kind,.breadcrumb,.detail{color:#647083}.kind{font-size:.9em}\n' +
    '.catalog{list-style:none;padding:0}.catalog li{padding:.75rem 1rem;border-left:3px solid #9fbecf;background:#edf4f7}\n' +
    '.relation-kind{font-weight:bold}.cardinality{white-space:nowrap}\n' +
    `code{font-family:'${mono.family}',monospace;font-size:.88em;white-space:pre-wrap}.static{text-decoration:underline}\n` +
    '.overview svg{max-width:100%;height:auto}@media print{body,header,footer{background:white}main{padding:0}a{color:inherit}}\n';
}

let notices: string | undefined;
function catalogNotices(): string {
  const license = (name: string) => readFileSync(new URL('../../' + name, import.meta.url), 'utf8');
  return notices ??= [
    license('THIRD_PARTY_NOTICES.md'),
    'Excalidraw MIT License\n\n' + license('third_party/excalidraw/LICENSE'),
    'Open Color MIT License\n\n' + license('third_party/open-color/LICENSE'),
    svgBundledFontNotices(),
  ].join('\n\n') + '\n';
}

const htmlFamilyError: Diagnostic = {
  severity: 'error', code: 'html-family', path: 'type', message: 'HTML classifier documentation requires a class diagram.',
  hint: 'Select a Class document for the classifier catalog.',
};

/** PlantUML command-line documentation lists experimental HTML output.
 * Build a local classifier index from canonical data and a shared measured
 * overview, with fonts and notices packaged alongside the entry pages.
 * https://plantuml.com/command-line */
export async function exportHtml(input: unknown, options: HtmlOptions = {}): Promise<HtmlResult> {
  if (options.overview !== undefined && typeof options.overview !== 'boolean') throw new RangeError('HTML overview must be a boolean.');
  if (options.metadata !== undefined && typeof options.metadata !== 'boolean') throw new RangeError('HTML metadata must be a boolean.');
  const maximum = options.maxBytes ?? maxHtmlBytes;
  if (!Number.isSafeInteger(maximum) || maximum < 1 || maximum > maxHtmlBytes)
    throw new RangeError(`HTML maxBytes must be a positive safe integer through ${maxHtmlBytes}.`);
  const source = typeof input === 'string' ? validateSource(input, options.preprocess) : undefined;
  const checked = source?.result ?? validate(input instanceof GraphBuilder ? input.build() : input, options.preprocess);
  if (!checked.ok || !checked.diagram) throw new DiagramError(checked.diagnostics, checked.logs);
  const model = checked.diagram;
  const locate = (diagnostics: Diagnostic[]) => source?.locate(diagnostics) ?? diagnostics;
  if (model.type !== 'class') {
    const diagnostic = { ...htmlFamilyError, ...authoringFamilySource(model) };
    throw new DiagramError([...checked.diagnostics, ...locate([diagnostic])], checked.logs);
  }
  const classifiers = model.nodes.filter(isCatalogClassifier);
  if (classifiers.length + 3 > maxHtmlFiles)
    throw new RangeError(`HTML catalogs are limited to ${maxHtmlFiles} files. Split the Class model into separate documents.`);

  const css: HtmlFile = { fileName: 'inkstick.css', mimeType: 'text/css', text: stylesheet(options, model.textFormat) };
  const notice: HtmlFile = { fileName: 'NOTICE.txt', mimeType: 'text/plain', text: catalogNotices() };
  // WHATWG HTML §4.12.3. Template contents are parsed as an inert fragment.
  // Escape the JSON as text so literal markup cannot create child elements.
  // https://html.spec.whatwg.org/multipage/scripting.html#the-template-element
  const packet = options.metadata ? '<template id="inkstick-source" data-format="json">' +
    escapeXml(JSON.stringify({ version: 1, producer: 'inkstick', model, renderer: options.renderer ?? 'inkstick', ...authoringMetadata(model) })) +
    '</template>' : '';
  const exceeded = () => new RangeError(`HTML catalogs are limited to ${maximum} UTF-8 bytes. Omit metadata/overview or split the model.`);
  let bytes = Buffer.byteLength(css.text) + Buffer.byteLength(notice.text);
  if (bytes + Buffer.byteLength(packet) * (classifiers.length + 1) > maximum) throw exceeded();

  const catalog = projectHtmlCatalog(model, classifiers);
  const image = options.overview === false ? undefined : await render(model, { ...options, metadata: false });
  const overview = image ? '<section class="overview" aria-label="Class diagram">' + image.svg + '</section>' : '';
  const plain = model.textFormat === 'creole' ? richDocumentPlainText : (value: string) => value;
  const heading = plain(model.title) || 'Classifier catalog';
  const files: HtmlFile[] = [];
  function add(file: HtmlFile): void {
    bytes += Buffer.byteLength(file.text);
    if (bytes > maximum) throw exceeded();
    files.push(file);
  }
  add({ fileName: 'index.html', mimeType: 'text/html',
    text: shell(heading, '<h1>' + escapeXml(heading) + '</h1>' + overview + catalog.index, packet) });
  for (const page of catalog.pages) add({ fileName: page.fileName, entityId: page.entityId, mimeType: 'text/html',
    text: shell(page.title, page.body, packet) });
  files.push(css, notice);

  const diagnostics = [...checked.diagnostics];
  if (model.nodes.some(node => !isCatalogContext(node))) diagnostics.push(...locate([{
    severity: 'warning', code: 'html-context', path: 'nodes',
    message: 'Non-classifier nodes remain in the overview and canonical model without separate pages.',
    hint: 'Use classifier IDs for catalog entries.',
  }]));
  return { format: 'html', mimeType: 'text/html', model, files, classifierCount: classifiers.length,
    relationshipCount: catalog.relationshipCount, diagnostics };
}
