const guide = 'docs/sequence-source-views.md';
const lifetimes = `${guide}#lifelines-and-executions`;
const framing = `${guide}#frames-and-groups`;
const boxes = `${guide}#boxes-and-pages`;

/** UML 2.5.1 §§17.3, 17.5 and 17.6 cover Lifelines, Occurrences and
 * Fragments. PlantUML
 * Sequence “Lifeline Activation and Destruction”, “Grouping message”
 * and “Splitting diagrams” supply compact drawing syntax. Keep passive
 * display options distinct from typed Interaction ownership.
 * https://www.omg.org/spec/UML/2.5.1
 * https://plantuml.com/sequence-diagram */
export const sequenceViewCapabilities = {
  sequenceLifetimeViews: {
    field: 'lifetimePolicy: display', source: 'Compact lifecycle rows preserve their authored participants and relative order.',
    canonical: 'The display lifetime policy retains presentation events independently of typed UML lifetimes.',
    rendering: 'A measured creation or destruction symbol occupies the appropriate lifeline occurrence.',
    interchange: 'Typed interchange validates its own Interaction lifetimes and reports view-only boundaries.', reference: lifetimes,
  },
  sequenceFragmentViews: {
    field: 'fragment.viewOnly: true', source: 'Use compact frames and operands with the selected edition and supported source syntax.',
    canonical: 'A view-only fragment retains its operands and labels as a drawing view.',
    lifetimes: 'Passive fragment display preserves the selected participant occurrences.',
    interchange: 'Drawing interchange retains the view and keeps typed Interactions separate.',
    versions: 'The UML profile governs typed CombinedFragment facilities.', gaps: ['Full native frame geometry equivalence'], reference: framing,
  },
  sequenceExecutions: {
    field: 'executionOrder: display', source: 'Use activate, deactivate, return or supported inline execution shorthand.',
    canonical: 'Sequence execution events use stable participants and retain the selected presentation order.',
    semantics: 'Explicit execution lifetimes and passive layout spans keep distinct validation rules.',
    exports: 'Visible spans follow the same measured lifeline ranges in both styles.',
    gaps: ['Native pixel-equivalent execution packing'], reference: lifetimes,
  },
  sequenceNoteClearance: {
    source: 'Use a note side or an over/across span on a supported message, participant or frame location.',
    canonical: 'The note retains its owners and a measured display body.',
    layout: 'Adjacent labels reserve clearance on the requested side while preserving the message endpoints.',
    limits: 'Dense and overlapping note layouts depend on the selected metrics and frame geometry.', reference: `${guide}#sequence-notes`,
  },
  sequenceCreationEnclosures: {
    source: 'Use create before an incoming message or a supported inline creation shorthand.',
    canonical: 'A creation adds the initial displayed participant occurrence at its receiving event.',
    layout: 'Containing frames and participant boxes reserve space for the created participant heading.',
    limits: 'Full native nested enclosure matching remains bounded.', reference: lifetimes,
  },
  sequenceFramePlacement: {
    source: 'Use the supported & row prefix to place adjacent Sequence frame or message content in parallel.',
    layout: 'The compiler preserves frame ownership. Measured layout shares opted-in rows while keeping frame captions and bounds.',
    diagnostic: 'Source rows outside the supported parallel-frame forms retain located diagnostics.', reference: framing,
    evidence: 'examples/sequence-parallel-frame-source.ink',
  },
  sequenceFrameAlignment: {
    source: 'A supported parallel row can align adjacent frame headers or preceding message rows.',
    canonical: 'Parallel section flags remain attached to their own frame and row.',
    layout: 'Both renderers measure frame alignment with their own caption metrics.',
    boundaries: 'Mixed parallel rows follow the active frame and message scope.', reference: 'docs/sequence-parallel-frames.md',
  },
  sequenceFramePaints: {
    canonical: 'Separate style rules can paint frame bodies, tabs, references and dividers.',
    targets: ['frame', 'frame-tab', 'reference', 'reference-tab', 'divider', 'divider-frame', 'divider-fill'],
    notation: 'interaction-frame selects ordinary groups/fragments; partition and mainframe remain distinct',
    source: 'Use frame-role or reference-role CSS and supported inline body/tab paints.',
    semantics: 'Caption, stroke and body paints stay independent while a measured frame keeps its own bounds.',
    gaps: ['Exact native paint roles for every interaction family'], reference: framing,
  },
  sequenceLifelinePaints: {
    canonical: 'Lifeline, continuation past a delay and execution paints use separate role selectors.',
    targets: ['lifeline', 'lifeline-delay', 'execution'],
    source: 'Use the documented Sequence role styles or supported activation color syntax.',
    semantics: 'Lifeline spans and execution bounds share occurrences and preserve their separate paint.',
    gaps: ['Exact native stroke paint for all lifeline fragments'], reference: lifetimes,
  },
  sequenceBoxes: {
    canonical: 'A participant box has ordered membership and optional display and style fields.',
    builder: 'box(participants, label?, style?)',
    source: 'Write box before its participants and end box to close the surrounding enclosure.',
    contexts: 'A box is independent of combined-fragment and logical-page ownership.',
    membership: 'Participants use stable identities in the lexical box context.',
    closure: 'Closing a box resumes the enclosing source context.',
    titles: 'The optional heading is measured separately from participant captions.',
    semantics: 'The drawing enclosure retains member identities across rendering.', reference: boxes,
    evidence: 'examples/sequence-box-source.ink',
  },
  sequencePages: {
    event: 'page-break', fields: ['title'], builder: 'pageBreak(title?)', source: 'Use newpage followed by an optional heading.',
    semantics: 'Select a logical Sequence view independently from physical export grid tiles.',
    differences: 'Selected pages expand supported document page tokens and keep their template origins.', reference: 'docs/export-sizing.md#sequence-page-breaks',
  },
  frameForegrounds: {
    field: 'TextStyle.contrastBackground', values: ['surface', 'page'],
    canonical: 'Choose the measured enclosing surface or root page when resolving automatic foreground.',
    source: 'Supported frame paint pairs resolve foreground with the applicable background.',
    rendering: 'Text contrast resolves inside the measured frame and preserves CSS and inline precedence.', reference: framing,
  },
  groupLabels: {
    field: 'SequenceGroupOptions.secondaryLabelNotation', values: ['plain', 'bracketed'],
    canonical: 'Keep a group’s secondary caption and the optional bracket presentation as separate fields.',
    source: 'Bracketed group captions preserve nested or empty contents.',
    rendering: 'Group caption width includes the displayed delimiters.', reference: framing,
  },
  participantBoxSpacing: {
    field: 'boxBoundaryPadding', source: 'Use supported box spacing settings for the enclosure margins.',
    semantics: 'Box padding reserves space around measured participant heads and the box heading.', reference: 'docs/sequence-boxes.md',
  },
  participantUnderlines: {
    field: 'Participant.headerUnderline', source: 'Use a supported participant head presentation.',
    semantics: 'An explicit underline is independent of the participant’s UML role and lifeline.', reference: boxes,
  },
  selfLoops: {
    field: 'selfLoopSide', values: ['left', 'right'], source: 'Reverse a compact self-message arrow to select the other side.',
    canonical: 'The side selects self-message geometry while both semantic ends stay on the same participant.', reference: lifetimes,
  },
} as const;
