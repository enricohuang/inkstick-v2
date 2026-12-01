import { componentStyles, styleTargets, timingModes, VisibilitySchema, type MemberPresentation } from './model.js';
import { classifierNotations } from './classifier-notations.js';
import { classifierSymbols, nodeNotations } from './classifier-symbols.js';
import { preprocessingCapabilities } from './preprocess/index.js';
import { stockSkinNames } from './preprocess/stock-skins.js';
import { boundaryPortOwnerShapes } from './registry.js';
import { sourceLanguage, textDiagramTypes } from './source-language.js';
import { captionCapabilities } from './text-caption-capabilities.js';
import { dataViewCapabilities } from './text-data-view-capabilities.js';
import { descriptionCapabilities } from './text-description-capabilities.js';
import { documentExportCapabilities } from './text-document-export-capabilities.js';
import { graphLayoutCapabilities } from './text-graph-layout-capabilities.js';
import { namespaceCapabilities } from './text-namespace-capabilities.js';
import { paintCapabilities } from './text-paint-capabilities.js';
import { readerCapabilities } from './text-reader-capabilities.js';
import { sequenceMessageCapabilities } from './text-sequence-message-capabilities.js';
import { sequenceViewCapabilities } from './text-sequence-view-capabilities.js';
import { stateTimingCapabilities } from './text-state-timing-capabilities.js';
import { structuralLinkCapabilities } from './text-structural-link-capabilities.js';
import { workflowCapabilities } from './text-workflow-capabilities.js';

const examples = {
  sequence: 'Clerk -> Desk: request receipt\nDesk --> Clerk: confirm pickup',
  class: 'class Ledger\nclass Entry\nLedger "1" *-- "0..*" Entry : records',
  object: 'object shipment\nshipment : status = ready',
  package: 'package Dispatch\npackage Storage\nDispatch ..> Storage',
  'use-case': 'actor Clerk\n(Confirm pickup) as Confirm\nClerk --> Confirm',
  component: '[Dispatch API] as dispatch\n[Queue] as queue\ndispatch ..> queue',
  deployment: 'node Terminal {\n  artifact "reader.jar" as Reader\n}',
  state: '[*] --> Waiting\nWaiting --> Complete : receive [valid] / record()\nComplete --> [*]',
  activity: 'start\n:Read label;\nif (matches?) then (yes)\n:File receipt;\nelse (no)\n:Request review;\nendif\nstop',
  flowchart: 'diagram flowchart\nstart\n:Check manifest;\n:Record receipt;\nstop',
  timing: 'robust "Pickup desk" as Desk\n@0\nDesk is Waiting\n@15\nDesk is Ready\n@30',
} satisfies Record<typeof textDiagramTypes[number], string>;

const textFields = ['text', 'textFormat', 'alignment', 'textAlignment', 'style', 'frameStyle'] as const;
export const interactionFragmentTopics = ['combined fragments', 'interaction-use references',
  'combined-fragment body/header backgrounds and operand overrides'] as const;

/** The compact readers share canonical JSON, while their dispatch and
 * vocabulary follow documented PlantUML source forms. Keep inventory
 * entries grounded in implemented readers and runnable examples.
 * https://plantuml.com/starting */
export const textCapabilities = Object.freeze({
  dialect: 'inkstick-plantuml-subset',
  ...namespaceCapabilities,
  ...descriptionCapabilities,
  ...graphLayoutCapabilities,
  ...documentExportCapabilities,
  ...structuralLinkCapabilities,
  ...sequenceViewCapabilities,
  ...sequenceMessageCapabilities,
  ...workflowCapabilities,
  ...readerCapabilities,
  ...stateTimingCapabilities,
  ...paintCapabilities,
  ...captionCapabilities,
  ...dataViewCapabilities,
  types: textDiagramTypes,
  familySelection: 'Structural declarations select their diagram family. Bare headed arrows select Sequence. Use diagram FAMILY when an input could select more than one reader.',
  wrapper: '@startuml / @enduml optional paired lines',
  declarations: [
    'uml VERSION', 'theme NAME', 'seed INTEGER', 'title TEXT', 'title / end title',
    '[left|center|right] header TEXT', '[left|center|right] footer TEXT', 'caption TEXT',
    'header|footer|caption / end KIND', 'legend TEXT', 'legend [top|bottom] [left|center|right] / end legend',
  ],
  document: {
    fields: ['title', 'titleAlignment', 'titleStyle', 'titleFrameStyle', 'header', 'footer', 'caption', 'legend', 'notices'],
    textFields,
    legendFields: [...textFields, 'position'],
    alignments: ['left', 'center', 'right'],
    positions: ['top', 'bottom'],
    semantics: 'Document captions are measured outside each family body. A block can choose its own text format and frame paint.',
  },
  documentSets: {
    version: 1,
    type: 'document-set',
    fields: ['name', 'documents'],
    entryFields: ['id', 'sourceId', 'outputName', 'sourcePage', 'diagram'],
    source: 'Named and unnamed envelopes are compiled as independent documents. Shared definitions and supplied includes are resolved before parsing each body.',
    selection: 'Select a name, canonical ID or one-based document number, then a one-based page.',
    naming: 'Output names can number collisions, report them or allow replacement.',
    metadataOnly: 'A document can carry heading and caption fields with an empty graph body.',
    limits: { maxDocuments: 1000, sdkBatch: 256, mcpBatch: 64, mcpRasterPixels: 64_000_000 },
    definitions: 'Named definition blocks preserve their processed body as a source resource for !includedef.',
    structuralPages: { field: 'documents[].sourcePage', fields: ['group', 'number', 'count'], reference: 'docs/document-sets.md#independent-structural-pages' },
    reference: 'docs/document-sets.md',
  },
  diagnosticViews: {
    field: 'diagnosticView',
    kind: 'graphviz',
    source: 'Use a standalone testdot at the first column. The spelling is case-insensitive.',
    canonical: 'Class with emptyView true, empty nodes and edges, and diagnosticView { kind: graphviz }.',
    runtime: 'Rendering checks the bundled Graphviz or a trusted host configuration. Compilation records the request.',
    result: 'SDK rendering and MCP return a diagnosticReport with the selected runtime and its diagnostics.',
    freshness: 'Receipt comparisons return live-view. Rendering probes again even with --skip-fresh.',
    reference: 'docs/diagnostic-views.md',
  },
  emptyPresentations: {
    source: 'Adjacent envelope markers and envelopes containing only supported presentation controls.',
    canonical: 'SequenceDiagram.emptyView or GraphDiagram.emptyView allows an intentionally empty body.',
    boundaries: 'Retained blank-only sources and malformed presentation controls report source diagnostics.',
    origins: 'The opening marker or first presentation row supplies the emptyView origin.',
    reference: 'docs/empty-interactions.md',
  },
  pagination: {
    field: 'exportOptions.pages',
    fields: ['columns', 'rows', 'margin', 'externalColor', 'borderColor'],
    source: 'The final page grid declaration controls physical tiles. Sequence newpage breaks select logical pages.',
    semantics: 'Physical tiles crop a common measured scene in column-major order. SDK, CLI and MCP can select a single page.',
    reference: 'docs/export-sizing.md',
  },
  sourceDefaults: {
    cli: [
      '-D/--define NAME[=VALUE]', '-I/--include FILE_OR_STAR_PATTERN',
      '-P/--pragma KEY[=VALUE]', '-S/--skinparam KEY[=VALUE]',
    ],
    phases: 'Initial variables, preincluded files, configurations, selected source theme, pragma and skin defaults, then the root body.',
    canonical: 'Source defaults lower to JSON v1. SDK and MCP can supply ordered preprocess.configurations snapshots.',
    syntax: 'Pragma and locked skin settings preserve first key order and use each key’s final value.',
    reference: 'docs/source-configurations.md',
  },
  preprocessing: preprocessingCapabilities,
  namedSkins: {
    names: stockSkinNames,
    syntax: 'skin NAME; <style file="paint.css">',
    resources: 'Existing include/catalog/library capabilities; passive CSS; optional implicitSkin lookup; local files override bundled names.',
    variables: 'Case-sensitive --name definitions, var(--name), one immediate expansion within a style element.',
    canonical: 'Ordinary version-1 style rules, independent of UML profiles and renderers.',
    reference: 'docs/skins.md',
  },
  examples,
  structural: [
    'aliases', 'quoted names', 'namespace/package scopes and reopening', 'association end captions and qualifiers',
    'classifier members and visibility', 'Object slots, ordered map entries and JSON panels', 'interface circles and association diamonds',
    'anonymous class lollipop declarations',
    'port declarations and owned connector ends', 'visual boundary anchors and routes', 'stereotype labels and spots',
    'Class and description links', 'stereotype-qualified and named appearance rules',
  ],
  associationAttachments: {
    source: '(Sender, Receiver) .. Box : optional caption',
    canonical: 'associationAttachment refers to the displayed box. A formal association-class may also bind to the path.',
    reference: 'docs/association-boxes.md',
  },
  memberPresentation: {
    fields: ['display', 'literalPrefix', 'displayKind', 'filterAsField', 'visibility', 'static', 'abstract',
      'textStyle', 'visibilityIconStyle'] as const satisfies readonly (keyof MemberPresentation)[],
    canonical: 'Use the same presentation fields on member rows, bodyPresentations and literal compartments. Object slots keep their identity. Their glyphs and per-visibility filters can use different roles.',
    source: 'Lowercase {method} takes priority over {field}. Other kind-marker casing leaves parentheses-based inference active and emits a located warning. Escaped visibility signs stay in the caption.',
    reference: 'docs/member-presentation.md',
  },
  memberLinks: {
    source: ['Order::id --> Invoice::orderId', '"Order::submit()" ..> "Invoice::record()"'],
    fields: ['fromMember', 'toMember'],
    semantics: 'Receives a relationship at an existing classifier member or ordinary Object row. The canonical from and to remain the owner IDs. A complete quoted endpoint can carry a signature or spaces.',
    rendering: 'The first matching visible row supplies the measured reception. Hidden rows use the whole owner as a visual fallback. An end qualifier has priority over its member reception.',
    diagnostics: 'A missing source fragment produces a located warning and uses the owner. Map rows use fromEntry/toEntry. Invalid canonical fragments report model diagnostics.',
    reference: 'docs/member-links.md',
    evidence: 'examples/source-member-links.ink',
  },
  mandatoryMembers: {
    fields: ['mandatory', 'mandatoryIconStyle'],
    source: 'A leading single star paints the mandatory mark; zero visibility icon size uses a textual star. Escaped and rich-text prefixes preserve the caption content.',
    canonical: 'The mandatory flag selects a filled mark. visibilityIcons.styles.mandatory supplies the default paint, and mandatoryIconStyle on the row can override it. UML member identities and visibility stay independent.',
    reference: 'docs/mandatory-member-glyphs.md',
    evidence: 'examples/mandatory-member-source.ink',
  },
  visibilityIcons: {
    canonical: 'The graph and node visibilityIcons choose size and per-visibility paints. A row can override its paint with visibilityIconStyle. Fields use hollow marks and methods use filled marks.',
    source: 'Use the final global ClassAttributeIconSize. Default size is ten and zero uses textual prefixes. Legacy Icon colors and visibilityIcon CSS select the glyph paints.',
    metrics: 'The measured glyph and caption share one source member row. Both styles reserve its leading space and retain member receptions.',
    reference: 'docs/member-visibility-glyphs.md',
    evidence: 'examples/member-visibility-source.ink',
  },
  relationshipEndLabels: {
    fields: ['sourceEndLabels', 'targetEndLabels'],
    parts: ['primary', 'secondary'],
    source: 'Write Owner "1"/owners -- "0..*"/items Item. Keep the slash adjacent to both captions and quote a secondary caption containing spaces.',
    semantics: 'The paired captions occupy opposite sides of the local route. Arrow reversal maps each pair to its canonical end. Typed role and multiplicity stay available alongside the display fields.',
    reference: 'docs/relationship-ends.md',
  },
  associationQualifiers: {
    canonical: 'Use sourceQualifierLabel/targetQualifierLabel for display captions or sourceQualifiers/targetQualifiers for typed rows. Each end accepts one form. The qualifier text style can select its owning classifier.',
    source: 'Separate a bracketed qualifier caption from its owner with whitespace. Place it before the left quoted end caption or after the right quoted end caption. Reversing an arrow preserves the qualifier owner.',
    fonts: 'A qualifier rule can select the owning classifier by ID or stereotype. Each end can override it with sourceQualifierTextStyle or targetQualifierTextStyle.',
    reference: 'docs/association-qualifiers.md',
  },
  classifierNotations: {
    values: classifierNotations,
    field: 'classifierNotation',
    semantics: 'Annotation and Protocol use Interface identity. Other language boxes use Class identity. Source selectors retain notation identity. An explicit spot can override the derived mark. Entity bodies select the Class reader; bare entity can declare a Sequence participant.',
    reference: 'docs/classifier-notations.md',
  },
  classifierSymbols: {
    values: classifierSymbols,
    field: 'classifierSymbol',
    nodeKinds: { circle: 'interface (provided-interface in component views)', diamond: 'association' },
    styleNotations: nodeNotations,
    semantics: 'A named circle keeps its Interface identity and authored relationship markers. An association diamond is an unlabeled junction with independent spokes. A dotted box-to-junction link can bind the AssociationClass view. Anonymous stems have their own interface occurrences.',
    reference: 'docs/classifier-symbols.md',
  },
  classifierVisibility: {
    values: VisibilitySchema.options,
    field: 'visibility',
    prefixes: ['+', '-', '#', '~'],
    semantics: 'A prefix before a boxed declaration supplies classifier visibility and a measured heading glyph. Members keep independently authored visibility. Compact symbols diagnose prefixes that have no visible effect.',
    reference: 'docs/classifier-visibility.md',
  },
  genericViews: {
    values: ['box', 'inline'],
    canonical: 'Graph templateDisplay supplies the default. A node can override it and preserve authored signature punctuation in templateCaption alongside templateParameters.',
    source: 'The final unqualified skinparam genericDisplay selects inline captions with old and boxed captions with new. Root blocks also work. Unknown or quoted spellings select the boxed fallback with a diagnostic.',
    targets: 'Quoted clause targets are display names. Refer to a declared generic classifier by its alias.',
    layout: 'Both drawing styles measure signatures and preserve semantic ends, member rows and attachments.',
    reference: 'docs/generic-classifier-captions.md',
  },
  classifierSizing: {
    fields: ['style.minimumWidth', 'layoutOptions.uniformClassifierWidth'],
    source: 'Use skinparam minClassWidth or scoped MinimumWidth to reserve measured width. The final global sameClassWidth true equalizes boxed type classifier bodies.',
    canonical: 'Minimum widths are finite and nonnegative. Uniform width includes removed candidates and leaves ordinary Object views, maps and compact symbols on independent widths. Template overhang and connector receptions stay measured.',
    reference: 'docs/graph-layout-options.md#share-measured-classifier-body-widths',
    evidence: 'examples/source-uniform-classifier-width.ink',
  },
  fontSizes: {
    canonical: 'TextStyle.size is a finite nonnegative logical-pixel number through 2147483647. Fractional sizes retain their precision. Zero retains caption data and suppresses the glyph ink.',
    source: 'Ordinary FontSize reads the ASCII digits together and uses 14 without digits. Legacy DefaultFontSize supplies boxed classifier stereotypes from raw unsigned text or uses 12. Stencil stereotypes use ordinary normalized values. Document captions retain their own sizes.',
    inline: 'Use unsigned integers in <size:N> and <font size="N">. An unsupported <size:…> token is literal. An unsupported font size attribute leaves the caption at its inherited size.',
    diagnostics: 'The renderer consumes winning font sizes on their caption roles. Active compact overflows produce located syntax diagnostics. Unconsumed or replaced declarations warn. Export geometry budgets also apply.',
    reference: 'docs/font-sizes.md',
  },
  fontConsumers: {
    aliases: ['ObjectAttributeFont*', 'ActivityDiamondFont*', 'PartitionFont*', 'SwimlaneTitleFont*', 'SequenceStereotypeFont*'],
    properties: ['Color', 'Name', 'Size', 'Style'],
    canonical: 'Ordered style rules select existing headerTextStyle, memberTextStyle and stereotype caption roles. Workflow selectors can distinguish lane and partition headings.',
    workflowScope: ['lane', 'partition'],
    source: 'Object attributes and headings share their font aliases. Activity diamond settings select modern predicates. Partition and SwimlaneTitle choose local and arranged headings. SequenceStereotype selects participant stereotype captions.',
    css: 'The workflow partition and swimlane roles select their own heading and container. Ordered style rules keep caption styles independent from the node and connector semantics.',
    reference: 'docs/font-consumers.md',
    evidence: 'examples/workflow-boundary-fonts.ink',
  },
  anonymousInterfaces: {
    fields: ['interfaceNotation', 'labelPresentation'],
    source: ['Reader ()- Owner', 'Owner -() Reader'],
    owners: 'An earlier whole element supplies the client and visual parent. An Object or Map keeps its instance kind. The generated Interface has its own ID for every stem.',
    captions: 'Written quote marks can appear in the Interface name. Numeric end captions are roles. Visibility prefixes use measured glyphs and separated angle signs stay literal. A single endpoint stereotype is read as a no-op.',
    boundaries: 'Use plain attached stems in Class views. The reader checks earlier owners and reports disallowed keyword directions, shaft styles, trailing paint and whole-link URLs at their source tokens.',
    reference: 'docs/lollipop-reading.md',
  },
  boundaryPorts: {
    owners: boundaryPortOwnerShapes,
    source: 'Use port, portin or portout inside a supported container. Use the alias in an arrow or note. With a namespace separator, use the full owner path and quote doubled-colon operands.',
    canonical: 'ports[].notation: boundary selects a presentation anchor. Use owner.port in a view-connection or annotation. UML Ports retain their own owner and edition rules.',
    contexts: 'Native Class, Object and State sources require allowmixing before the first relevant description or port declaration. Class and Object member rows can contain literal port declarations. Explicit diagram headers select their canonical view.',
    rendering: 'Both backends measure captions, align squares to the drawn boundaries and use the inner face for contained elements. Hidden Package frames preserve the anchors and their routing.',
    gaps: ['typed formal Ports and resolved ConnectorEnds in compact source', 'additional source-family combinations', 'native pixel equivalence'],
    reference: 'docs/boundary-ports.md',
  },
  state: [
    'scoped initial/final/history symbols', 'composite states', 'trigger/guard/effect transitions',
    'nested concurrent regions', 'qualified orthogonal History views', 'measured routing at choice and junction symbols',
  ],
  sequence: [
    'compact message arrows and replies', 'declared and inferred participants', 'lifeline visibility and execution spans',
    'groups, references and parallel bands', ...interactionFragmentTopics, 'logical pages with globally measured participants',
    'message numbering and decimal formatting', 'duration bands and scoped message anchors', 'participant boxes',
  ],
  sequenceParallelFrames: {
    source: ['& group caption', '& partition caption', '& alt guard'],
    field: 'parallel',
    reference: 'docs/sequence-parallel-frames.md',
  },
  frameControlDialects: {
    canonical: 'A Par fragment can specify notation par2 for its displayed tab.',
    source: 'par2 shares Par operands, guards and styling. The spelling is case-insensitive.',
    reference: 'docs/sequence-parallel-frames.md',
  },
  sequenceParallelMessages: {
    source: ['& Sender -> Receiver : caption', '& return caption'],
    field: 'parallel',
    reference: 'docs/sequence-parallel-messages.md',
  },
  sequenceNotes: {
    source: ['note over ID <<style>> #COLOR : caption', 'hnote right of ID : caption', 'rnote across : caption', '& note over ID : caption'],
    canonical: ['shape', 'styleClasses', 'style', 'link', 'position', 'parallel'],
    reference: 'docs/sequence-note-appearance.md',
  },
  activity: [
    'start/stop/end', ':Action;', 'if/elseif/else/endif', 'is/equals condition labels', 'switch/case/endswitch',
    'while/endwhile and repeat loops', 'fork and split branches', 'swimlanes and partitions', 'notes attached to workflow owners',
  ],
  timing: [
    'robust/concise/rectangle/binary/clock/analog signals', 'absolute and relative timestamps',
    'elapsed clocks and calendar displays', 'messages, duration constraints, point notes and highlighted periods',
    'signed windows and zero-duration snapshots', 'explicit ruler scales and captions',
  ],
  timingStyles: {
    modes: timingModes, signalClasses: 'First <<style>> before or after a track alias, or after a complete clock configuration.',
    panels: ['robust', 'concise', 'rectangle'],
    cssRoles: [...timingModes, 'note', 'timeline'],
    reference: 'docs/timing-signal-paint.md',
  },
  timingRuler: {
    source: ['timeline { LineColor COLOR }', 'timeline { LineThickness WIDTH }', 'timeline { LineStyle DASH-GAP }',
      'timeline { FontColor COLOR; FontSize SIZE; FontName FAMILY }'],
    canonical: ['timeAxisStyle', 'timeGridStyle'],
    reference: 'docs/timing-ruler.md',
  },
  timingNoteClasses: {
    source: 'note top of Track <<style>> : caption',
    canonical: 'notes[].styleClasses supplies selectors without changing the note time or track.',
    reference: 'docs/timing-note-styles.md',
  },
  extensions: ['UML version and theme/seed directives', 'diagram FAMILY declaration', 'flowchart lowering of activity syntax', 'timing duration/unit declarations'],
  text: {
    canonicalFormat: ['plain', 'creole'],
    semantics: 'Display captions support shared rich runs and blocks. Source identities and relationship operands remain distinct from display text.',
    reference: 'docs/rich-text.md',
  },
  monospacedFonts: {
    canonical: 'TextStyle.monospacedFont selects the family for Creole double-quote spans.',
    source: 'Global skinparam DefaultMonospacedFontName and the nested defaultMonospaced FontName form.',
    resources: 'Select bundled faces, captured fonts, or a portable fallback for missing source families.',
    reference: 'docs/monospaced-fonts.md',
  },
  tabs: {
    canonical: 'TextStyle.tabSize sets the number of active-font spaces between horizontal tab stops.',
    source: 'Global skinparam tabSize changes boxed Classifier rows and Timing track names. Source values 1 through 6 change the default.',
    rendering: 'Both renderers measure tab advances from each caption row origin.',
    reference: 'docs/text-tabs.md',
  },
  handwritten: {
    canonical: 'exportOptions.handwritten',
    source: '!option handwritten true|false',
    legacy: 'The unqualified skinparam handwritten adds one document notice and reports each occurrence.',
    semantics: 'The last active option selects the default outline pen for its diagram. Physical origins survive includes and callable expansion.',
    reference: 'docs/handwritten.md',
  },
  styles: {
    canonical: ['style', 'styleRules'],
    properties: sourceLanguage.cssProperties,
    targets: styleTargets,
    cascade: 'Match a diagram family and role before applying specific selectors and local paint.',
    reference: 'docs/source-language.md',
  },
  componentStyles: {
    values: componentStyles,
    canonical: 'style.componentStyle on a Component and matching node or element style rules.',
    source: 'skinparam componentStyle uml1|uml2|rectangle before the first Component.',
    appearance: 'Shape labels, ports and relationship contacts use the selected presentation.',
    reference: 'docs/component-notation.md',
  },
  hyperlinks: {
    fields: ['href', 'tooltip', 'target'],
    source: 'Bracketed hyperlink syntax and inline caption links.',
    semantics: 'Complete owner links retain separate inline targets.',
    reference: 'docs/agent-reference.md',
  },
  unsupported: ['complete PlantUML theme and standard-library catalog', 'arbitrary unregistered fonts', 'non-UML source readers outside the listed families'],
  reference: 'docs/plantuml-text.md',
} as const);
