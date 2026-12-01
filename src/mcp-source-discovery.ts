import { maxInlineImageBytes, maxInlineImagePixels, maxInlineImages, maxInlineImageTotalBytes } from './images.js';
import { emojiCatalog, emojiCodes, emojiNames } from './emoji.js';
import { maxMathCharacters, maxMathDepth } from './math.js';
import {
  TimingMessageSchema, TimingPointSchema, TimingTickSchema, TimingTimeFormatSchema, timingModes,
} from './model.js';
import { maxSpriteDimension, maxSpritePixels, maxSprites } from './sprites.js';
import { subdiagramLimits } from './subdiagrams.js';
import { textCapabilities } from './text-capabilities.js';

/** PlantUML Creole, “Image”, “Embedded diagrams”, and “Using icons”.
 * These are measured caption capabilities shared by the SDK and MCP.
 * https://plantuml.com/creole */
export const richTextDiscovery = {
  canonicalFormat: textCapabilities.text.canonicalFormat,
  sourceSelection: 'Compact display markup selects Creole. JSON captions default to literal plain text.',
  inline: ['bold', 'italic', 'monospaced', 'underline', 'strike', 'wave', 'foreground/background colors', 'font sizes',
    'subscript/superscript', 'decimal and U+ Unicode escapes', 'inline links and tooltips', 'tilde escapes', 'bitmap sprites',
    'SVG sprites', 'OpenIconic icons', 'images', 'emoji', 'AsciiMath/TeX mathematics', 'QR codes', 'embedded UML diagrams'],
  blocks: ['tables', 'nested bullet and numbered lists', 'headings', 'titled horizontal rules', 'trees', 'literal code'],
  fonts: ['diagram', 'monospaced'],
  tables: {
    source: '|=Name|=Value|', canonical: 'Version-1 display strings with textFormat creole.',
    semantics: 'Only the opening row supplies the table grid. Each cell has its own caption and paint.',
    diagnostics: 'Malformed paint retains a physical or display origin.',
    reference: 'docs/rich-text.md',
  },
  subdiagrams: {
    field: 'subdiagrams', source: 'Open {{ and close }} around an independently measured UML child.',
    referenceSyntax: '<diagram:ID>', canonical: 'Named {diagram, scale?} entries.',
    semantics: 'A child preserves its own identities, layout and style rules.',
    limits: subdiagramLimits, gaps: ['cross-child links', 'standalone non-UML children'], reference: 'docs/subdiagrams.md',
  },
  qrcodes: {
    engine: 'Project Nayuki MIT QR Code generator', references: ['<qrcode:https://example.org/uml>', '<qrcode:PAYLOAD{scale=2}>', '<qrcode PAYLOAD>'],
    canonical: 'Display strings with textFormat creole.', semantics: 'A measured square retains a four-module quiet border.',
    limits: { minVersion: 1, maxVersion: 40, defaultScale: 3 }, gaps: ['logo overlays'], reference: 'docs/qrcodes.md',
  },
  images: {
    field: 'images', kinds: ['svg', 'raster'], mediaTypes: ['image/svg+xml', 'image/png', 'image/jpeg', 'image/gif'],
    references: ['<img:NAME>', '<img src="NAME">'], semantics: 'Image snapshots lower to canonical resources.',
    loading: 'The SDK can resolve supplied files and URLs. MCP accepts passive preprocess.images snapshots.',
    limits: { images: maxInlineImages, bytes: maxInlineImageBytes, pixels: maxInlineImagePixels, totalBytes: maxInlineImageTotalBytes },
    gaps: ['animated playback'], reference: 'docs/rich-text.md',
  },
  mathematics: {
    engine: 'Bundled MathJax', font: 'Bundled mathematical outline data', references: ['<math>EXPRESSION</math>', '<latex>EXPRESSION</latex>'],
    semantics: 'Convert the caption expression into measured SVG math glyphs.',
    limits: { characters: maxMathCharacters, depth: maxMathDepth }, gaps: ['arbitrary external macros'],
    reference: 'docs/mathematics.md',
  },
  emoji: {
    library: 'Twemoji', glyphs: emojiCodes.length, names: emojiNames.length, catalogEntries: Object.keys(emojiCatalog).length,
    license: 'CC-BY-4.0', listing: 'emoji', references: ['<:smile:>'],
    semantics: 'Named emoji resolve to measured static artwork.', attribution: 'Packaged notices and SVG/PDF/PNG artwork credit.',
    reference: 'docs/rich-text.md',
  },
  icons: {
    library: 'Open Iconic', license: 'MIT', declarations: ['listopeniconic'], references: ['<&check>'],
    listing: 'listopeniconic', semantics: 'Measured icons can take the current caption paint.',
    reference: 'docs/rich-text.md',
  },
  sprites: {
    field: 'sprites', kinds: ['bitmap', 'svg'], declarations: ['sprite $NAME'], references: ['<$NAME>'],
    semantics: 'Named bitmap and static SVG resources travel with the canonical diagram.',
    limits: { sprites: maxSprites, dimension: maxSpriteDimension, pixels: maxSpritePixels }, reference: 'docs/local-sprite.md',
  },
  semantics: 'Both renderers use the measured caption layer, including bound fonts and supplied resources.',
} as const;

/** PlantUML Timing, “Declaring participant” and “Adding constraint”.
 * Keep signal modes and time-coordinate fields discoverable only for
 * an edition that admits Timing diagrams.
 * https://plantuml.com/timing-diagram */
export const timingDiscovery = {
  ruler: textCapabilities.timingRuler,
  styles: {
    field: 'styleClasses', syntax: textCapabilities.timingStyles.signalClasses,
    semantics: 'Signal selectors match measured traces and cell captions independently of their titles.',
    reference: textCapabilities.timingStyles.reference,
  },
  fields: ['duration', 'startTime', 'unit', 'tracks', 'constraints', 'messages', 'notes', 'highlights', 'compact',
    'timeAxis', 'timeAxisStyle', 'timeGridStyle', 'timeFormat', 'timeTicks', 'scale'],
  modes: timingModes,
  trackFields: ['id', 'label', 'mode', 'styleClasses', 'states', 'stateLabels', 'initial', 'changes', 'style', 'signalStyle',
    'initialStyle', 'prelude', 'compact', 'clock', 'range', 'ticks', 'height'],
  clockFields: ['period', 'pulse', 'offset', 'startsAt', 'view'],
  clock: 'A periodic signal retains its offset, optional onset, and explicit sampled or envelope view.',
  binary: 'Binary states use low and high. Intervals can also carry hidden, gap or ambiguous values.',
  ambiguousFields: ['kind', 'states', 'label'],
  ambiguity: 'An ambiguous interval retains each possible state and an optional display label.',
  valueKinds: ['named state', 'numeric analog', 'hidden', 'gap', 'ambiguous'],
  changeFields: ['at', 'state', 'style'],
  pointFields: Object.keys(TimingPointSchema.shape),
  messageFields: Object.keys(TimingMessageSchema.shape),
  constraintFields: ['from', 'to', 'label', 'style'],
  noteFields: ['track', 'at', 'label', 'position', 'shape', 'style'],
  notePositions: ['top', 'bottom'],
  noteShapes: ['folded', 'plain'],
  highlightFields: ['from', 'to', 'label', 'style'],
  timeAxisModes: ['visible', 'hidden', 'manual'],
  timeFormatFields: Object.keys(TimingTimeFormatSchema.shape),
  timeTickFields: Object.keys(TimingTickSchema.shape),
  coordinates: 'Numeric windows and point references remain independent of display dates and labels.',
  reference: 'docs/state-timing-source.md',
} as const;
