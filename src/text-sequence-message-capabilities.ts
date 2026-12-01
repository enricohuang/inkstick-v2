const guide = 'docs/sequence-message-source.md';
const identity = `${guide}#participant-identities`;
const messages = `${guide}#arrows-and-arrival-rows`;
const captions = `${guide}#captions-and-numbering`;

/** PlantUML Sequence documents compact arrows, participant declarations,
 * autonumber and incoming/outgoing messages. UML 2.5.1 §§17.3–17.5
 * defines lifelines, messages and occurrences independently of paint.
 * https://plantuml.com/sequence-diagram
 * https://www.omg.org/spec/UML/2.5.1 */
export const sequenceMessageCapabilities = {
  sequenceNames: {
    source: 'A Sequence name may be bare or quoted. Use a stable alias for a displayed participant caption.',
    canonical: 'Participant IDs remain distinct from displayed labels, including Unicode source names.',
    inference: 'Compact arrows and declaration context select the reader. Use diagram sequence for an ambiguous input.',
    settings: 'Namespace separator settings leave established Sequence identities flat.', reference: identity,
  },
  sequenceDeclarations: {
    semantics: 'Bind participant declarations in source order. Their initial kind and caption remain available to later messages and views.',
    diagnostics: ['sequence-redeclaration-ignored', 'sequence-create-ignored', 'sequence-empty-box'], reference: identity,
  },
  stereotypeDisplay: {
    canonical: ['stereotypeDelimiters: guillemet|angle', 'sequence view.stereotypePosition: top|bottom'],
    source: ['skinparam guillemet true|false', 'skinparam stereotypePosition top|bottom'],
    semantics: 'Stereotype delimiters affect display. Sequence caption position is chosen when the first participant is introduced.', reference: identity,
  },
  sequenceCommandCase: {
    source: 'Supported lifecycle, numbering, group, fragment, note and box command words accept ASCII case variants.',
    identity: 'Written aliases, captions, guards, URLs and quoted formats retain their original case.',
    canonical: 'Recognized command variants produce the existing Sequence events and located diagnostics.',
    reference: identity, evidence: 'examples/sequence-lifetime-prefixes.ink',
  },
  sequenceArrows: {
    headShapes: ['filled', 'notched', 'open'], options: ['#color', 'dashed', 'dotted', 'hidden', 'bold'],
    canonical: 'Each written end can supply its independent head or half-head presentation. Messages retain canonical endpoints and sorts.',
    source: 'Use a compact arrow and a supported bracketed shaft option list. Hidden paint preserves lifecycle and numbering events.',
    dialect: 'The compact reader classifies authored options and reports recognized no-op or unsupported combinations.', reference: messages,
  },
  implicitEndpoints: {
    source: ['-> API', '<- API', 'API ->', 'API <-'],
    canonical: 'A missing written operand selects a boundary endpoint. Arrow direction determines the semantic source and target.',
    lifecycle: 'The known participant can receive a supported lifecycle operation while a boundary stays a display endpoint.',
    boundaries: 'At least one participant is required. Slanted and headless implicit ends are outside this compact form.', reference: messages,
  },
  sequenceMessagePlacement: {
    source: 'Prefix a supported message or note row with & to align it with the preceding row.',
    layout: 'Overlapping visible parallel shafts use separate measured bands. Independent rows and shared endpoints keep their ordinary alignment.',
    diagnostic: 'sequence-parallel-shaft-overlap is reported at the authored parallel flag.', reference: messages,
  },
  messageLabelSpan: {
    field: 'messageLabelSpan', values: ['participants', 'diagram'], source: 'Use !pragma sequenceMessageSpan on for diagram-wide captions.',
    canonical: 'The selected span controls available caption width.',
    semantics: 'Measured caption width leaves endpoint identity and arrow direction unchanged.', reference: captions,
  },
  messageCaptionPlacement: {
    field: 'message.labelPosition', values: ['above', 'below'], canonical: 'Choose the caption side relative to its shaft.',
    source: 'Global skinparam responseMessageBelowArrow true places captions beneath eligible reversed internal arrows.',
    geometry: 'The caption reserves clearance on its selected side. Lifeline events and numbering retain their order.',
    reference: captions, evidence: 'examples/sequence-caption-sides.json',
  },
  messageStyleClasses: {
    fields: ['message.id', 'message.styleClasses'],
    source: ['Desk -> Review <<priority>> : Check a receipt', 'Desk -> Review ++ #pink <<priority>> [[https://example.org/receipts]] : Check a receipt'],
    semantics: 'Ordered classes can select caption and shaft paint while preserving the message identity.',
    gaps: ['Complete native message selector vocabulary'], reference: captions,
  },
  notationStyles: {
    source: 'The final global skinparam style strictuml or normal selects supported arrow and marker presentation.',
    canonical: 'Head shapes and authored visibility fields remain in the existing model.',
    lifecycles: 'Notation is independent of message sorts and lifetime order.',
    scope: 'The accepted directive affects contextual Sequence, workflow and classifier presentation.', reference: messages,
  },
  sequenceNumberFormats: {
    values: ['decimal', 'scientific', 'engineering', 'currency', 'rich'],
    canonical: 'Numbering state and scoped display formats stay in canonical Sequence events.',
    source: 'Use autonumber, a start and step if needed, and an optional quoted format string.',
    placeholders: 'Supported display fields preserve hierarchical counts and authored separators.',
    gaps: ['Exact locale symbols for every external runtime'], reference: 'docs/number-formats.md',
  },
  sequenceNumberLocales: {
    canonical: 'Numbering locale and currency affect display while preserving counter values and message identities.',
    source: 'Use the supported locale option and pinned CLDR symbols when numbering is active.',
    limits: 'The available symbol set depends on the pinned catalog and font coverage.', reference: 'docs/number-formats.md',
  },
} as const;
