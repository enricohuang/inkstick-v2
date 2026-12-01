import { graphLayoutEngines } from './layout-engines.js';
import { GraphLayoutOptionsSchema } from './model.js';

const layout = 'docs/graph-layout-options.md';
const routing = 'docs/edge-routing.md';

/** PlantUML Layout Engines and Options names the compact directives.
 * Providers receive measured boxes. Semantic ends and route drawing
 * belong to the canonical graph and drawing style respectively.
 * https://plantuml.com/layout-engines */
export const graphLayoutCapabilities = {
  crossContainerCompatibility: {
    source: '!pragma horizontalLineBetweenDifferentPackageAllowed [value]',
    effect: 'A located text-pragma-noop diagnostic explains the historical source switch.',
    canonical: 'Explicit link direction retains its existing edge.layout.direction field.',
    limits: 'Layout constraints still depend on measured containment and compatible direction hints.',
    reference: 'docs/cross-container-layout.md',
  },
  layoutEngines: {
    field: 'layoutOptions.engine', values: graphLayoutEngines, default: 'elk', builder: 'layoutEngine(engine)',
    source: '!pragma layout elk|smetana|vizjs. Recognized source requests prefer ELK, then Smetana, then bundled Graphviz.',
    architecture: 'The provider positions measured units. Inkstick routes semantic ends and draws the graph with the chosen renderer.',
    gaps: ['Native engine pixel equivalence and all external engine versions'],
    reference: `${layout}#select-a-provider-in-compact-source`,
  },
  externalGraphviz: {
    runtime: 'RenderOptions.graphviz accepts executable, timeoutMs, maxOutputBytes and cacheKey from the host.',
    fallback: 'An available fallback may try installed dot and the bundled runtime. CLI --strict-graphviz requires the requested program.',
    selection: 'Canonical engine graphviz, CLI --dot-path or -graphvizdot, and GRAPHVIZ_DOT.',
    process: 'A local dot process receives measured numeric boxes and returns plain layout coordinates.',
    transport: 'SDK, CLI and trusted MCP startup share the process option. Tool input selects only the logical engine.',
    freshness: 'The runtime identity participates in the render fingerprint.',
    checks: 'Call checkGraphviz or inkstick check-graphviz to measure a two-box layout.',
    reference: 'docs/external-graphviz.md',
  },
  smetana: {
    runtime: 'RenderOptions.smetana uses a host-supplied jar and optional javaExecutable, timeoutMs, maxOutputBytes and cacheKey.',
    selection: 'Use !pragma layout smetana or layoutOptions.engine: smetana.',
    architecture: 'The original Java bridge sends numeric layout input to the configured Smetana runtime.',
    transport: 'Use checkSmetana, CLI --smetana-jar, or INKSTICK_SMETANA_JAR. MCP accepts startup configuration.',
    tracing: 'Canonical layout traces retain measured protocol input and positions. The native source svek_trace setting has its own reader limits.',
    reference: 'docs/smetana.md',
  },
  graphAspectRatio: {
    field: 'layoutOptions.aspectRatio', builder: 'aspectRatio(width, height = 1)', source: ['!pragma ratio N', 'CLI -Pratio=N'],
    semantics: 'A positive preferred width divided by height expands clearances before the drawing is fitted.',
    conversion: 'The compact source ratio expresses height divided by width. The compiler inverts it.',
    coercions: 'Use a positive numeric value. Quote scientific notation to keep its numeric meaning.',
    rendering: 'Leaf bodies and measured text keep their dimensions while containing views can expand.',
    reference: `${layout}#graph-proportions`,
  },
  graphSpacing: {
    field: 'layoutOptions', fields: ['nodeSpacing', 'rankSpacing'], range: [0, 2147483647],
    source: ['skinparam nodesep N', 'skinparam ranksep N'],
    semantics: 'Set independent minimum gaps across and along the layout direction. Source uses positive integers or zero to restore the default.',
    gaps: ['Native extreme-gap and pixel-equivalence behavior'], reference: `${layout}#set-gaps-in-source`,
  },
  graphRouting: {
    field: 'layoutOptions.edgeRouting', values: GraphLayoutOptionsSchema.shape.edgeRouting.unwrap().options,
    source: 'Use skinparam linetype ortho or polyline. The curved source fallback selects spline.',
    semantics: 'Routing selects a visual path while retaining semantic ends and measured labels.',
    gaps: ['Exact native curves and dense crossing layout'], reference: routing,
  },
  inheritanceGrouping: {
    field: 'layoutOptions.groupInheritance', range: [1, 2147483647], builder: 'groupInheritance(threshold = 2)',
    edgeField: 'inheritanceGrouping: "separate"', source: 'Use skinparam groupInheritance N. One disables grouping.',
    semantics: 'Eligible inheritance shafts can share a measured head without changing the relationship records or their endpoints.',
    gaps: ['Exact native shared-head geometry'], reference: routing,
  },
  edgeRanking: {
    field: 'DiagramEdge.rankConstraint', values: [true, false], source: 'Use [norank] on a supported structural or behavioral arrow.',
    canonical: 'Optional rankConstraint. False removes this arrow from ranking and retains endpoints, captions and routed path.',
    reference: 'docs/edge-ranking.md', evidence: 'examples/source-graph-rank-constraints.ink',
  },
  graphArrowLayout: {
    canonical: ['edge.layout.direction', 'edge.layout.length', 'edge.layout.priority'],
    source: 'Ordinary structural shafts suggest orientation and length. Explicit direction words take higher priority.',
    semantics: 'Measured placement hints are independent of navigation. Ordinary shaft hints can be superseded by explicit placement or containment.',
    gaps: ['Native routing equivalence'], reference: `${layout}#orient-the-whole-sheet`,
  },
  layoutGroups: {
    field: 'layoutGroups', fields: ['members'], builder: 'together(nodeIds)',
    source: 'A together block collects declared or inferred nodes in its lexical scope.',
    semantics: 'An ordered visual affinity uses existing IDs. Ownership records remain independent of group membership.',
    gaps: ['Exact native affinity placement and all crossing affinities'], reference: 'docs/layout-groups.md',
  },
  interfaceLabelSpace: {
    field: 'layoutOptions.balanceInterfaceLabels', source: 'Use global fixCircleLabelOverlapping true for supported compact interface and circle presentations.',
    canonical: 'The Boolean requests extra measured caption clearance for compact symbols and preserves their receptions.',
    pageSeparator: 'SequenceNewpageSeparatorColor produces a located no-op warning.', reference: 'docs/interface-caption-space.md',
  },
  layoutTrace: {
    field: 'exportOptions.layoutTrace', builder: 'traceLayout(enabled = true)', source: 'Use !pragma svek_trace on or CLI -Psvek_trace=on.',
    result: 'The render result exposes a versioned trace with provider requests, geometry and rendered SVG. The CLI can write a neighboring trace directory.',
    limitations: 'Trace files describe the selected Inkstick provider and drawing. Source support varies with the reader and provider.',
    reference: 'docs/layout-tracing.md',
  },
} as const;
