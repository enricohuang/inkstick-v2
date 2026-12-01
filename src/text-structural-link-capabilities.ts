import { associationEndNotations } from './model.js';

const portGuide = 'docs/boundary-ports.md';
const edgeGuide = 'docs/structural-link-source.md';
const clauses = 'docs/classifier-clauses.md';

/** UML 2.5.1 §§7.7, 9.2, 11.3 and 11.5 define the semantic ends.
 * PlantUML Class and Deployment describe the compact captions, shafts
 * and port keywords. Keep their drawing options separate from UML types.
 * https://www.omg.org/spec/UML/2.5.1
 * https://plantuml.com/class-diagram
 * https://plantuml.com/deployment-diagram */
export const structuralLinkCapabilities = {
  portIdentities: {
    source: 'Use port, portin or portout with a stable alias. Qualify the path when two owners could match the written name.',
    filters: 'Port filters select an owner and exact port alias, tag or stereotype.',
    canonical: 'Relationships address owner.port. Boundary anchors use ports[].notation: boundary.',
    gaps: ['Broader native combinations of implicit paths and qualifiers'], reference: portGuide,
  },
  portCaptions: {
    source: 'A port can display a quoted caption and retain a separate alias.',
    canonical: 'A port label and its ID remain independent when measuring or linking the endpoint.',
    diagnostics: 'Unclosed quotations, conflicting owner identities and incompatible declarations retain their source locations.',
    reference: portGuide,
  },
  portMetadata: {
    source: 'Add a tag, stereotype group, style, or link to supported port declarations.',
    canonical: 'Port metadata remains attached to the owner’s port record.',
    styles: 'Port selectors and inline paint preserve the measured reception and its caption.', reference: portGuide,
  },
  portAngleGroups: {
    readers: 'Use the active structural reader for port declarations and whole-element stereotype controls.',
    source: 'Angle groups mark stereotypes or style classes according to the port declaration’s accepted spelling.',
    canonical: 'Stereotypes and styleClasses carry distinct presentation data.',
    css: 'Select port roles and individual classes without changing the address of a port.',
    reference: portGuide, evidence: 'examples/port-stereotype-styles.ink',
  },
  structuralEnds: {
    values: associationEndNotations, fields: ['endNotation', 'navigation', 'realizationType'],
    source: 'Class and Object arrow heads support explicit end marks and compound ends. The shaft supplies routing and paint hints.',
    realization: 'Generic Realization can target supported NamedElements. InterfaceRealization keeps its own client and supplier rules.',
    gaps: ['Exact native spacing of arrow shafts and display heads'], reference: 'docs/relationship-ends.md',
  },
  objectLinks: {
    fields: ['linkNotation', 'endNotation', 'navigation', 'interfaces'],
    semantics: 'An Object link retains instance identities. Its display heads can express association-style notation.',
    gaps: ['Full native instance repository semantics'], reference: 'docs/object-link-views.md',
  },
  relationshipLabels: {
    field: 'labelDirection', values: ['source', 'target'],
    semantics: 'A measured triangle indicates label reading direction independently of arrow navigation.',
    source: 'Use a separate < or > on a supported structural relationship caption.',
    paint: 'Shaft and caption styles retain separate presentation options.',
    renderers: 'Both drawing styles measure the same canonical label and place it along the routed connection.', reference: `${edgeGuide}#captions-and-direction`,
  },
  relationshipVisibility: {
    field: 'edges[].labelPresentation', fields: ['visibility', 'visibilityIcons', 'visibilityIconStyle'],
    source: 'A visibility prefix at the beginning of a supported Class relationship caption can display its glyph.',
    metrics: 'Measure the visibility mark beside the caption with the selected renderer’s font.', reference: 'docs/relationship-label-visibility.md',
  },
  relationshipCaptions: {
    fields: ['label', 'labelDirection', 'labelPresentation', 'sourceRole', 'targetRole', 'sourceMultiplicity', 'targetMultiplicity'],
    source: 'Use text after the caption colon. Put quoted end roles or cardinalities beside the corresponding source operands.',
    semantics: 'Semantic arrow reversal also reverses the canonical caption owners. A separate reading triangle supplies the display direction.',
    origins: 'Label origins follow the caption and each end’s quoted token to their physical source locations.',
    reference: `${edgeGuide}#captions-and-direction`, evidence: 'examples/relationship-colon-labels.ink',
  },
  linkStyleClasses: {
    field: 'edge.styleClasses', source: 'Use a named style group on a supported relationship before its caption.',
    semantics: 'A selector changes the presentation of its matched link, preserving the end identities.',
    messageSelectors: 'Sequence messages use their own ordered style-class fields and role selectors.',
    gaps: ['Entire native selector vocabulary'], reference: `${edgeGuide}#link-appearance`,
  },
  namedNoteConnections: {
    source: 'Connect a named note to an existing node or endpoint using a supported structural arrow.',
    fields: ['noteShape', 'annotation', 'navigation', 'endNotation'],
    semantics: 'A single attached named note can become a callout. Multiple connections retain measured annotation tethers.',
    boundaries: 'The active family reader and anchor kind control accepted named-note arrows.',
    reference: 'docs/graph-notes.md#callouts', evidence: 'examples/source-relationship-notes.ink',
  },
  realizations: {
    field: 'realizationType', values: ['generic', 'interface'],
    clauseResolution: 'Resolve the declared supplier, and then select the supported Realization type.',
    source: 'Use an implements clause or supported triangle arrow. Reference an explicit Interface alias for an InterfaceRealization.',
    canonical: 'Generic and Interface Realization share the realization edge kind with distinct realizationType values.',
    limits: 'The selected UML edition and resolved end kinds govern formal semantic relations.',
  },
  clauseClients: {
    source: 'A Class declaration can name an extends or implements target. Supported opaque client views can retain the written link as presentation.',
    canonical: 'A valid classifier clause produces a semantic relationship with the original client identity.',
    diagnostics: 'Malformed targets report their physical clause position.', reference: clauses,
  },
  clauseSuppliers: {
    source: 'Use the target’s alias or qualified declared identity. A whole clause name stays distinct from a displayed member selector.',
    canonical: 'Resolve the complete supplier reference before choosing and projecting the relationship.',
    reference: `${clauses}#keep-whole-names-distinct-from-displayed-rows`,
  },
  mixedClauses: {
    source: 'Write qualified supplier names in mixed Class source for supported shapes and ports.',
    canonical: 'A presentation-only supplier can receive an explicit view-connection while UML classifier relations retain their native kind.',
    diagnostics: 'Incompatible supplier kinds receive located hints.', reference: `${clauses}#refer-to-mixed-shapes-and-qualified-ports`,
  },
} as const;
