import { maxFontFaceBytes, maxFontFacesPerFamily, maxFontFamilies, maxFontRegistryBytes } from './fonts.js';

const guide = 'docs/source-caption-style.md';
const marks = `${guide}#stereotype-labels-and-spots`;
const metrics = `${guide}#alignment-wrap-and-padding`;
const links = `${guide}#rich-links-and-comments`;

/** PlantUML Creole and Common Commands supply the caption markup. A
 * renderer measures its chosen font and keeps links at the measured runs.
 * https://plantuml.com/creole
 * https://plantuml.com/commons */
export const captionCapabilities = {
  displayLinks: {
    source: 'Use [[URL Caption]] for a display link. Extra enclosing brackets can remain literal.',
    canonical: 'Rich caption fields retain their original text. A whole element or member link has a separate carrier.',
    rendering: 'Link and tooltip geometry follows the measured linked caption runs.',
    diagnostics: 'An incomplete display marker can remain literal. Explicit links require a valid target and closing delimiter.',
    reference: links, evidence: 'examples/linked-document-title.ink',
  },
  stereotypeLabels: {
    canonical: 'Ordered stereotype strings or {name,label?,delimiters?} preserve display and selector identities.',
    source: 'Use a supported stereotype group in a structural or Sequence declaration.',
    diagnostics: 'Unclosed or malformed groups retain their physical delimiter locations.',
    reference: marks, evidence: 'examples/sequence-participant-stereotypes-source.ink',
  },
  stereotypeGroups: {
    source: ['class Account <<Domain>> <<Audited>>', 'state Begin <<start>> <<Hot>>'],
    canonical: 'Graph nodes retain their ordered stereotype labels independently of formal profile applications.',
    behavior: 'The source group order governs display and the applicable style selection.',
    diagnostics: 'A malformed later group retains its own source location.', reference: marks, evidence: 'examples/component-source-stereotypes.ink',
  },
  circledCharacters: {
    canonical: 'Use spotStyle for a classifier or participant spot’s glyph, fill and outline.',
    source: 'Supported CircledCharacter font and radius settings select the spot presentation.',
    metrics: 'The renderer measures the glyph and radius with the selected caption font.', reference: marks,
  },
  comments: {
    source: 'Use a whole-line apostrophe or a supported slash-apostrophe comment block.',
    semantics: 'The physical comment reader removes comments before expanding source and keeps literal display apostrophes.',
    origins: 'Retained statements preserve their physical source coordinates and include context.',
    reference: links, gaps: ['Every native interaction between inline markers and source expansion'],
  },
  displayControls: {
    source: 'Use the supported display escapes and percent functions for rows, alignment and tabs.',
    canonical: 'Display text and its style fields describe rows and layout without drawing coordinates.',
    consumers: 'Captions, member rows and supported document text have their own display contexts.',
    preprocessing: 'A display break and a physical preprocessor line break use separate functions.',
    gaps: ['Every native display control in every caption role'], reference: 'docs/display-controls.md',
  },
  spacing: {
    canonical: 'Padding and margin use nonnegative logical units and can select each edge separately.',
    source: 'Supported Padding and Margin CSS properties select their applicable role and family.',
    textPadding: 'A heading inset reserves space for measured text without changing the semantic model.',
    legacy: 'Direct legacy padding can add a located source notice.',
    boundaries: 'Scope rules determine each setting’s receiving caption or enclosing shape.', reference: 'docs/text-padding.md',
  },
  alignment: {
    canonical: 'TextStyle.alignment selects left, center or right for the measured rows.',
    source: 'Apply the supported HorizontalAlignment property or family-specific caption alignment.',
    values: 'A block can have its own placement while its inner rows use a separate text alignment.', reference: metrics,
  },
  wrapping: {
    canonical: 'TextStyle.wrapWidth specifies the available logical width. Zero keeps authored row breaks.',
    source: 'Use supported MaximumWidth and message wrapping controls.',
    values: 'The active role measures the same selected font when wrapping and drawing its rows.', reference: metrics,
  },
  hyperlinkTargets: {
    source: 'Use the supported quoted target and tooltip syntax when a URL contains spaces or delimiters.',
    canonical: 'A link retains href, tooltip and optional target. The applicable base URL resolves relative links.',
    rendering: 'Link metadata follows its measured rows through wrapping and output conversion.',
    reference: links, evidence: 'examples/relationship-url-suffixes.ink',
  },
  registeredFonts: {
    canonical: 'fonts records captured faces by family, and fontAliases supplies optional one-hop names.',
    helpers: ['fontFace(bytes, {weight?,italic?})', 'fontFamily([bytesOrFace], {license?,source?})'],
    aliases: 'A logical alias can select the diagram face, mono face, or a captured family.',
    references: ['diagram', 'mono', 'registered family name', 'logical font alias'],
    source: ['skinparam defaultFontName NAME', 'roleFontName NAME', 'CSS FontName NAME', '<font:NAME>', '<font name="NAME">'],
    loading: 'Supply canonical snapshots or trusted CLI fonts. MCP accepts in-memory font snapshots.',
    limits: { faceBytes: maxFontFaceBytes, totalBytes: maxFontRegistryBytes, families: maxFontFamilies, facesPerFamily: maxFontFacesPerFamily },
    exports: 'Each artifact embeds or measures supported captured fonts using its own output carrier, retaining applicable notices.',
    gaps: ['Variable axes, collections and native system font equivalence'], reference: 'docs/font-snapshots.md',
  },
} as const;
