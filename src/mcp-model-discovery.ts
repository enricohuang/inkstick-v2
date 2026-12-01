import {
  EdgeSchema, FillStyleSchema, GraphEdgeStyleSchema, GraphSchema, MemberCompartmentSchema, MessageSchema, NodeSchema,
  ParticipantSchema, SequenceDurationSchema, SequenceViewSchema, ViewRuleSchema, ViewSelectorSchema, participantKinds,
} from './model.js';
import { mixedViewNotation } from './mixed-views.js';
import { maxTextLength } from './text.js';
import { textCapabilities } from './text-capabilities.js';

/** Expose the version-1 canonical drawing fields shared with the SDK.
 * Classifier compartments follow OMG UML 2.5.1 §9.2.4.1. The note and
 * compartment controls follow the public PlantUML Class syntax.
 * https://www.omg.org/spec/UML/2.5.1/PDF
 * https://plantuml.com/class-diagram */
export const graphModelDiscovery = {
  nodeFields: Object.keys(NodeSchema.shape),
  edgeFields: Object.keys(EdgeSchema.shape),
  nodeStyleFields: Object.keys(NodeSchema.shape.style.unwrap().shape),
  edgeStyleFields: Object.keys(GraphEdgeStyleSchema.shape),
  mixedView: {
    field: 'mixedView', value: true, families: ['class', 'object'], source: ['allowmixing', 'allow_mixing'],
    nodes: mixedViewNotation.nodes, edges: mixedViewNotation.edges,
    semantics: 'Mixed boxes keep their own kinds and canonical relation directions.',
  },
  synchronization: { nodeKind: 'synchronization', semantics: 'A compact structural bar has an independently measured glyph.' },
  noteAttachment: {
    fields: ['of', 'member', 'edge', 'position', 'floating'], positions: ['left', 'right', 'top', 'bottom'],
    shapes: ['folded', 'rectangle', 'hexagon', 'callout'],
    semantics: 'Attach a note to its owner, member, or relationship while preserving the authored placement preference.',
  },
  headerFillStyle: {
    fields: Object.keys(FillStyleSchema.shape), target: 'node-header-fill',
    semantics: 'Paint the first classifier compartment separately from text and the outer outline.',
  },
  qualifiedName: 'An owned name path has its own segments. IDs and displayed captions remain independent.',
  namespaceLayout: {
    values: GraphSchema.shape.namespaceLayout.unwrap().options, captionField: 'namespaceDisplaySeparator',
    semantics: 'Nested or compact grouping changes presentation while qualified ownership stays stable.',
  },
  emptyView: { field: 'emptyView', value: true, semantics: 'An intentional empty graph retains independent page and caption fields.' },
  viewRules: {
    actions: ViewRuleSchema.shape.action.options, selectors: ViewSelectorSchema.options.map(selector => selector.shape.kind.value),
    areas: ViewRuleSchema.shape.area.removeDefault().options, filters: ['empty', 'visibility'],
    semantics: 'Ordered view rules apply to measured occurrences and leave the canonical semantic elements available.',
  },
  memberCompartments: {
    fields: Object.keys(MemberCompartmentSchema.shape),
    separators: ['none', 'solid', 'dotted', 'double', 'thin'], rowKinds: ['attribute', 'operation', 'literal'],
    rowFields: ['kind', 'member', 'textStyle', 'presentation'],
    semantics: 'Keep the authored row order and explicit compartment separators.',
  },
  templateParameters: 'Optional displayed parameter names and punctuation appear inline or in a measured template box.',
  implementationBindings: {
    field: 'implementationBinding', kinds: EdgeSchema.shape.implementationBinding.unwrap().shape.kind.options,
    builders: ['deploy(unit,location)', 'implementArtifact(artifact,element)', 'reside(element,component,visibility)'],
    semantics: 'Typed implementation intent retains its UML client and supplier independently of the arrow style.',
  },
  boundaryPorts: textCapabilities.boundaryPorts,
  interfaceSymbols: 'A visual interface stem or assembly joint uses measured attachment points while declared interfaces keep identity.',
} as const;

/** UML 2.5.1 §§17.3.4 and 17.4.4 specify Lifelines and Messages.
 * Compact labels, boundaries and frame presentations follow the public
 * PlantUML Sequence syntax. These fields describe drawing intent.
 * https://www.omg.org/spec/UML/2.5.1/PDF
 * https://plantuml.com/sequence-diagram */
export const sequenceModelDiscovery = {
  receivingRows: {
    fields: ['anchor', 'receiveAt'], source: 'Use named message rows for independent send and receive positions.',
    scope: 'Active Sequence page and event scope.',
    builder: 'Message options anchor and receiveAt', reference: 'docs/sequence-message-source.md',
  },
  participantKinds,
  participantUnderlines: textCapabilities.participantUnderlines,
  boxSpacing: textCapabilities.participantBoxSpacing,
  viewFields: Object.keys(SequenceViewSchema.shape),
  view: 'Footbox, unlinked Lifelines, stereotypes and stereotype placement are independent view controls.',
  participantFields: Object.keys(ParticipantSchema.shape),
  participantOrder: 'Numeric participant order sorts first. Source introduction supplies stable order among ties.',
  participantHeaders: {
    field: 'header', empty: 'An explicit empty header hides the top caption.',
    source: 'Use the supported participant heading form.', rich: 'Rich captions use the shared text layer.',
    evidence: 'examples/participant-caption-typography.json',
  },
  participantStereotypes: 'Ordered labels retain their selector names and optional display labels and delimiters.',
  endpointKinds: ['participant ID', 'boundary', 'found', 'lost'],
  messageKinds: MessageSchema.shape.kind.removeDefault().options,
  messageFields: Object.keys(MessageSchema.shape).filter(field => field !== 'type'),
  durationFields: Object.keys(SequenceDurationSchema.shape).filter(field => field !== 'type'),
  duration: 'A displayed duration relates named send anchors without introducing executable time.',
  partition: 'A partition groups ordered events under a visual heading. Section rows supply measured separators.',
  sectionFields: ['label', 'style'],
  dividerFields: ['label', 'style'],
  delayFields: ['label', 'style'],
  notePositions: ['over', 'left', 'right', 'across'],
  noteShapes: ['folded', 'rectangle', 'hexagon'],
  slant: 'A nonnegative integer changes the receiving row spacing independently of elapsed time.',
  parallel: {
    source: textCapabilities.sequenceParallelMessages.source, canonical: 'parallel',
    layout: 'The receiving events share a measured band.', boundaries: 'Scope follows frames and logical pages.',
    reference: textCapabilities.sequenceParallelMessages.reference,
  },
  boxes: 'A box spans its outermost members. Boxes can be nested or disjoint.',
  events: ['message', 'duration', 'numbering', 'page-break', 'activate', 'deactivate', 'destroy', 'fragment', 'reference',
    'group', 'section', 'note', 'divider', 'space', 'delay'],
  text: {
    supported: true, dialect: textCapabilities.dialect, wrapper: textCapabilities.wrapper, version: 1,
    arrows: textCapabilities.sequenceArrows, arrowOptions: textCapabilities.sequenceMessagePlacement,
    example: textCapabilities.examples.sequence, maxCharacters: maxTextLength,
  },
} as const;
