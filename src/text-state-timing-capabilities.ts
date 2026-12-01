import { scxmlNamespace, scxmlProfiles } from './export/scxml.js';
import { stateSymbolDefinitions, stateSymbols } from './state-symbols.js';

const guide = 'docs/state-timing-source.md';
const states = `${guide}#states-and-ownership`;
const transitions = `${guide}#transition-views`;
const timing = `${guide}#timing-signals-and-annotations`;

/** UML 2.5.1 §§14.2–14.5 specify StateMachine structure and views.
 * PlantUML State and Timing describe the compact source spellings. A
 * source stencil or a signal interval is a measured presentation datum.
 * https://www.omg.org/spec/UML/2.5.1
 * https://plantuml.com/state-diagram
 * https://plantuml.com/timing-diagram */
export const stateTimingCapabilities = {
  stateFrames: {
    source: ['frame "Workspace" as Panel { ... }', 'state "Updated title" as Panel', 'Ready --> Panel'],
    canonical: 'A frame can carry a heading and contain State display elements.',
    ownership: 'Visual State frame containment and typed Region ownership remain separate.', reference: states,
  },
  stateDataPanels: {
    source: ['json Snapshot {"stage":"Ready"}', 'map Lookup { key => value }', 'Ready --> Snapshot'],
    canonical: 'JSON and Map panels remain passive graph views.',
    ownership: 'A data panel keeps its displayed scope and independent data payload.',
    exports: 'Drawing interchange preserves passive data. Typed StateMachine export applies its own node and transition rules.', reference: states,
  },
  stateTypography: {
    source: 'Use supported State heading and body font settings and source declarations.', parts: ['node-header', 'node-member'],
    cascade: 'Caption roles receive the relevant scoped rules with inline appearance as the most specific input.',
    symbols: 'Compact State symbols and their labels use their measured glyph reception.',
    fonts: 'Both styles use the selected font for measurement and drawing.',
    reference: states, evidence: 'examples/state-default-font-size.ink',
  },
  stateDescriptions: {
    field: 'stateDescription', values: ['always', 'nonempty'], source: 'Use a supported hide or show empty description command.',
    canonical: 'Choose whether an empty State description pane is displayed.',
    semantics: 'Body rows and State identity remain available when the pane is omitted.', reference: states,
  },
  statePaths: {
    canonical: 'Each State has a stable ID and may have an authored qualified name.',
    source: 'An owned substate or History endpoint can use its supported qualified owner path.',
    limits: 'Ambiguous short aliases and incompatible owners require explicit qualification.', reference: 'docs/state-history-endpoints.md',
  },
  stateSymbols: {
    values: stateSymbols, definitions: stateSymbolDefinitions,
    canonical: 'Typed entry/exit vertices and State presentation stencils have distinct fields.',
    source: 'Use the admitted State angles for entry, exit and compact pin, expansion or receive outlines.',
    layout: 'Boundary stencils attach to their containing silhouette and preserve measured captions and receptions.',
    semantics: 'Presentation-only stencils keep the State kind.',
    gaps: ['Exact native layout and every stencil combination'], reference: 'docs/state-display-stencils.md',
  },
  stateDeclarationCase: {
    source: ['State Ready', 'STATE Controller { ... }', 'sTaTe Controller.Ready'],
    semantics: 'Admitted case variants of the state command preserve identifier spelling and owner paths.', reference: states,
  },
  orthogonalHistory: {
    source: 'Use a supported State name followed by [H] or [H*].',
    canonical: 'Concurrent History retains its containing State selection and depth.',
    limits: 'Executable statechart export validates that its History target resolves under its supported profile.',
    reference: 'docs/state-history-endpoints.md#select-a-concurrent-states-history', evidence: 'examples/source-orthogonal-state-history.ink',
  },
  transitionLabelNodes: {
    field: 'DiagramEdge.labelPlacement', values: ['adjacent', 'node'], source: 'Use a supported State [node] transition option.',
    canonical: 'Choose the caption’s presentation relative to its transition shaft.',
    fonts: 'Caption paint retains the transition’s measured label style.',
    rendering: 'A measured label band supplies the route clearance and preserves transition endpoints.',
    reference: transitions, evidence: 'examples/state-default-font-size.ink',
  },
  scxmlExport: {
    format: 'scxml', family: 'state', profiles: scxmlProfiles, namespace: scxmlNamespace,
    syntax: 'Choose the SCXML profile using the SDK, command line or MCP.',
    diagram: 'The diagram profile preserves passive State drawing content.',
    statechart: 'The statechart profile checks the supported executable StateMachine subset.',
    independence: 'SCXML export shares the canonical model and does not depend on the chosen drawing style.',
    limits: 'Unsupported StateMachine constructs receive policy diagnostics.',
    gaps: ['Complete SCXML execution conformance'], reference: 'docs/statechart-export.md',
  },
  timingCalendars: {
    canonical: 'Timing retains exact instants with a display configuration.',
    source: 'Use a supported calendar declaration and time cursor spelling.',
    locale: 'The display locale and civil zone can select formatted ruler labels.',
    reference: timing, evidence: 'examples/timing-calendar.ink',
  },
  timingCommandCase: {
    source: 'Admitted Timing command words accept ASCII case variants.', identity: 'Track aliases, signal values and captions retain authored case.',
    canonical: 'Reader commands lower to existing typed change, time and annotation fields.', reference: timing,
  },
  timingSourceNames: {
    source: 'Use an alias and optional display heading for each Timing track.',
    canonical: 'An alias provides stable identity while signal values and headings retain their captions.',
    headings: 'Track labels are measured using the active timing caption role.',
    reference: timing, evidence: 'examples/timing-track-source-appearance.ink',
  },
  timingAnnotationPaints: {
    source: ['highlight 3 to 15 #back:pink;line:teal : Inspection window', 'note top of S <<review>> : Inspect channel'],
    semantics: 'Highlight paint and note classes change the visible annotation and keep their selected times.', reference: timing,
  },
  timingIntervalPaints: {
    source: ['S is Busy #back:pink;line:teal', 'S is Busy #lightblue;line:navy|teal : Caption'],
    semantics: 'Interval paint and captions belong to the selected signal change and measured segment.', reference: timing,
  },
  timingAmbiguity: {
    canonical: 'Categorical signals and numeric plots retain their distinct values and track kinds.',
    source: 'Declare a categorical Timing track and use a supported text value when its spelling could be numeric.', reference: timing,
  },
} as const;
