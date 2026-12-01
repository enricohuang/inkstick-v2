const guide = 'docs/source-paint.md';
const paths = `${guide}#paths-heads-and-captions`;
const symbols = `${guide}#symbols-and-fills`;
const scopes = `${guide}#selectors-and-cascade`;

/** PlantUML Style Evolution documents source selectors. Use the final
 * role and paint independently of the UML relationship's semantic ends.
 * https://plantuml.com/style-evolution
 * https://plantuml.com/class-diagram */
export const paintCapabilities = {
  captionPlacement: {
    canonical: 'A caption remains attached to its canonical edge.',
    layout: 'Measured caption corridors reserve space beside the selected route.',
    rendering: 'Each renderer uses its active text metrics and draws the clipped or fitted caption along the authored connection.',
    reference: paths, evidence: 'examples/relationship-reading.ink',
  },
  compactSymbolPaints: {
    source: ['CSS circle/start/end/stop', 'circle { start/end/stop }', 'State history/history*', 'State fork/join',
      'CSS activityBar', 'unqualified ActivityBarColor'],
    canonical: 'Compact symbol fills and outlines use the existing style roles.',
    roles: 'Distinct start, end, History, synchronization and branch symbols receive their own active rules.',
    diagnostics: 'Recognized inactive role paint retains located diagnostics.',
    reference: 'docs/compact-circle-paints.md', evidence: 'examples/source-history-glyph-paints.ink',
  },
  interfaceFills: {
    fields: ['interfaces.fills.source', 'interfaces.fills.middle', 'interfaces.fills.target'], paintFields: ['background', 'fill'],
    source: 'Use supported style settings or canonical fills for compact interface decorations.',
    semantics: 'The fill selects the visible compact contour while retaining the connector endpoints.', reference: symbols,
  },
  foregroundValues: {
    fields: ['TextStyle.color', 'TextStyle.hyperlinkColor', 'linkOptions.color'],
    source: 'Choose a literal foreground color or a supported contrast choice.',
    conditions: 'A conditional foreground resolves against its owning surface or page.',
    canonical: 'Text and hyperlink foreground values keep their selected style and measured bounds.',
    reference: symbols, evidence: 'examples/document-foreground-source.ink',
  },
  strokeWidths: {
    canonical: 'Use a finite nonnegative width on the applicable outline or shaft.',
    source: 'A supported line thickness or border setting selects the measured stroke.',
    diagnostics: 'Invalid or inactive widths produce the applicable located diagnostics.', reference: paths,
  },
  shadows: {
    canonical: 'A shadow distance decorates the measured contour. Zero disables it.',
    source: 'Use supported Shadowing role and skin settings.',
    appearance: 'Both renderers use the resolved silhouette bounds and keep the relationship receptions on the owner.', reference: symbols,
  },
  strokeGradients: {
    fields: ['strokeGradient', 'headGradient'],
    canonical: 'Select a two-stop shaft gradient and an independent head gradient.',
    source: 'Supported color pairs select the gradient along the written shaft or head.',
    limits: 'Only the admitted paint carriers and roles support gradient lowering.', reference: paths,
  },
  arrowheads: {
    canonical: 'Canonical head color and angle or end notation retain their route and semantic direction.',
    source: 'Use the supported arrowhead style settings and explicit end glyphs.',
    limits: 'An inactive family or role keeps its ordinary glyph styling.', reference: paths,
  },
  nodePaint: {
    fields: ['style.background', 'style.color', 'style.line', 'style.strokeGradient', 'style.text.color',
      'headerFillStyle.background', 'headerTextStyle.color'],
    source: ['#COLOR ##[bold/dashed/dotted]COLOR', '#COLOR;back:COLOR;header:COLOR;line:COLOR;line.bold/dashed/dotted;text:COLOR',
      '<<FIRST>> #PAINT <<SECOND>> #PAINT'],
    semantics: 'Background, outline, header and text paint remain independent.',
    boundaries: 'The active declaration reader selects the available inline paint fields.', reference: symbols,
  },
  compactPaints: {
    source: ['A -- B #teal:Caption', 'A -- B #227788: Caption: Details', 'A -- B #teal;line.dashed;text:navy : Caption'],
    semantics: 'A complete compact paint token supplies its properties before the following caption delimiter.', reference: paths,
  },
  familyScopes: {
    syntax: ['implicit classDiagram/objectDiagram styles', 'family root/element roles', 'map/json roles and nested header scopes'],
    canonical: 'Diagram, element and role filters select the active style rules.',
    semantics: 'Common Class and Object drawing roles can share styles while their own panel styles remain scoped.',
    reference: scopes, gaps: ['All native mixed family style scopes'],
  },
  cssScopes: {
    syntax: ['repeated family/role/root/element wrappers', 'quoted role and selector alternatives', 'literal space-bearing class names',
      '.hot * UML entity scopes', 'explicit empty CSS keys'],
    canonical: 'The compiled style rule preserves the relevant family and target role filters.',
    semantics: 'Source selectors retain their priority before local paint is applied.',
    gaps: ['Full CSS and native selector grammar'], reference: scopes,
  },
  parallelArrows: {
    canonical: 'Parallel shaft sets share one canonical relation and its exact endpoint identities.',
    activity: 'Supported workflow paint options can request simultaneous visible strokes.',
    separation: 'Measured shaft spacing reserves enough room between parallel strokes.',
    structural: 'Structural views use their applicable end glyphs and source routing.',
    renderers: 'Both drawing styles preserve seeded stroke paint and route geometry.', reference: paths,
  },
  conditionalHeadDefaults: {
    source: 'Use supported HeadColor declarations within light or dark appearance rules.',
    canonical: 'An applicable conditional rule supplies the head paint for its selector.',
    reference: scopes, remaining: ['Broader browser media queries and complete native theme behavior'],
  },
} as const;
