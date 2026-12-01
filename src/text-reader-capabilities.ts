const guide = 'docs/compact-reader-selection.md';
const dispatch = `${guide}#reader-selection`;
const operands = `${guide}#structural-operands`;
const activity = 'docs/legacy-activity-source.md';

/** PlantUML Class and legacy Activity use some of the same arrow
 * characters. Resolve the complete statement in the active source reader
 * before choosing an endpoint or assigning a meaning to a caption.
 * https://plantuml.com/class-diagram
 * https://plantuml.com/activity-diagram-legacy */
export const readerCapabilities = {
  readerFallback: {
    order: ['Class', 'Description', 'Activity'],
    semantics: 'Ambiguous structural or workflow syntax can select a fresh family reader. Explicit diagram declarations select the requested family.',
    warnings: ['text-implicit-close', 'text-unmatched-close', 'text-namespace-separator-noop'],
    sequenceClosure: 'Open compatible frames and boxes can close at the end of the document and preserve the written events with a located warning.',
    reference: dispatch, evidence: 'examples/source-legacy-workflow.ink',
  },
  legacyActivity: {
    syntax: ['(*) and (*top) endpoints', 'quoted/multiline and bare named actions', 'as aliases with first label/ownership preserved',
      'implicit arrows from the last endpoint', 'bracketed edge labels', 'single/double shaft orientation and cardinal keywords',
      'if/then/else/endif and nested branches', 'named ===synchronization=== bars', 'nested/reopened colored partitions',
      'four-sided inline/multiline notes', 'literal action colors and arrow options', 'stereotypes retained with hidden source display',
      'global and stereotype-qualified activityShape octagon/roundBox'],
    shapes: {
      field: 'activityShape', octagon: 'octagon',
      source: ['skinparam activityShape octagon', 'skinparam activityShape roundBox', 'skinparam activityShape<<marked>> octagon'],
      binding: 'The winning applicable Activity shape setting selects the measured action outline.',
      reference: `${activity}#action-shapes`,
    },
    semantics: 'Named actions retain their source aliases and control-flow endpoints in Activity or Flowchart views.',
    reference: activity, gaps: ['Complete native workflow layout and mixed grammar'],
  },
  legacyActivityNames: {
    source: 'Classic action aliases accept Unicode letters, numbers and literal dots, with quoted spellings for display text.',
    semantics: 'A dotted legacy name remains one action identity. Its caption and containing partition remain independent.',
    reference: `${activity}#literal-endpoint-names`,
  },
  activityArrowReaders: {
    source: 'Modern Activity and explicit Flowchart classify supported bracketed arrow options in the complete statement.',
    captions: 'A branch caption or a literal fallback action can contain text shaped like a shaft.',
    limits: 'Exact option and spacing spellings determine whether the compiler reads a flow, diagnoses the arrow, or preserves literal text.',
    reference: dispatch,
  },
  containerFactories: {
    source: 'A classic brace partition can contain named actions and forward flows.',
    structural: 'Supported Class or Object visual scopes admit nested drawing stencils and packages.',
    semantics: 'Child ownership and typed relationships follow the selected source family.',
    gaps: ['Remaining native nested-factory combinations'], reference: dispatch,
  },
  statementReaders: {
    source: 'Document directives and declaration words can occur as written operands in a compatible arrow statement.',
    canonical: 'The selected family binds the whole statement as metadata, a declaration, or an edge.',
    reference: dispatch, limits: 'Compact source uses family-specific precedence for ambiguous statements.',
  },
  declarationOperands: {
    source: 'Attached punctuation can be part of a structural declaration name. Separate an arrow from names when spelling is ambiguous.',
    canonical: 'Compiled declarations retain versioned IDs, paths, captions, and ownership.',
    reference: 'docs/source-leading-dash-names.md', limits: 'The active reader controls admitted punctuation and source placement.',
  },
  colonStatements: {
    source: ['"Review" : update', '"Review"::owner --> Target', 'StateId : entry / review', 'Map : key => value'],
    reading: 'A colon can introduce a member, State display row, key/value assignment or relationship caption, depending on family.',
    canonical: 'The admitted operand lowers to the corresponding field, display row, map entry or relationship.',
    diagnostics: 'Invalid row ownership and malformed delimiter placement retain source locations.', reference: operands,
  },
  sourceViews: {
    source: ['hide Owner', 'remove $internal', 'hide "Domain::Owner" fields', 'hide class fields'],
    canonical: 'Ordered viewRules use element, kind, stereotype, tag, notation or member selectors appropriate to the control.',
    reading: 'Whole-element commands and member compartment commands have different scope and source-order binding.',
    diagnostics: 'Unsupported or unresolved view selectors report their original target location.', reference: operands,
  },
  structuralIdentities: {
    source: ['component "API" as Shared', 'set separator .', 'set separator none'],
    canonical: 'Source aliases reopen a resolved identity while qualified names retain their lexical owner.',
    presentation: 'Displayed captions and shape presentation remain independent of stable IDs.', reference: 'docs/source-names.md',
  },
  inferredNames: {
    field: 'qualifiedName', source: 'Class can infer namespaces from dotted names. Description reads flat names unless a compatible separator setting is selected.',
    semantics: 'A qualified path keeps its original segments and source-time identity.',
    ports: 'Resolved owned paths bind only the port of the selected owner.',
    warnings: ['text-flat-native-omission'], gaps: ['Additional source factory combinations'],
    reference: 'docs/source-names.md', evidence: 'examples/source-implicit-qualified-endpoints.ink',
  },
  structuralKeywordCase: {
    source: 'Compatible structural declaration and command words admit ASCII case variants.',
    semantics: 'Operand identity, caption text, URLs, and tags retain their original spelling.',
    reference: operands, evidence: 'examples/source-qualified-namespace-references.ink',
  },
  directionReaders: {
    source: ['A -RIGHT-> B', 'A -- Request', 'A--"Request"', 'A--Request', 'A.Request: Intent'],
    semantics: 'Direction words select placement. Compact attachment and punctuation are parsed before choosing display heads.', reference: operands,
  },
  unheadedRelationships: {
    source: ['Client - Service: Uses', 'Client-Service: Uses', 'Client-Service -- Worker', 'scale -2'],
    semantics: 'An unheaded shaft can select a structural relationship. A literal dashed endpoint can also be named explicitly.',
    gaps: ['Additional native compact endpoint and shaft ambiguity'], reference: operands,
  },
  compactDotRelationships: {
    source: ['Source.Target', 'Source .Target', 'state .Controller.Ready', 'actor .Entry', 'class .Entry'],
    semantics: 'A dot can open a qualified name or form a compact shaft. Authored declarations and family context determine precedence.',
    linkSelectors: 'docs/structural-link-source.md#link-appearance', gaps: ['Additional ambiguous dot and history spellings'],
    reference: 'docs/source-compact-dotted-relationships.md',
  },
} as const;
