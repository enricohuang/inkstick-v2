import { colorModes } from './model.js';
import { maxHtmlBytes, maxHtmlFiles } from './export/html.js';

/** PlantUML “Common Commands” supplies document annotations, scale and
 * framing syntax. Apply export sizing to the completed measured drawing.
 * https://plantuml.com/commons */
export const documentExportCapabilities = {
  sourceNotices: {
    field: 'notices', source: 'Legacy Padding and ParticipantPadding or brace-free Activity scope warnings can produce notices.',
    canonical: 'Ordered DocumentText entries share the page and preserve their physical origins. Repeated warnings use their first emitted block text.',
    documentFormat: 'An annotation accepts plain or Creole format and uses the renderer’s own caption measurements.',
    readerBoundary: 'Source notices depend on the active reader and use a dedicated presentation block.',
    reference: 'docs/document-captions.md#legacy-source-notices', evidence: 'examples/legacy-padding-notices.ink',
  },
  pageBorders: {
    source: ['skinparam diagramBorderColor COLOR', 'skinparam diagramBorderThickness WIDTH', 'nested skinparam diagram BorderColor/BorderThickness'],
    canonical: 'pageStyle.border supplies color, stroke gradient, width, line, dash and roughness. Builders use pageBorder(options).',
    semantics: 'The measured sheet includes the title and frame. A physical grid crops the resulting view and can add its own splitter border.',
    sourceValues: 'Unsigned decimals allow fractional widths. Zero suppresses border ink.',
    gaps: ['Exact native border and physical crop dimensions'], reference: 'docs/page-borders.md',
  },
  mainframes: {
    source: 'Use mainframe LABEL for the last heading in the source document context.',
    canonical: 'mainframe accepts label, style, headerStyle and labelTextStyle. Builders use mainframe(label, options).',
    semantics: 'The frame encloses the body. Document title, heading, legend, caption and footer keep their independent placement.',
    styles: 'The mainframe CSS role targets the frame, with separate paint and heading font fields.',
    gaps: ['Exact native frame dimensions in every view'], reference: 'docs/mainframes.md',
  },
  exportSizing: {
    field: 'exportOptions', fields: ['scale', 'dpi', 'pages'], scaleFields: ['width', 'height', 'maxFactor'],
    source: ['scale FACTOR', 'scale NUMERATOR/DENOMINATOR', 'scale WIDTH width', 'scale HEIGHT height', 'scale WIDTH*HEIGHT',
      'scale max WIDTH width', 'scale max HEIGHT height', 'scale max WIDTH*HEIGHT', 'skinparam dpi DPI'],
    semantics: 'Measure the logical scene first. Apply the chosen fit or factor and then DPI. Physical pages crop the scaled sheet.',
    gaps: ['Exact native raster allocation limits'], reference: 'docs/export-sizing.md',
  },
  svgExport: {
    canonical: 'exportOptions.svg', fields: ['dimensionStyle', 'interactive', 'hoverColor', 'title', 'description', 'textWidths'],
    source: ['!pragma svgSize <U+03A9> XX', 'skinparam svgDimensionStyle true|false', 'skinparam pathHoverColor COLOR',
      '!pragma svgInteractive true|false', '!option svgTitle "Title"', '!option svgDesc "Description"'],
    semantics: 'SVG settings control sizing, accessible text and presentation. Responsive dimensions keep the viewBox and measured physical size.',
    interaction: 'Optional graph focus, sequence link following and path hover apply to the SVG carrier.',
    gaps: ['Native SVG script and style equivalence'], reference: 'docs/document-exports.md#svg-controls',
  },
  textWidthSamples: {
    canonical: 'exportOptions.svg.textWidths maps authored text to measurement samples.',
    semantics: 'The renderer measures the sample with the active font and keeps the original glyph contents.',
    reference: 'docs/svg-text-widths.md',
  },
  pdfText: {
    text: 'The PDF retains selectable text. Decorative repeated paint carries an empty ActualText value so readers select the authored run once.',
    repetitions: 'Independently authored repeated captions and participant headers or footers remain selectable.',
    limits: 'The verified PDF reader coverage is caption selection and embedded fonts.',
    reference: 'docs/pdf-export.md#selectable-captions-and-dash-patterns', evidence: 'examples/document-captions.ink',
  },
  htmlExport: {
    families: ['class'], sdk: ['exportHtml', 'exportHtmlDocuments', 'iterateHtmlDocuments'],
    files: ['index.html', 'classifier-ID.html', 'inkstick.css', 'NOTICE.txt'],
    semantics: 'Generate offline Class documentation with qualified identities, visible members and relationships, and an optional shared overview.',
    options: ['overview', 'metadata'], cli: '--format html and --html-no-overview',
    mcp: 'format html with htmlOverview and metadata returns resources and a file manifest.',
    limits: { files: maxHtmlFiles, bytes: maxHtmlBytes, mcpBytes: 16000000 },
    gaps: ['Documentation for other diagram families'], reference: 'docs/html-catalogs.md',
  },
  colorModes: {
    values: colorModes, canonical: 'Root colorMode projects vector paint after measurement.',
    source: 'Use global skinparam monochrome true, reverse, or false. The final global value supplies the projection.',
    reference: 'docs/document-exports.md#color-presentation',
  },
  colorSchemes: {
    source: 'Use @media (prefers-color-scheme:dark) for supported properties in a style block.',
    canonical: 'Root colorScheme and conditional styleRules.colorScheme use the normal style cascade.',
    colors: ['BackgroundColor', 'LineColor', 'FontColor', 'HyperlinkColor', 'HeadColor'],
    cli: '--dark-mode', reference: 'docs/document-exports.md#color-presentation',
    responsive: 'exportOptions.svg.responsiveColorScheme and --responsive-colors capture both appearance layouts.',
    remaining: ['Other media queries and complete native theme equivalence'],
  },
  // W3C Media Queries Level 5, “Detecting the desire for light or
  // dark color schemes”. Keep the appearance measured independently.
  // https://www.w3.org/TR/mediaqueries-5/#prefers-color-scheme
  responsiveColors: {
    field: 'exportOptions.svg.responsiveColorScheme: true', cli: '--responsive-colors',
    svg: 'The SVG includes separately measured light and dark scenes selected by prefers-color-scheme.',
    static: 'Static export formats use the selected root colorScheme. Metadata keeps the canonical rules.',
    pages: 'Each physical or logical page retains its measured light and dark scene.',
    reference: 'docs/document-exports.md#color-presentation',
  },
  backgrounds: {
    canonical: 'style.background accepts a CSS color or a two-stop linear gradient.',
    source: 'Supported styled boxes, participants, annotations and page backgrounds accept two-stop paint expressions.',
    sourceSeparators: { '-': 'vertical', '|': 'horizontal', '/': 'diagonal-down', '\\': 'diagonal-up' },
    patterns: 'Seeded fill patterns overlay the measured gradient.',
    alpha: 'The gradient keeps CSS stop opacity.',
    unsupported: ['Some compact execution paint and Timing signal gradients have separate reader boundaries.'],
  },
} as const;
