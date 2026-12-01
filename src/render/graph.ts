import type { FlowRouteEdge } from './workflow-shafts.js';
import { connectFlowShafts, finishFlowAnchors, projectFlowAnchors } from './flow-anchors.js';
import { groupMeasuredAffinities } from './graph-layout-groups.js';
import { conditionalLaneRanks, groupConditionalPredicates, packVerticalConditionalRows } from './graph-conditional-chains.js';
import { inlineLabelShafts, inlineShaftClearance, placeInlineLabelNodes } from './edge-label-nodes.js';
import { relationshipRouteMiddle, routeIndependentEdge, routeIndependentLabel } from './measured-edge-routes.js';
import { nodeNotation } from '../classifier-symbols.js';
import { descriptionShapeOf } from '../description-shapes.js';
import { resolveSpotStyle, resolveStyle, styleGraphNote, styleMemberVisibility, styleRelationshipVisibility } from '../styles.js';
import { reserveUniformWidths } from './classifier-widths.js';
import { expandGraphAspect } from './graph-aspect.js';
import { inheritanceBranch, placeInheritanceReceptions, type InheritanceGroup } from './inheritance-receptions.js';
import { preparePolylineGraph, prepareSplineGraph } from './graph-edge-routing.js';
import { groupGraphNoteUnits, packGraphNoteScope } from './graph-note-units.js';
import { relationshipNoteRequests, relationshipNoteWaypoints, unsplitNoteLeaders,
  type RelationshipNoteLeader } from './graph-note-relationships.js';
import { graphNoteAttachmentView } from './graph-note-attachment-view.js';
import { routeGraphMemberNotes } from './graph-member-note-routes.js';
import { placeMemberLinkReceptions } from './member-link-receptions.js';
import { placeGraphNotePointers, type NotePointer } from './graph-note-pointers.js';
import { drawGraphNote, measureGraphNote } from './graph-note-body.js';
import { beginLayoutPass } from './layout-trace.js';
import { GraphvizProcessError } from './graphviz-process.js';
import { SmetanaError } from './smetana-runtime.js';
import { createNativeGraphvizLayout } from './native-graphviz-layout.js';
import { DiagramError, type Diagnostic } from '../diagnostics.js';
import { locatedLayoutDiagnostics } from '../authoring-context.js';
import { createSmetanaLayout } from './smetana-layout.js';
import { layoutMeasuredScopes } from './measured-scopes.js';
import { associationTetherRanks, fitAssociationTetherRanks } from './association-tether-layout.js';
import { layoutMeasuredGraphviz } from './graphviz-measured-layout.js';
import { graphMinimumSpacing } from './graph-spacing.js';
import { graphViewEdgeHidden, projectGraphView, type GraphView } from '../graph-view.js';
import { compactNamespaceView } from './graph-namespaces.js';
import { classifierView, visibleClassifierSpot } from './classifier-view.js';
import { drawSpot, measureSpot, type SpotMetrics } from './spot.js';
import { boxInsets, orderedDiagramRules, resolvePageStyle } from './page-style.js';
import { createRequire } from 'node:module';
import type { ELK, ElkExtendedEdge, ElkNode } from 'elkjs/lib/elk-api.js';
import type { ArrowShaft, BackgroundPaint, DiagramEdge, DiagramNode, Direction, FlowAnchor, GraphDiagram, Insets, Spot, TextColor } from '../model.js';
import { boxedClassifierKinds, notation } from '../registry.js';
import { visibilitySymbols } from '../members.js';
import { escapeRichLiteral } from '../rich-text.js';
import { getDiagramRenderingBackend, type RendererName, type RenderOptions } from './backend.js';
import { formatStereotypeLabel, nodeStereotypes } from '../stereotypes.js';
import { escapeXml, LINE_HEIGHT, measureCaptionRows, wrapMeasured, type TextMetrics } from './text.js';
import { defaultNodeBackground, type DrawingSurface, type Point } from './canvas.js';
import { diagramDrawingSurface } from './drawing-surface.js';
import { componentView, componentGutter, drawComponent, drawArtifact, fitClassicComponentEnds } from './component.js';
import type { DescriptionProse } from './description-prose.js';
import { drawDatabase, drawDescriptionStencil, fitDescriptionEnds, measureDescriptionStencil } from './description-stencil.js';
import { fitBoundaryPorts } from './boundary-ports.js';
import { boundaryCaptionPlan } from './boundary-captions.js';
import { packageFrameHidden, packageStencil, packageTabWidth } from './package-stencil.js';
import { edgeNotation, edgeShaftPaint, edgeViewNotation } from './edges.js';
import { drawRelationshipName, drawRelationshipRows, measureRelationshipName, type RelationshipGlyphRow } from './relationship-labels.js';
import { addGraphFocus, drawFocusContext, drawFocusNode } from './svg-graph-focus.js';
import { balanceInterfaceCaption, drawInterfaceSymbol, fitInterfaceEnds, interfaceSymbol, measureInterfaceSymbol } from './interface-symbol.js';
import { classifierBoxShadow, graphShadowExtent } from './graph-shadow.js';
import { boxCorners, hasBoxCorners } from './corners.js';
import { applyClassifierShape, classifierCornerInset, fitClassifierCornerReceptions } from './classifier-corners.js';
import { documentLayout, paintDocument, type DocumentLayout } from './document.js';
import type { FrameSwatch } from './document-frame.js';
import { baseAppearance, mutedInkFor, themedClassifierSwatch } from './base-appearance.js';
import { drawMapTable, measureMapTable, type MapTableMetrics } from './object-maps.js';
import { mapEntryPortId, mapEntryPorts } from './map-entry-endpoints.js';
import { drawJsonData, measureJsonData, type JsonTableMetrics } from './json-data.js';
import { hasDocumentAnnotations } from '../document-annotations.js';
import { drawMemberVisibility, measureCompartments, memberCompartmentHeight, type MeasuredMember, type MemberCompartmentView } from './members.js';
import { classifierHeaderFill, classifierHeaderPadding, classifierTextStyles, partitionCaptionRules, styleGraphElement, styleRelationship } from './graph-text-rules.js';
import { drawStyledCaption, measureStyledCaption, type StyledCaptionRow } from './styled-caption.js';
import { drawPorts, placedPorts, portLayoutInput, type PlacedPort, type PortView } from './ports.js';
import { drawAssembly, drawAssemblyStems, drawAssemblySymbol, placeAssemblyGlyphs } from './assembly.js';
import {
  compactInterfaceRankGap, compactInterfaceRoute, drawCompactInterface, placeCompactInterfaceGlyphs, type CompactInterfaceGlyph,
} from './compact-interfaces.js';
import { graphEdgeVisible, placeParallelShafts } from './parallel-arrows.js';
import { placeParallelGraphInk } from './parallel-arrow-layout.js';
import { expandGraphEdgeLengths, graphRankPadding } from './graph-edge-lengths.js';
import { deploymentBevel, drawDeploymentNode, isDeploymentNode } from './deployment.js';
import { drawUseCase, fitUseCaseEnds, measureUseCase } from './use-case.js';
import { paintTransitionDecorations } from './transition-decorations.js';
import { projectStateHistory } from './state-history-view.js';
import { placeStateRegions, type RegionSeparator } from './state-regions.js';
import { drawStateStencil, fitStateStencilEnds, measureStateStencil } from './state-display-stencils.js';
import { placeStateBoundaries, stateBoundaryDemand } from './state-boundaries.js';
import { layoutOvalScopes, type OvalScope } from './oval-description-layout.js';
import { drawSwimlane, placeSwimlanes } from './swimlanes.js';
import { measureSwimlaneScopes } from './swimlane-scopes.js';
import { measureSwimlaneBands } from './swimlane-partition-bands.js';
import { arrangeWorkflowNotes, workflowBody } from './workflow-scope-notes.js';
import { restoreSingleSwimlane, singleSwimlaneView } from './single-swimlane.js';
import { shareWorkflowNoteRanks, workflowBoundaryScope, workflowLaneCells } from '../workflow-swimlanes.js';
import { drawLocalContainer, localContainerShape, measureLocalContainer } from './local-containers.js';
import { placeWorkflowCaptions, reserveWorkflowCaptions, type WorkflowCaptionFootprint, type WorkflowAnnotation } from './outgoing-labels.js';
import { drawWorkflow, fitWorkflowEnds, isSplitJunction, measureWorkflow, workflowMergeLine, paintedCompactSymbols, workflowCaptionKinds, workflowShapes, workflowWirePaint } from './workflow.js';
import { isStateHistory, measureHistoryMark } from './state-pseudostates.js';
import { associationMarker, associationNavigation, associationTerminalDisplay, drawAssociationTerminals, placeAssociationLabels, type AssociationEnd } from './association-ends.js';
import { drawAssociationHub, fitAssociationHubs, measureAssociationHub } from './association-hubs.js';
import { drawOwnershipDot, ownershipDotRoute, placeOwnershipDots, type PlacedOwnershipDot } from './ownership-dots.js';
import { associationClassRoutes, type AssociationClassLink } from './association-classes.js';
import { placeAssociationAttachments } from './association-attachments.js';
import { associationBox, associationTetherView } from '../association-box.js';
import { attachQualifiers, drawQualifier, measureQualifiers, placeQualifiers, qualifierId, qualifierPort, type PlacedQualifier } from './qualifiers.js';
import {
  classifierBody, drawTemplate, fitTemplateEndpoint, fitTemplateEnds, measureTemplate, templateCaption, templateOverhang,
  type TemplateMetrics,
} from './templates.js';

const Elk = createRequire(import.meta.url)('elkjs/lib/elk.bundled.js') as { new(): ELK };
const classifierBlockKinds = new Set<DiagramNode['kind']>([...boxedClassifierKinds, 'part']);

export interface PlacedNode {
  node: DiagramNode;
  x: number;
  y: number;
  width: number;
  height: number;
  header: (StyledCaptionRow & { underline: boolean })[];
  headerHeight: number;
  headerSpacing?: { padding: Insets; stereotypeRows: number };
  cornerInset?: number;
  spot?: Spot;
  spotMetrics?: SpotMetrics;
  descriptionTop?: number;
  descriptionInset?: number;
  descriptionTab?: number;
  containerTab?: number;
  descriptionProse?: DescriptionProse;
  depth: number;
  hasChildren: boolean;
  compartments: MeasuredMember[][];
  compartmentViews?: MemberCompartmentView[];
  ports: PlacedPort[];
  template?: TemplateMetrics;
  jsonTable?: JsonTableMetrics;
  mapTable?: MapTableMetrics;
  interfaceOpening?: Point;
  interfaceLabelTop?: number;
  notePointer?: NotePointer;
  lane?: { readonly columns: boolean; readonly headerSize: number };
  laneFrame?: false;
  laneHeader?: number;
  regionArea?: boolean;
  workflowCaptionFootprint?: WorkflowCaptionFootprint;
  wirePaint?: ReturnType<typeof workflowWirePaint>;
  stateBoundary?: 'west' | 'east';
  historyMark?: ReturnType<typeof measureHistoryMark>;
  compactSymbol?: { readonly shape: 'diamond'; readonly centerY: number; readonly radius: number; readonly labelY?: number };
}

export interface PlacedEdge {
  edge: DiagramEdge;
  points: Point[];
  labels: PlacedEdgeLabel[];
  derived?: 'note-attachment' | 'flow-anchor' | 'flow-jump';
  semanticEdge?: string;
  inheritanceGroup?: { index: number; end: 'source' | 'target' };
  cornerRadii?: number[];
  shaftCornerRadii?: number[][];
}

export interface PlacedEdgeLabel {
  lines: string[];
  styledRows?: StyledCaptionRow[];
  rows?: RelationshipGlyphRow[];
  readingColor?: TextColor;
  x: number;
  y: number;
  width: number;
  height: number;
  position: 'center' | `${AssociationEnd}-${'primary' | 'secondary'}`;
  inlineNode?: boolean;
}

export interface GraphLayout {
  width: number;
  height: number;
  nodes: PlacedNode[];
  edges: PlacedEdge[];
  flowAnchors?: { anchor: FlowAnchor; x: number; y: number }[];
  annotations?: WorkflowAnnotation[];
  interfaceGlyphs?: CompactInterfaceGlyph[];
  inheritanceGroups?: InheritanceGroup[];
  associationClassLinks?: AssociationClassLink[];
  noteLinks?: RelationshipNoteLeader[];
  noteAnchors?: { edgeIndex: number; point: Point }[];
  qualifiers?: PlacedQualifier[];
  separators?: RegionSeparator[];
  ownershipDots?: PlacedOwnershipDot[];
}

function graphRenderingView(diagram: GraphDiagram): GraphView {
  return projectStateHistory(compactNamespaceView(graphNoteAttachmentView(projectGraphView(diagram))));
}

export function layoutGraph(diagram: GraphDiagram, options: RenderOptions = {}): Promise<GraphLayout> {
  const backend = getDiagramRenderingBackend(diagram, options);
  return placeGraph(diagram, backend.text, backend.id, options);
}

export function placeGraph(diagram: GraphDiagram, text: TextMetrics, renderer: RendererName = 'inkstick', options: RenderOptions = {}, diagnostics: Diagnostic[] = []): Promise<GraphLayout> {
  return placeProjectedGraph(graphRenderingView(diagram), text, renderer, options, diagnostics, diagram);
}

async function placeProjectedGraph(view: GraphView, text: TextMetrics, renderer: RendererName, options: RenderOptions, diagnostics: Diagnostic[], authored: GraphDiagram): Promise<GraphLayout> {
  const start = diagnostics.length;
  const flow = projectFlowAnchors(view.diagram, view.maskedFrames);
  const body = workflowBody(flow.diagram);
  const layout = await placeGraphGeometry({ ...view, diagram: body.diagram }, { ...flow, diagram: body.diagram },
    text, options, diagnostics, authored, undefined, body.rankReceivers).catch(error => {
    if (error instanceof SmetanaError || error instanceof GraphvizProcessError) {
      error.diagnostics = locatedLayoutDiagnostics(authored,error.diagnostics);
      error.message = new DiagramError(error.diagnostics).message;
    }
    throw error;
  });
  const warnings = diagnostics.splice(start);
  diagnostics.push(...locatedLayoutDiagnostics(authored,warnings));
  if (view.hidden.size) for (const node of layout.nodes) {
    for (const port of node.ports) {
      if (view.hidden.has(`${node.node.id}.${port.id}`)) port.hidden = true;
    }
  }
  fitDescriptionEnds(layout.nodes, layout.edges);
  fitStateStencilEnds(layout.nodes, layout.edges);
  if (expandGraphAspect(layout, view.diagram.layoutOptions?.aspectRatio)) {
    if (layout.interfaceGlyphs) layout.interfaceGlyphs = placeAssemblyGlyphs(layout.nodes, layout.edges);
    if (layout.ownershipDots) layout.ownershipDots = placeOwnershipDots(layout.edges, layout.qualifiers ?? []);
  }
  fitBoundaryPorts(layout, text.terminal ?? false);
  placeStateBoundaries(view.diagram, layout);
  arrangeWorkflowNotes(view.diagram, layout, body, text);
  for (const placed of layout.edges) if (placed.edge.id && view.noteAttachmentEdges?.has(placed.edge.id))
    placed.derived = 'note-attachment';
  routeGraphMemberNotes(layout, view);
  const leaders = unsplitNoteLeaders(view.diagram, layout);
  if (leaders.length) layout.noteLinks = [...layout.noteLinks ?? [], ...leaders];
  placeGraphNotePointers(layout, view);
  const edgeRouting = view.diagram.layoutOptions?.edgeRouting;
  const compact = placeCompactInterfaceGlyphs(layout.nodes, layout.edges);
  if (compact.length) layout.interfaceGlyphs = [...(layout.interfaceGlyphs ?? []), ...compact];
  connectFlowShafts(layout, flow.anchors);
  placeInlineLabelNodes(layout, renderer);
  const painted = text.terminal ? layout : placeParallelGraphInk(layout, renderer);
  placeInheritanceReceptions(view.diagram, painted);
  if (edgeRouting === 'polyline' || edgeRouting === 'spline') preparePolylineGraph(painted);
  if (!text.terminal && edgeRouting === 'spline') prepareSplineGraph(painted, renderer);
  placeAssociationAttachments(view.diagram, painted, text);
  return finishFlowAnchors(painted, flow.anchors);
}

async function placeGraphGeometry(projection: GraphView, flow: ReturnType<typeof projectFlowAnchors>, text: TextMetrics,
  options: RenderOptions, diagnostics: Diagnostic[], authored: GraphDiagram, laneDirection?: Direction,
  noteRankReceivers?: ReadonlyMap<string, string>): Promise<GraphLayout> {
  let diagram = flow.diagram;
  if (!diagram.nodes.length) {
    const size = diagram.mainframe || hasDocumentAnnotations(diagram) ? 0 : 16;
    return { width: size, height: size, nodes: [], edges: [] };
  }

  const rankedEdges = diagram.edges.filter(edge => edge.rankConstraint !== false);
  const authoredRanks = flow.anchors.size ? projection.diagram.edges.filter(edge => edge.rankConstraint !== false) : rankedEdges;
  const edgeDirection = authoredRanks[0]?.layout?.direction;
  const uniformDirection = authoredRanks.every(edge => edge.layout?.direction === edgeDirection) ? edgeDirection : undefined;
  const direction = laneDirection ?? uniformDirection ?? diagram.direction ?? notation[diagram.type].direction;
  const singleLane = singleSwimlaneView(diagram);
  if (singleLane) {
    const body = singleLane.body;
    const layout = await placeGraphGeometry({ ...projection, diagram: body }, { diagram: body, anchors: flow.anchors },
      text, options, diagnostics, authored, direction);
    return restoreSingleSwimlane(layout, diagram, singleLane.lane, direction);
  }
  const diagramRules = orderedDiagramRules(diagram);
  const iconRules = diagramRules.filter(({ selector }) => selector.target === 'visibility-icon');
  const hasSpotRules = diagramRules.some(({ selector }) => selector.target === 'spot');
  const partitionRules = partitionCaptionRules(diagramRules);
  const hasScopedBoundaryPaint = diagramRules.some(({ selector }) => selector.target === 'node' && selector.workflowScope !== undefined);
  const workflowPaintRules = hasScopedBoundaryPaint
    ? diagramRules.filter(({ selector }) => selector.target === 'node' || selector.target === 'element') : [];
  const classifierPaintRules = diagramRules.filter(({ selector, style }) => selector.target === 'element' ||
    selector.target === 'node' && (selector.notation === 'classifier-box' || selector.kind === 'object') &&
    'background' in style && style.background !== undefined);
  const shapeRules = diagramRules.filter(({ selector, style }) =>
    (selector.target === 'node' || selector.target === 'element') &&
    (hasBoxCorners(style) || 'shadow' in style && style.shadow !== undefined));
  const paintClassifier = (node: DiagramNode) => {
    const owner = applyClassifierShape(iconRules.length ? styleMemberVisibility(diagram, node, iconRules) : node, shapeRules);
    return classifierPaintRules.length && classifierBlockKinds.has(node.kind) ? styleGraphElement(owner, classifierPaintRules) : owner;
  };
  if (classifierPaintRules.length || shapeRules.length || iconRules.length) diagram = { ...diagram, nodes: diagram.nodes.map(paintClassifier) };
  const compactRules = diagramRules.filter(rule => rule.selector.target === 'node' ||
    (rule.selector.target === 'element' && 'shadow' in rule.style && rule.style.shadow !== undefined));
  const actorRules = diagramRules.filter(({ selector, style }) => (selector.target === 'element' || selector.target === 'node')
    && 'actorStyle' in style && style.actorStyle !== undefined);
  const componentRules = diagramRules.filter(({ selector, style }) => (selector.target === 'element' || selector.target === 'node')
    && 'componentStyle' in style && style.componentStyle !== undefined);
  const packageRules = diagramRules.filter(({ selector, style }) => (selector.target === 'element' || selector.target === 'node')
    && (('packageStyle' in style && style.packageStyle !== undefined)
      || ('packageFrame' in style && style.packageFrame !== undefined)));
  const inlinePackage = diagram.nodes.some(node => node.kind === 'package' &&
    (node.style?.packageStyle !== undefined || node.style?.packageFrame === false));
  if (diagramRules.length || inlinePackage) diagram = { ...diagram, nodes: diagram.nodes.map(node => {
    if (node.kind === 'package') return packageStencil(packageRules.length ? styleGraphElement(node, packageRules) : node);
    // Resolve the selected Actor silhouette before layout. The Actor
    // stencil still owns the same measured footprint and reception.
    // OMG UML 2.5.1 §18.1.4 and PlantUML Use Case, “Change Actor style”.
    const actor = node.kind === 'actor' || node.descriptionShape === 'actor';
    // UML 2.5.1 §11.6.4 and PlantUML Component, “componentStyle”.
    // The measured icon and tabs follow the canonical presentation;
    // Component ownership and the active UML profile remain intact.
    // https://plantuml.com/component-diagram
    // https://www.omg.org/spec/UML/2.5.1/PDF
    const rules = actor ? actorRules : componentView(node) && componentRules.length ? componentRules
      : paintedCompactSymbols.has(node.kind) ? compactRules : [];
    const painted = rules.length ? styleGraphElement(node, rules) : node;
    if (!isStateHistory(painted)) return painted;
    const { 'node-header': appearance } = classifierTextStyles(painted, diagramRules);
    return appearance ? { ...painted, headerTextStyle: appearance } : painted;
  }) };
  if (diagramRules.some(({ style }) => ('conditionStyle' in style && style.conditionStyle !== undefined) ||
    ('mergeStyle' in style && style.mergeStyle !== undefined))) {
    diagram = { ...diagram, nodes: diagram.nodes.map(node => {
      if (node.kind !== 'decision' && node.kind !== 'merge') return node;
      const style = resolveStyle(diagram, {
        target: 'node', id: node.id, kind: node.kind, stereotype: nodeStereotypes(node), styleClasses: node.styleClasses,
      }, node.style);
      return style ? { ...node, style: { ...node.style, conditionStyle: style.conditionStyle, mergeStyle: style.mergeStyle } } : node;
    }) };
  }
  const edgeRules = diagramRules.filter(({ selector }) => selector.target === 'element' || selector.target === 'edge');
  if (edgeRules.length || iconRules.length) diagram = { ...diagram, edges: diagram.edges.map(edge => {
    const painted = edgeRules.length ? styleRelationship(edge, edgeRules) : edge;
    return iconRules.length ? styleRelationshipVisibility(diagram, painted, iconRules) : painted;
  }) };
  const qualifierMetrics = measureQualifiers(diagram, direction, text, diagramRules);
  const qualifiersByOwner = new Map<string, typeof qualifierMetrics>();
  const qualifierIds = new Set(qualifierMetrics.map(q => q.id));
  for (const qualifier of qualifierMetrics) {
    const own = qualifiersByOwner.get(qualifier.owner);
    if (own) own.push(qualifier);
    else qualifiersByOwner.set(qualifier.owner, [qualifier]);
  }
  const stateParents = diagram.type === 'state' ? new Set(diagram.nodes.map(node => node.parent)) : undefined;
  const hasHeadingFillRules = diagramRules.some(rule => rule.selector.target === 'node-header-fill');
  const authoredBoxPaint = hasHeadingFillRules ? new Map(authored.nodes.map(node => [node.id, node.style])) : undefined;
  const measureIntrinsic = (node: DiagramNode): Omit<PlacedNode, 'x' | 'y' | 'depth' | 'hasChildren' | 'ports'> => {
    const scope = workflowBoundaryScope(diagram, node);
    if (scope && workflowPaintRules.length) node = styleGraphElement(node, workflowPaintRules, scope);
    // UML 2.5.1 §12.2.4 permits the Package membership to be shown
    // separately from its tabbed frame. The empty footprint gives a
    // frame-free owner a virtual reception even before it has children.
    // https://www.omg.org/spec/UML/2.5.1/PDF
    if (packageFrameHidden(node)) return { node, width: 1, height: 1, header: [], headerHeight: 0, compartments: [] };
    if (node.kind === 'association') return measureAssociationHub(node, text);
    if (node.kind === 'note') return measureGraphNote(styleGraphNote(diagram, node), text, diagram.stereotypeDelimiters);
    const view = diagram.viewRules && classifierView(node, diagram.viewRules, projection.unlinkedAtRule);
    if (node.descriptionShape) return measureDescriptionStencil(node, node.descriptionShape, text, diagram.stereotypeDelimiters,
      text.terminal ? undefined : classifierTextStyles(node, diagramRules, scope), node.kind !== 'package' || view?.stereotype !== false);
    const label = node.label ?? node.id;
    const templateDisplay = node.templateDisplay ?? diagram.templateDisplay;
    const suffix = node.templateParameters && templateDisplay === 'inline' ? '<' + templateCaption(node) + '>' : '';
    const visibility = node.visibility === 'private' ? '−' : node.visibility && visibilitySymbols[node.visibility];
    // The heading symbol is literal ink. In Creole mode # and ~ would
    // otherwise enter the block or escape grammar before text is measured.
    const prefix = visibility && diagram.textFormat === 'creole' ? escapeRichLiteral(visibility) : visibility;
    const caption = (prefix ? `${prefix} ${label}` : label) + suffix;
    const explicitLabels = view?.stereotype === false ? []
      : node.stereotypes?.map(value => formatStereotypeLabel(value, diagram.stereotypeDelimiters));
    if (interfaceSymbol(node)) return measureInterfaceSymbol(node, caption, text, explicitLabels);
    // UML 2.5.1 §9.8.4 uses an underlined instance heading. Layout still
    // measures the text and keeps the class-like label separate from the ID.
    const keywords: Partial<Record<DiagramNode['kind'], string>> = {
      interface: 'interface', enumeration: 'enumeration', datatype: 'dataType',
      stereotype: 'stereotype', metaclass: 'metaclass',
      device: 'device', 'execution-environment': 'executionEnvironment', artifact: 'artifact',
    };
    const keyword = node.classifierNotation || node.kind === 'datatype' && node.stereotype === 'primitive'
      ? undefined
      : keywords[node.kind];
    const authoredClassifierLabel = classifierBlockKinds.has(node.kind) && !node.objectNotation && node.stereotype !== undefined;
    const markers = [...new Set([authoredClassifierLabel ? undefined : keyword, node.stereotype || undefined]
      .filter(value => value !== undefined))].map(value => formatStereotypeLabel(value, diagram.stereotypeDelimiters));
    const nameStyle = { underline: node.kind === 'object' && !node.objectNotation, italic: node.abstract };
    const heading = (text: string) => ({ text, ...nameStyle });
    const classifier = classifierBlockKinds.has(node.kind);
    const fill = classifier ? classifierHeaderFill(node, hasHeadingFillRules ? diagramRules : [], authoredBoxPaint?.get(node.id)) : undefined;
    if (fill) node = { ...node, headerFillStyle: fill };
    const useCase = node.kind === 'actor' || node.kind === 'usecase';
    const captionLimit = useCase || node.classifierNotation || node.objectNotation === 'map' ? 330 : 340;
    const arrangedLane = diagram.swimlanes?.includes(node.id);
    const containerShape = arrangedLane ? undefined : localContainerShape(node);
    const workflowCaption = workflowCaptionKinds.has(node.kind) &&
      (diagram.type === 'activity' || diagram.type === 'flowchart' || diagram.type === 'interaction-overview');
    const condition = workflowCaption && (node.kind === 'decision' || node.kind === 'merge');
    const styles = (classifier || useCase || scope || node.kind === 'state' || isDescriptionNode(node) || containerShape || workflowCaption) && !text.terminal
      ? classifierTextStyles(node, node.kind === 'swimlane' && !arrangedLane ? partitionRules : diagramRules, scope) : undefined;
    const nameText = styles?.['node-header'];
    if (condition && nameText) {
      // UML 2.5.1 §15.3.4.3 separates the Decision or Merge from
      // its incident ControlFlows. PlantUML Activity “Condition Style”
      // can place the caption outside the shape. Carry the same resolved
      // appearance into that external footprint and the in-shape rows.
      // https://www.omg.org/spec/UML/2.5.1/PDF
      // https://plantuml.com/activity-diagram-beta#d6bf58f32e2a3e02
      node = { ...node, headerTextStyle: nameText };
    }
    const captionStyle = nameText && condition && node.style?.conditionStyle === 'inside' && node.style.mergeStyle === undefined
      ? { size: 15, ...nameText } : nameText;
    const stereotypeText = styles?.['node-stereotype'];
    // Angle display keeps the authored rows and spacing. Other captions
    // use the measured stereotype rows required by Profile views.
    // Explicit MaximumWidth sets the limit for styled captions.
    // https://plantuml.com/style-evolution
    const stereotypeWidth = diagram.stereotypeDelimiters === 'angle' ? 0 : 340;
    const stereotypeRows = (stereotypeText
        ? (explicitLabels ?? markers).flatMap(value => measureStyledCaption(value, stereotypeWidth, text, stereotypeText,
          { underline: false, italic: stereotypeText.italic ?? true }, false))
        : explicitLabels
        ? explicitLabels.flatMap(value => {
          const lines = stereotypeWidth ? wrapMeasured(value, stereotypeWidth, text) : value.split(/\r\n|\r|\n/);
          return lines.map(text => ({ text, underline: false }));
        })
        : authoredClassifierLabel ? markers.map(text => ({ text, underline: false })) : markers.map(heading));
    const header: PlacedNode['header'] = [
      ...stereotypeRows,
      ...(captionStyle ? measureStyledCaption(caption, captionLimit, text, captionStyle, nameStyle) : classifier || useCase
        ? measureCaptionRows(caption, captionLimit, text, undefined, nameStyle).map(row => ({ ...row, ...nameStyle }))
        : wrapMeasured(caption, node.kind === 'state' ? 330 : 340, text).map(heading)),
    ];
    if (containerShape) return measureLocalContainer(node, header, text, containerShape,
      measureCompartments(node, diagram, text, styles?.['node-member'], view).rows);
    if (node.objectNotation === 'map') {
      for (const constraint of node.constraints) {
        header.push(...measureCaptionRows(`{${constraint}}`, 330, text).map(row => ({ ...row, underline: false })));
      }
      const headerHeight = header.reduce((sum, row) => sum + (row.height ?? LINE_HEIGHT), 22);
      const headerWidth = Math.max(node.style?.minimumWidth ?? 0, ...header.map(row => (row.width ?? text.measure(row.text)) + 40));
      const mapTable = measureMapTable(node.mapEntries ?? [], text, headerWidth, styles?.['node-member']);
      return { node, header, headerHeight, width: mapTable.width, height: headerHeight + mapTable.height,
        compartments: [], mapTable };
    }
    if (node.jsonData) {
      for (const constraint of node.constraints) {
        header.push(...measureCaptionRows(`{${constraint}}`, 340, text).map(row => ({ ...row, underline: false })));
      }
      const headerHeight = header.reduce((height, row) => height + (row.height ?? LINE_HEIGHT), 22);
      const jsonTable = measureJsonData(node.jsonData, text,
        Math.max(160, node.style?.minimumWidth ?? 0, ...header.map(row => (row.width ?? text.measure(row.text)) + 40)));
      return { node, header, headerHeight, width: jsonTable.width, height: headerHeight + jsonTable.height,
        compartments: [], jsonTable };
    }
    if (useCase) return measureUseCase(node, header, text);
    if (node.stateNotation) return measureStateStencil(node, header, text);
    if (workflowShapes.has(node.kind)) {
      const measured = measureWorkflow(node, header, text, direction);
      return workflowMergeLine(node) === 'wire' ? { ...measured, wirePaint: workflowWirePaint(diagram, node) } : measured;
    }
    if (node.kind === 'group' || node.kind === 'region') {
      const width = Math.max(144, ...header.map(row => text.measure(row.text) + 40));
      const height = header.length * LINE_HEIGHT + 22;
      return { node, header, width, height, headerHeight: height, compartments: [] };
    }
    const plainPart = node.kind === 'part' && ![node.attributes, node.operations, node.body, node.constraints].some(rows => rows.length);
    const deployment = isDeploymentNode(node);
    const database = node.kind === 'database';
    const measuredCompartments = plainPart || deployment || ['package', 'component', 'artifact', 'system', 'interaction'].includes(node.kind)
      ? { rows: [] } : measureCompartments(database ? { ...node, operations: [] } : node, diagram, text, styles?.['node-member'], view);
    const { views: compartmentViews, rows } = measuredCompartments;
    // Compact databases only reserve space for authored data rows.
    const compartments = database ? rows.filter(section => section.length) : rows;
    // UML 2.5.1 §§14.2.4.4 and 14.2.4.4.1 distinguish a State's
    // internal behavior compartment from the region area. PlantUML
    // State “Change state rendering” can hide an empty leaf compartment.
    // https://www.omg.org/spec/UML/2.5.1/PDF
    // https://plantuml.com/state-diagram
    if (node.kind === 'state' && !node.container && !stateParents?.has(node.id) && !compartments.length &&
      diagram.stateDescription !== 'nonempty') compartments.push([]);
    const component = componentView(node);
    const decoration = component === 'uml1' ? componentGutter : component === 'uml2' || node.kind === 'artifact' ? 30 : deployment ? deploymentBevel : 0;
    const template = measureTemplate(node, templateDisplay, text);
    const qualifiers = qualifiersByOwner.get(node.id) ?? [];
    const reserve = (side: 'north' | 'south' | 'east' | 'west', size: 'width' | 'height') => {
      const bounds = qualifiers.filter(q => q.side === side);
      return bounds.length ? bounds.reduce((space, q) => space + q[size] + 12, 24) : 0;
    };
    const spot = visibleClassifierSpot(node, view);
    if (spot && hasSpotRules) {
      const labels = nodeStereotypes(node);
      const spotStyle = resolveSpotStyle(diagram, { id: node.id, kind: node.kind, notation: nodeNotation(node) === 'classifier-box'
        ? 'classifier-box' : undefined, stereotype: labels, stereotypeOrder: labels },
      node.spot?.color, node.spotStyle, spot.label);
      if (spotStyle) node = { ...node, spotStyle };
    }
    const spotMetrics = spot ? measureSpot(spot, node.spotStyle, text) : undefined;
    const spotSpace = spotMetrics?.reserve ?? 0;
    const authoredPadding = classifier && node.kind !== 'part' ? classifierHeaderPadding(node, diagramRules) : undefined;
    const padding = authoredPadding === undefined ? undefined : boxInsets(authoredPadding);
    const legacyVerticalPadding = 22;
    const topClearance = padding ? padding.top + (stereotypeRows.length ? legacyVerticalPadding / 2 : 0) : 0;
    const verticalPadding = padding ? topClearance + padding.bottom : legacyVerticalPadding;
    const width = Math.max(
      template ? template.width + 64 : 0,
      reserve('north', 'width') + (template?.width ?? 0),
      reserve('south', 'width'),
      node.kind === 'package' || node.kind === 'state' || node.kind === 'system' || component || node.kind === 'artifact' ||
        node.kind === 'part' || database || deployment ? 144 : 192,
      ...header.map((line, index) => (line.width ?? text.measure(line.text)) + spotSpace +
        (padding && index >= stereotypeRows.length ? padding.left + padding.right : 40)),
      ...compartments.flat().map(row => (row.width ?? text.measure(row.text)) + row.leadingWidth + 40),
    ) + decoration + (template ? templateOverhang : 0);
    const captionHeight = header.reduce((sum, row) => sum + (row.height ?? LINE_HEIGHT), verticalPadding);
    const spotHeight = spotMetrics ? spotMetrics.height + (padding ? padding.top + padding.bottom : 20) : 20;
    const headerHeight = Math.max(captionHeight, spotHeight) + (template?.height ?? 0) +
      (node.kind === 'interaction' ? 24 : node.kind === 'package' ? 18 : deployment ? deploymentBevel : 0);
    const bodyClearance = node.container && (node.kind === 'state' || database) ? 50 : database ? 24 : 0;
    const height = Math.max(
      component === 'uml1' ? 50 : 0,
      headerHeight + compartments.reduce((sum, rows, index) => sum + (compartmentViews?.[index]?.height ?? memberCompartmentHeight(rows)), 0) + bodyClearance,
      reserve('east', 'height') + (template?.height ?? 0), reserve('west', 'height') + (template?.height ?? 0) / 2,
    );
    return { node, header, headerHeight, width, height, compartments, ...(compartmentViews && { compartmentViews }), ...(template && { template }),
      ...(spotMetrics && { spot, spotMetrics }), ...(padding && { headerSpacing: { padding, stereotypeRows: stereotypeRows.length } }) };
  };
  const widthRules = diagramRules.filter(rule=>'minimumWidth' in rule.style && rule.style.minimumWidth!==undefined && ['node','element'].includes(rule.selector.target));
  const widthEnvironment = widthRules.length ? { ...diagram,styleRules:widthRules } : undefined;
  const inlineWidths = widthRules.length ? new Map(authored.nodes.map(node=>[node.id,node.style?.minimumWidth])) : undefined;
  const measureNode = (node: DiagramNode) => {
    if (flow.anchors.has(node.id)) return { node, width: 2, height: 2, headerHeight: 0, header: [], compartments: [] };
    if (widthEnvironment) {
      const inline = inlineWidths?.get(node.id);
      const notation = nodeNotation(node);
      const style = resolveStyle(widthEnvironment,{target:'node',id:node.id,kind:node.kind,
        notation:notation === 'classifier-box' || notation === 'object-map' ? notation : undefined,descriptionShape:descriptionShapeOf(node),stereotype:nodeStereotypes(node)},
        inline === undefined ? undefined : {minimumWidth:inline});
      if (style?.minimumWidth !== undefined) node = {...node,style:{...node.style,minimumWidth:style.minimumWidth}};
    }
    const measured = measureIntrinsic(node);
    const box = diagram.layoutOptions?.balanceInterfaceLabels ? balanceInterfaceCaption(measured) : measured;
    const cornerInset = text.terminal ? 0 : classifierCornerInset(node, box);
    if (cornerInset) {
      box.width += 2 * cornerInset;
      box.height += 2 * cornerInset;
      box.headerHeight += cornerInset;
      box.cornerInset = cornerInset;
    }
    // PlantUML “Layout Engines and Options”, minClassWidth. The minimum
    // reserves the body before routing. A template signature retains its
    // independent overhang and the measured caption keeps its font size.
    // https://plantuml.com/layout-engines
    const minimum = node.style?.minimumWidth;
    if (minimum !== undefined) box.width = Math.max(box.width,minimum + (box.template ? templateOverhang : 0));
    return reserveWorkflowCaptions(box, diagram, direction, text);
  };
  const measurements = diagram.nodes.map(measureNode);
  if (diagram.layoutOptions?.uniformClassifierWidth) reserveUniformWidths(measurements,authored.nodes,node=>
    measureNode(paintClassifier(node)));
  const stateRegions = diagram.type === 'state' && diagram.nodes.some(node => node.kind === 'region' ||
    node.kind === 'group' && node.descriptionShape === undefined);
  const edgeStyles = diagram.edges.map(edge => {
    const style = edge.style?.text;
    return text.terminal || !style || !Object.keys(style).length ? undefined : style;
  });
  const captionOptions = { wrapWidth: stateRegions ? 200 : 220, padding: diagram.swimlanes ? 8 : 12,
    omitEmptyRows: stateRegions || Boolean(diagram.swimlanes), visibilityIcons: diagram.visibilityIcons, textFormat: diagram.textFormat };
  const captions = diagram.edges.map((edge, index) => measureRelationshipName(edge, text, edgeStyles[index], captionOptions));
  const boundaryCaptions = boundaryCaptionPlan(diagram, captions);
  const engine = diagram.layoutOptions?.engine;
  const measured = engine === 'smetana' ? createSmetanaLayout(options.smetana) : engine === 'graphviz'
    ? options.graphviz ? createNativeGraphvizLayout(options.graphviz, diagnostics) : layoutMeasuredGraphviz : undefined;
  const layoutUnits = measured ?? (async (input: ElkNode) => {
    const snapshot = beginLayoutPass('elk',input);
    const layout = await new Elk().layout(input);
    snapshot?.(layout);
    return layout;
  });
  if (stateRegions) {
    return placeStateRegions(diagram, measurements, direction, captions, layoutUnits);
  }
  if (diagram.swimlanes) {
    // Uniform boxes reveal the provider's ranks without size-based offsets. The lane
    // pass applies the actual measured widths and heights to those ranks.
    const lanes = new Set(diagram.swimlanes);
    const columns = direction === 'down' || direction === 'up';
    const cells = diagram.nodes.filter(node => !lanes.has(node.id));
    const cellOwners = workflowLaneCells(diagram.nodes, lanes);
    const placeCell = (cell: GraphDiagram) => placeGraphGeometry({ ...projection, diagram: cell },
      { diagram: cell, anchors: flow.anchors }, text, options, diagnostics, authored, direction, noteRankReceivers);
    const measuredBoxes = new Map(measurements.map(row => [row.node.id, row]));
    const shared = await measureSwimlaneBands(diagram, cellOwners, measuredBoxes, placeCell);
    const local = await measureSwimlaneScopes(diagram, cellOwners, placeCell, shared.scopes);
    const scoped = new Map([...local, ...shared.scopes]);
    const rankIds = new Map(cells.map((node, index) => [node.id, 'cell-' + index]));
    const laneChains = scoped.size ? diagram.conditionalChains?.filter(chain =>
      chain.decisions.every(id => cellOwners.get(id) === id)) : diagram.conditionalChains;
    const conditionalTracks = conditionalLaneRanks({ ...diagram, conditionalChains: laneChains }, rankIds, direction);
    for (const band of shared.bands) {
      const root = rankIds.get(band.slices[0]!.node.id)!;
      for (const slice of band.slices) rankIds.set(slice.node.id, root);
    }
    shareWorkflowNoteRanks(rankIds, cellOwners, noteRankReceivers);
    for (const [id, root] of cellOwners) if (id !== root) rankIds.set(id, rankIds.get(root)!);
    const ranked = await layoutUnits({
      id: 'ranks',
      children: [...new Set(rankIds.values())].map(id => ({ id, width: 1, height: 1 })),
      // Comment tethers run through the same channels but do not rank the
      // workflow. A Comment introduces no flow (UML 2.5.1 §7.2.3.2).
      edges: rankedEdges.filter(edge => edge.kind !== 'annotation' && rankIds.get(edge.from) !== rankIds.get(edge.to)).map((edge, index) => ({
        id: 'rank-edge-' + index, sources: [rankIds.get(edge.from)!], targets: [rankIds.get(edge.to)!],
      })),
      layoutOptions: {
        'elk.algorithm': 'layered',
        'elk.direction': direction.toUpperCase(),
        'elk.randomSeed': String(diagram.seed),
        'elk.layered.cycleBreaking.strategy': 'GREEDY_MODEL_ORDER',
        'elk.layered.considerModelOrder.strategy': 'NODES_AND_EDGES',
        'elk.layered.nodePlacement.strategy': 'SIMPLE',
      },
    });
    const positions = new Map((ranked.children ?? []).map(node => [node.id, columns ? node.y! : node.x!]));
    const coordinates = new Map(cells.map(node => [node.id, positions.get(rankIds.get(node.id)!)!]));
    return placeSwimlanes(diagram, measurements, coordinates, direction, captions, conditionalTracks, cellOwners, scoped, shared.bands);
  }
  const boundaryColumns = stateBoundaryDemand(diagram, measurements);
  const childIndexes = new Map<string | undefined, number[]>();
  for (const [index, { node }] of measurements.entries()) {
    const children = childIndexes.get(node.parent) ?? [];
    children.push(index);
    childIndexes.set(node.parent, children);
  }
  const hierarchy = diagram.nodes.some(node => node.parent !== undefined);
  const compactInterfaces = diagram.edges.some(edge => edge.interfaces || edge.associationAttachment?.interfaces);
  const spacing = graphMinimumSpacing(diagram, diagram.spacing + graphRankPadding);
  const root: ElkNode = {
    id: 'root',
    layoutOptions: {
      'elk.algorithm': 'layered',
      'elk.direction': direction.toUpperCase(),
      'elk.edgeRouting': 'ORTHOGONAL',
      ...(hierarchy && { 'elk.hierarchyHandling': 'INCLUDE_CHILDREN' }),
      'elk.padding': '[top=40,left=48,bottom=40,right=48]',
      'elk.spacing.nodeNode': String(spacing.nodes),
      'elk.layered.spacing.nodeNodeBetweenLayers': String(Math.max(
        spacing.ranks, compactInterfaces ? compactInterfaceRankGap : 0,
      )),
      'elk.layered.considerModelOrder.strategy': 'NODES_AND_EDGES',
      'elk.randomSeed': String(diagram.seed),
    },
  };
  const ids = new Map(diagram.nodes.map((node, index) => [node.id, `node-${index}`]));
  const portRules = diagramRules.filter(({ selector }) => selector.target === 'element' || selector.target === 'port');
  const portViews = new Map<string, PortView>();
  const rowPorts = mapEntryPorts(diagram, measurements, direction);
  const graphNodes = measurements.map(({ node, width, height }): ElkNode => {
    const entryPorts = rowPorts.byOwner.get(node.id);
    const ports = [
      ...portLayoutInput(node, ids, text, portRules, portViews),
      ...(qualifiersByOwner.get(node.id) ?? []).map(qualifierPort),
      ...(entryPorts ?? []),
    ];
    return {
      id: ids.get(node.id)!, width, height,
      ...(ports.length && {
        ports, layoutOptions: { 'elk.portConstraints': entryPorts ? 'FIXED_POS' : 'FIXED_SIDE', 'elk.portLabels.placement': '[OUTSIDE]' },
      }),
    };
  });
  root.children = (childIndexes.get(undefined) ?? []).map(index => graphNodes[index]!);
  const ovalScopes: OvalScope[] = [];
  for (const [index, { node, headerHeight, height, compartments, descriptionProse }] of measurements.entries()) {
    const children = childIndexes.get(node.id);
    if (!children?.length) continue;
    graphNodes[index]!.children = children.map(child => graphNodes[child]!);
    // UML 2.5.1 §11.2.4 places the parts below the ordinary classifier
    // compartments. Reserve the measured member rows as well as the heading.
    const hiddenPackage = packageFrameHidden(node);
    const inset = hiddenPackage && !node.ports.length ? 0 : 30;
    const captionSpace = boundaryCaptions.insets.get(node.id);
    const contentTop = (hiddenPackage ? inset : (compartments.length ? height : headerHeight + (descriptionProse?.height ?? 0)) + 20)
      + (captionSpace?.north ?? 0);
    if (node.descriptionShape === 'storage')
      ovalScopes.push({ node: graphNodes[index]!, metrics: measurements[index]!, contentTop });
    const columns = boundaryColumns.get(node.id);
    const left = inset + (componentView(node) === 'uml1' ? componentGutter : 0) + (columns?.west ?? 0) + (captionSpace?.west ?? 0);
    const bottom = inset + (captionSpace?.south ?? 0), right = inset + (columns?.east ?? 0) + (captionSpace?.east ?? 0);
    if (columns) graphNodes[index]!.height = Math.max(graphNodes[index]!.height ?? 0, contentTop + columns.height + 34);
    graphNodes[index]!.layoutOptions = {
      ...graphNodes[index]!.layoutOptions,
      'elk.padding': `[top=${contentTop},left=${left},bottom=${bottom},right=${right}]`,
      ...(diagram.layoutOptions?.nodeSpacing !== undefined && { 'elk.spacing.nodeNode': String(spacing.nodes) }),
      'elk.layered.spacing.nodeNodeBetweenLayers': String(diagram.layoutOptions?.rankSpacing ?? 20),
    };
  }
  // ELK ids are private to the layout pass. Reversal for placement must
  // never swap the model's specific and general endpoints.
  const associationClassRoutesByIndex = associationClassRoutes(diagram, ids, root, graphNodes);
  const relationNotes = relationshipNoteWaypoints(diagram, root, graphNodes, associationClassRoutesByIndex);
  const graphEndpoint = (edge: DiagramEdge, index: number, end: 'from' | 'to') => {
    const row = mapEntryPortId(index, end);
    if (rowPorts.ids.has(row)) return row;
    const qualifier = qualifierId(index, end);
    return qualifierIds.has(qualifier) ? qualifier : ids.get(edge[end])!;
  };
  const independent = new Set<number>();
  root.edges = diagram.edges.flatMap((edge, index): ElkExtendedEdge[] => {
    // The owning scope already includes the local caption's inset.
    // Supplying the same caption as a provider label would reserve it twice.
    const caption = boundaryCaptions.localLabels.has(index) ? undefined : captions[index];
    const labels = caption ? [{
      text: caption.lines.join('\n'), width: caption.width, height: caption.height,
      // ELK Inline Edge Labels, center placement. Keep a measured
      // caption gap regardless of which vector backend draws it.
      // https://eclipse.dev/elk/reference/options/org-eclipse-elk-edgeLabels-inline.html
      layoutOptions: { 'elk.edgeLabels.placement': 'CENTER',
        ...(edge.labelPlacement === 'node' && { 'elk.edgeLabels.inline': 'true' }) },
    }] : undefined;
    const sources = [graphEndpoint(edge, index, 'from')], targets = [graphEndpoint(edge, index, 'to')];
    const associationClass = associationClassRoutesByIndex.get(index);
    const noteWaypoint = relationNotes.waypoints.get(index);
    const intermediate = associationClass ?? noteWaypoint;
    // PlantUML Layout Engines and Options, “norank”. Compute ranks from
    // the remaining requests. Route this same relationship after the
    // provider returns measured nodes.
    // https://plantuml.com/layout-engines
    if (edge.rankConstraint === false) {
      independent.add(index);
      return [];
    }
    return intermediate
      ? [
        { id: `edge-${index}`, sources, targets: [intermediate.junction], labels },
        { id: intermediate.tail, sources: [intermediate.junction], targets },
        ...(associationClass ? [{ id: associationClass.link, sources: [associationClass.junction],
          targets: [ids.get(associationClass.classifier)!] }] : []),
        ...relationshipNoteRequests(noteWaypoint, ids),
      ]
      : [{ id: `edge-${index}`, sources, targets, labels }];
  });
  const scoped = hierarchy || graphNodes.some(node => node.ports?.length);
  const noteUnits = groupGraphNoteUnits(root, diagram, ids, relationNotes.anchors);
  const affinityUnits = groupMeasuredAffinities(root, diagram.layoutGroups, ids, noteUnits);
  const conditionalUnits = groupConditionalPredicates(root, diagram, ids);
  const measuredUnits = noteUnits.size > 0 || affinityUnits.size > 0 || conditionalUnits.wrappers.size > 0;
  const tetherRanks = associationTetherRanks(diagram, root, ids);
  const measureScope = async (scope: ElkNode) => {
    const layout = packVerticalConditionalRows(scope, conditionalUnits) ?? await packGraphNoteScope(scope, noteUnits, layoutUnits);
    const requests = tetherRanks.get(scope.id);
    return requests ? fitAssociationTetherRanks(layout, requests, diagram.spacing) : layout;
  };
  const result = await layoutOvalScopes(root, ovalScopes, measuredUnits || tetherRanks.size || scoped && measured
    ? node => layoutMeasuredScopes(node, measuredUnits || tetherRanks.size ? measureScope : layoutUnits)
    : layoutUnits);
  const positions = new Map<string, { box: ElkNode; point: Point; depth: number }>();
  const routes = new Map<string, { edge: ElkExtendedEdge; scope: Point }>();
  const pending = [{ box: result, point: { x: 0, y: 0 }, depth: -1 }];
  for (let cursor = 0; cursor < pending.length; cursor++) {
    const { box, point, depth } = pending[cursor]!;
    const absolute = { x: point.x + (box.x ?? 0), y: point.y + (box.y ?? 0) };
    positions.set(box.id, { box, point: absolute, depth });
    for (const edge of box.edges ?? []) routes.set(edge.id, { edge, scope: absolute });
    const childDepth = noteUnits.has(box.id) || affinityUnits.has(box.id) || conditionalUnits.wrappers.has(box.id) ? depth : depth + 1;
    for (const child of box.children ?? []) pending.push({ box: child, point: absolute, depth: childDepth });
  }
  const nodes: PlacedNode[] = measurements.map((node, index) => {
    const placed = positions.get(`node-${index}`);
    if (!placed) throw new Error(`Layout omitted node "${node.node.id}".`);
    return {
      ...node, ...placed.point, depth: placed.depth, hasChildren: Boolean(placed.box.children?.length),
      width: placed.box.width ?? node.width, height: placed.box.height ?? node.height,
      ports: placedPorts(node.node, placed.box.ports ?? [], placed.point, ids, portViews),
    };
  });
  const associationClassLinks: AssociationClassLink[] = [];
  const noteLinks: RelationshipNoteLeader[] = [];
  const routePoints = (id: string): Point[] => {
    const route = routes.get(id);
    if (!route) throw new Error(`Layout omitted relationship "${id}".`);
    return edgePoints(route.edge, positions.get(route.edge.container ?? '')?.point ?? route.scope);
  };
  const nodeIndex = new Map(nodes.map(node => [node.node.id, node]));
  const placedEndpoint = (edge: DiagramEdge, index: number, end: 'from' | 'to') => {
    const owner = nodeIndex.get(edge[end].split('.', 1)[0]!)!;
    const ownerId = ids.get(owner.node.id)!;
    const targetId = graphEndpoint(edge, index, end);
    const port = positions.get(ownerId)?.box.ports?.find(item => item.id === targetId);
    if (!port || port.x === undefined || port.y === undefined) return owner;
    return { x: owner.x + port.x, y: owner.y + port.y, width: port.width ?? 0, height: port.height ?? 0 };
  };
  const edges: PlacedEdge[] = diagram.edges.map((edge, index) => {
    if (independent.has(index)) {
      const owners = new Set([edge.from.split('.', 1)[0]!, edge.to.split('.', 1)[0]!]);
      const excluded = new Set<string>();
      for (const endpoint of owners) {
        for (let owner = nodeIndex.get(endpoint); owner && !excluded.has(owner.node.id);
          owner = owner.node.parent ? nodeIndex.get(owner.node.parent) : undefined) excluded.add(owner.node.id);
      }
      const obstacles = nodes.filter(node => !excluded.has(node.node.id));
      const source = placedEndpoint(edge, index, 'from');
      const target = graphEndpoint(edge, index, 'from') === graphEndpoint(edge, index, 'to')
        ? source : placedEndpoint(edge, index, 'to');
      const points = routeIndependentEdge(source, target, obstacles);
      const captionBounds = nodes.map(node => owners.has(node.node.id) || !excluded.has(node.node.id)
        ? node : { ...node, height: node.headerHeight });
      return { edge, points, labels: routeIndependentLabel(points, captions[index], captionBounds) };
    }
    const placed = routes.get(`edge-${index}`);
    if (!placed) throw new Error(`Layout omitted relationship ${index}.`);
    // ELK reports compound route coordinates relative to edge.container,
    // even for edges it returns in the root edges array.
    const offset = positions.get(placed.edge.container ?? '')?.point ?? placed.scope;
    const labels: PlacedEdgeLabel[] = (placed.edge.labels ?? []).map(label => ({
      ...captions[index]!, x: (label.x ?? 0) + offset.x, y: (label.y ?? 0) + offset.y,
      width: label.width ?? 0, height: label.height ?? 0, position: 'center' as const,
    }));
    const points = edgePoints(placed.edge, offset);
    const attachment = associationClassRoutesByIndex.get(index);
    const noteWaypoint = relationNotes.waypoints.get(index);
    const intermediate = attachment ?? noteWaypoint;
    if (intermediate) points.push(...routePoints(intermediate.tail).slice(1));
    if (boundaryCaptions.localLabels.has(index)) labels.push(...routeIndependentLabel(points, captions[index], []));
    if (attachment) associationClassLinks.push({ edgeIndex: index, classifier: attachment.classifier, points: routePoints(attachment.link) });
    for (const note of noteWaypoint?.notes ?? []) if (!note.floating)
      noteLinks.push({ edgeIndex: index, note: note.note, points: routePoints(note.link) });
    return { edge, points, labels };
  });
  const noteAnchors = [...relationNotes.waypoints].map(([edgeIndex, waypoint]) =>
    ({ edgeIndex, point: { ...positions.get(waypoint.junction)!.point } }));
  const relationshipNotes = new Set(diagram.nodes.flatMap(node =>
    node.attachment && 'edge' in node.attachment && !node.attachment.floating ? [node.attachment.edge] : []));
  // UML 2.5.1 §§7.8.2.5 and 11.5.4. Fit a Comment or box attachment
  // to the measured relationship. PlantUML's “norank” layout option
  // lets the tether stay out of the provider's ranked edge requests.
  // https://www.omg.org/spec/UML/2.5.1/PDF
  // https://plantuml.com/layout-engines
  for (const [edgeIndex, placed] of edges.entries()) {
    const edge = placed.edge;
    const independentAttachment = edge.associationAttachment?.rankConstraint === false || edge.associationAttachment?.layout !== undefined;
    if (!independentAttachment && !independent.has(edgeIndex)) continue;
    const box = associationBox(edge);
    const classifier = box && nodeIndex.get(box);
    const hasNote = independent.has(edgeIndex) && edge.id !== undefined && relationshipNotes.has(edge.id);
    if (!classifier && !hasNote) continue;
    const point = relationshipRouteMiddle(placed.points);
    if (hasNote) noteAnchors.push({ edgeIndex, point: { ...point } });
    if (classifier) {
      const ancestry = new Set<string>();
      const origins: (PlacedNode | undefined)[] = [classifier];
      // An unranked annotation can start inside either endpoint's
      // enclosing package. Permit the route to leave those frames.
      if (edge.associationAttachment) for (const endpoint of [edge.from, edge.to]) {
        const parent = nodeIndex.get(endpoint.split('.', 1)[0]!)?.node.parent;
        if (parent) origins.push(nodeIndex.get(parent));
      }
      for (const start of origins) {
        for (let owner = start; owner && !ancestry.has(owner.node.id);
          owner = owner.node.parent ? nodeIndex.get(owner.node.parent) : undefined) ancestry.add(owner.node.id);
      }
      const obstacles = nodes.filter(node => !ancestry.has(node.node.id));
      const points = routeIndependentEdge({ ...point, width: 0, height: 0 }, classifier, obstacles);
      associationClassLinks.push({ edgeIndex, classifier: classifier.node.id, points });
    }
  }
  const widening = [...associationClassLinks, ...noteLinks, ...noteAnchors.map(({ point }) => ({ points: [point] }))];
  const expansion = expandGraphEdgeLengths(diagram, direction, nodes, edges, widening);
  const qualifiers = nodes.flatMap(node => {
    const ports = positions.get(ids.get(node.node.id)!)?.box.ports ?? [];
    return placeQualifiers(node, qualifiersByOwner.get(node.node.id) ?? [], ports);
  });
  fitClassicComponentEnds(nodes, edges);
  fitInterfaceEnds(nodes, edges);
  fitUseCaseEnds(nodes, edges);
  const annotations = placeWorkflowCaptions(nodes, edges);
  fitWorkflowEnds(nodes, edges);
  fitAssociationHubs(nodes, edges);
  fitTemplateEnds(nodes, edges);
  if (!text.terminal) fitClassifierCornerReceptions(nodes, edges);
  if (associationClassLinks.length) {
    const nodesById = new Map(nodes.map(node => [node.node.id, node]));
    for (const attachment of associationClassLinks) {
      fitTemplateEndpoint(nodesById.get(attachment.classifier)!, attachment.points, 'to');
    }
  }
  attachQualifiers(qualifiers, edges);
  const size = {
    width: Math.ceil((result.width ?? 0) + (expansion?.width ?? 0)),
    height: Math.ceil((result.height ?? 0) + (expansion?.height ?? 0)),
  };
  for (const index of independent) {
    const { points, labels } = edges[index]!;
    for (const point of points) {
      size.width = Math.max(size.width, Math.ceil(point.x + 16));
      size.height = Math.max(size.height, Math.ceil(point.y + 16));
    }
    for (const label of labels) {
      size.width = Math.max(size.width, Math.ceil(label.x + label.width + 16));
      size.height = Math.max(size.height, Math.ceil(label.y + label.height + 16));
    }
  }
  const memberWaypoints = new Map([
    ...associationClassLinks.map(({ edgeIndex, points }) => [edgeIndex, points[0]!] as const),
    ...noteAnchors.map(({ edgeIndex, point }) => [edgeIndex, point] as const),
  ]);
  placeMemberLinkReceptions(nodes, edges, qualifiers, size, memberWaypoints);
  const ownershipDots = placeOwnershipDots(edges, qualifiers);
  const interfaceGlyphs = placeAssemblyGlyphs(nodes, edges);
  placeAssociationLabels(nodes, edges, size, text, { edgeStyles, decorations: qualifiers, plain: diagram.textFormat === 'plain' });
  return {
    ...size, nodes, edges,
    ...(annotations.length && { annotations }),
    ...(interfaceGlyphs.length && { interfaceGlyphs }),
    ...(associationClassLinks.length && { associationClassLinks }),
    ...(noteLinks.length && { noteLinks }),
    ...(noteAnchors.length && { noteAnchors }),
    ...(qualifiers.length && { qualifiers }),
    ...(ownershipDots.length && { ownershipDots }),
  };
}

function edgePoints(result: ElkExtendedEdge, offset: Point): Point[] {
  const sections = result.sections ?? [];
  if (!sections.length) throw new Error(`Layout omitted the route for "${result.id}".`);
  return sections.flatMap(section => [section.startPoint, ...(section.bendPoints ?? []), section.endPoint])
    .map(point => ({ x: point.x + offset.x, y: point.y + offset.y }));
}

export async function renderGraph(diagram: GraphDiagram, options: RenderOptions = {}, diagnostics: Diagnostic[] = []) {
  const backend = getDiagramRenderingBackend(diagram, options);
  const view = graphRenderingView(diagram);
  const layout = await placeProjectedGraph(view, backend.text, backend.id, options, diagnostics, diagram);
  const document = documentLayout(diagram, graphShadowExtent(layout.nodes, layout, view.hidden), backend.text);
  const pageBackground = resolvePageStyle(diagram).background;
  const canvas = diagramDrawingSurface(diagram, options, backend, pageBackground);
  paintGraph(diagram, layout, document, canvas, pageBackground, backend.id, view);
  const { width, height } = document;
  const drawing = canvas.svg(width, height);
  const svg = diagram.exportOptions?.svg?.interactive && options.pngPresentation !== 'braille' ? addGraphFocus(drawing, diagram.type) : drawing;
  return { svg, width, height, layout, document };
}

export function paintGraph(
  source: GraphDiagram, layout: GraphLayout, document: DocumentLayout, canvas: DrawingSurface, pageBackground?: BackgroundPaint,
  renderer: RendererName = 'inkstick', view: GraphView = graphRenderingView(source),
): void {
  const { diagram, hidden } = view;
  paintDocument(canvas, diagram, document);
  const interactive = diagram.exportOptions?.svg?.interactive === true;
  // Conditional link ink follows the visible owner fill, including for
  // an owned Port caption drawn beyond the classifier boundary.
  // PlantUML Colors, Automatic Font Color, https://plantuml.com/color.
  const appearance = diagram.theme === 'paper' && diagram.colorScheme !== 'dark'
    ? undefined : baseAppearance(diagram.theme, diagram.colorScheme);
  const placedNodes = new Map(appearance ? layout.nodes.map(({ node }) => [node.id, node]) : []);
  const swatches = new Map(appearance ? diagram.nodes.map((node, index) => [
    node.id, themedClassifierSwatch(appearance, index, renderer, pageBackground, placedNodes.get(node.id)?.style?.color),
  ]) : []);
  const linkSurface = ({ id, style, kind }: DiagramNode) => {
    if (style?.fill === 'none') return 'transparent';
    if (style?.background !== undefined || kind === 'actor') return style?.background;
    return swatches.get(id)?.[1] ?? defaultNodeBackground;
  };
  const paintNode = (node: DiagramNode, draw: () => void) => drawFocusNode(canvas, node, interactive,
    () => canvas.withLinkSurface(linkSurface(node), draw));
  const relationships = new Map(diagram.edges.flatMap(edge => edge.id ? [[edge.id, edge]] : []));
  const hiddenOwner = (owner: string) => hidden.has(owner) || view.maskedFrames.has(owner);
  const edgeHidden = (edge: FlowRouteEdge) => {
    if (graphViewEdgeHidden(edge, view) || edge.flowTerminals?.every(ends => ends.some(hiddenOwner))) return true;
    const bound = edge.kind === 'association-class-binding' && relationships.get(edge.to);
    return !!bound && graphViewEdgeHidden(bound, view);
  };
  const nodeFor = (endpoint: string) => endpoint.split('.', 1)[0]!;
  const edgeOwners = (edge: FlowRouteEdge): string[] => {
    if (edge.flowTerminals) return [...new Set(edge.flowTerminals.flat())];
    const relation = edge.kind === 'association-class-binding' ? relationships.get(edge.to) : undefined;
    const endpoints = relation ? [edge.from, nodeFor(relation.from), nodeFor(relation.to)] : [nodeFor(edge.from), nodeFor(edge.to)];
    const box = associationBox(edge);
    if (box) endpoints.push(box);
    return endpoints;
  };
  const isFrame = (node: PlacedNode) => node.node.kind === 'package' || node.node.kind === 'system' ||
    node.lane || node.regionArea || node.hasChildren || node.containerTab !== undefined;
  canvas.translate(document.body.x, document.body.y, () => {
    const frames = layout.nodes.filter(isFrame).sort((a, b) => a.depth - b.depth);
    for (const node of frames) {
      if (hidden.has(node.node.id)) continue;
      if (node.regionArea) {
        canvas.link(node.node.link, () => {
          node.header.forEach(({ text }, index) => canvas.text(text, node.x + node.width / 2, node.y + 12 + index * LINE_HEIGHT));
        }, node);
        continue;
      }
      paintNode(node.node, () => {
        if (node.lane) return drawSwimlane(canvas, node);
        if (node.containerTab !== undefined) return drawLocalContainer(canvas, node);
        if (node.node.kind === 'system') return drawUseCase(canvas, node);
        if (isDescriptionNode(node.node)) return drawDescriptionNode(canvas, node);
        if (node.node.kind !== 'package') return drawClassifierNode(canvas, node, swatches.get(node.node.id));
        canvas.group(`data-node="${escapeXml(node.node.id)}" data-kind="package"`, () => {
          if (packageFrameHidden(node.node)) return;
          // UML 2.5.1 §12.2.4 depicts Package as a tabbed frame. The
          // compound layout reserves the measured header before placing children.
          const tab = packageTabWidth(node.width);
          canvas.tabbedFrame(node.x, node.y, node.width, node.height, tab, node.node.id);
          node.header.forEach(({ text }, index) =>
            canvas.text(text, node.x + 20, node.y + 29 + index * LINE_HEIGHT, undefined, 'left'));
        }, node.node.link, node);
      });
    }
    for (const separator of layout.separators ?? []) {
      if (hidden.has(separator.state)) continue;
      drawFocusContext(canvas, [separator.state], interactive, () =>
        canvas.group(`data-state-region-separator="${escapeXml(separator.state)}" data-orientation="${separator.orientation}"`, () =>
          canvas.line([...separator.points], `${separator.state}:region:${separator.after}`, true)));
    }
    const nodesById = new Map(diagram.nodes.map(node => [node.id, node]));
    for (const annotation of layout.annotations ?? []) {
      if (hiddenOwner(annotation.node)) continue;
      const condition = annotation.role === 'condition-caption';
      drawFocusContext(canvas, [annotation.node], interactive, () =>
        canvas.group(`data-node-annotation="${escapeXml(annotation.node)}" data-annotation-role="${annotation.role}"`, () => {
          let top = annotation.y;
          for (const row of annotation.styledRows) {
            drawStyledCaption(canvas, row, annotation.x + 6, annotation.x + annotation.width - 6, top, condition ? 'left' : 'center', pageBackground);
            top += row.height ?? LINE_HEIGHT;
          }
        }, condition ? nodesById.get(annotation.node)?.link : undefined, annotation));
    }
    const junctionArms = new Map<string, boolean>();
    if (diagram.nodes.some(node => isSplitJunction(node.kind))) for (const { edge } of layout.edges) {
      if (edge.kind === 'annotation') continue;
      for (const [id, kind] of [[edge.from, 'split'], [edge.to, 'split-merge']] as const) {
        if (nodesById.get(id)?.kind === kind)
          junctionArms.set(id, junctionArms.get(id) === true || !edgeHidden(edge) && graphEdgeVisible(edge));
      }
    }
    const glyphByEdge = new Map<number, CompactInterfaceGlyph[]>();
    for (const glyph of layout.interfaceGlyphs ?? []) {
      const group = glyphByEdge.get(glyph.edgeIndex) ?? [];
      group.push(glyph);
      glyphByEdge.set(glyph.edgeIndex, group);
    }
    layout.edges.forEach((placed, index) => {
      const { edge, points, cornerRadii, shaftCornerRadii, inheritanceGroup } = placed;
      if (edgeHidden(edge) || !graphEdgeVisible(edge)) return;
      const { source, target, dashed, authoredEnds } = edgeViewNotation(edge, nodesById.get(edge.to));
      const pen = edgeShaftPaint(edge.style, renderer);
      const adornments = authoredEnds ? undefined : associationTerminalDisplay(edge);
      const sourceMarker = adornments?.source ? associationMarker(adornments.source) : source;
      const targetMarker = adornments?.target ? associationMarker(adornments.target) : target;
      const companion = (end: AssociationEnd) => {
        const terminal = adornments?.[end];
        return terminal?.wholePart ? ` data-${end}-companion-marker="${associationNavigation(terminal)}"` : '';
      };
      const edgeId = edge.id ?? String(index);
      const grouped = inheritanceGroup && layout.inheritanceGroups?.[inheritanceGroup.index];
      const flow = placed.derived === 'flow-anchor' || placed.derived === 'flow-jump'
        ? ` data-flow-view="${placed.derived}" data-semantic-edge="${escapeXml(placed.semanticEdge ?? '')}"` : '';
      const kind = flow ? 'view-connection' : edge.kind;
      const attrs = `data-edge="${escapeXml(edgeId)}" data-kind="${kind}" data-source-marker="${sourceMarker}" data-target-marker="${targetMarker}"` + flow +
        companion('source') + companion('target') + (grouped ? ` data-inheritance-branch="${inheritanceGroup.index}"` : '');
      const stroke = edge.style?.parallel || edge.interfaces ? ` data-stroke="${edge.style?.line ?? (dashed ? 'dashed' : 'solid')}"` : '';
      const binding = edge.kind === 'association-class-binding'
        ? ` data-association-class="${escapeXml(edge.from)}" data-association="${escapeXml(edge.to)}"` : '';
      const key = `edge-${index}`;
      const glyphs = glyphByEdge.get(index) ?? [];
      const assembly = edge.interfaces ? undefined : glyphs[0];
      const compact = edge.interfaces ? glyphs : [];
      // SVG 2 §16.2 links the painted connector at its own geometry.
      // Use the route's individual strokes so adjacent nodes and empty
      // space within a bent connection keep their own hit tests.
      // https://www.w3.org/TR/SVG2/linking.html#Links
      drawFocusContext(canvas, edgeOwners(edge), interactive, () => canvas.group(attrs + stroke + binding, () => {
        if (grouped) {
          const branch = inheritanceBranch(placed, grouped);
          const radii = cornerRadii && (inheritanceGroup.end === 'source'
            ? cornerRadii.slice(-branch.length) : cornerRadii.slice(0, branch.length));
          canvas.arrow(branch, inheritanceGroup.end === 'target' ? 'none' : target, key,
            dashed, pen, inheritanceGroup.end === 'source' ? 'none' : source, false, radii);
          return;
        }
        const terminalRoute = adornments ? ownershipDotRoute(edge, points) : points;
        // A transition has one mark at each logical end. Trim the
        // shared route before offsetting any parallel painted shafts.
        const route = edge.sourceDecoration || edge.targetDecoration
          ? paintTransitionDecorations(canvas, edge, terminalRoute, key, pen, pageBackground)
          : terminalRoute;
        const routeRadii = cornerRadii && (route === points ? cornerRadii : route.map(point =>
          cornerRadii[points.findIndex(original => original.x === point.x && original.y === point.y)] ?? 0));
        const drawSegment = (segment: Point[], style: ArrowShaft | undefined, mark: string, first: boolean, last: boolean,
          radii?: readonly number[]) => {
          if (adornments) return drawAssociationTerminals(canvas, {
            source: first ? adornments.source : undefined,
            target: last ? adornments.target : undefined,
          }, segment, mark, dashed, style, radii);
          const from = first ? source : 'none', to = last ? target : 'none';
          if (authoredEnds) return canvas.arrow(segment, to, mark, dashed, style, from, true, radii);
          // A whole-part marker paints at the semantic source.
          const fromEnd = from !== 'none';
          canvas.arrow(fromEnd ? [...segment].reverse() : segment, fromEnd ? from : to, mark, dashed, style, undefined, false,
            fromEnd && radii ? [...radii].reverse() : radii);
        };
        const inlineLabel = placed.labels.find(label => label.inlineNode);
        const inlineClearance = inlineLabel ? inlineShaftClearance(placed, renderer) : 0;
        const draw = (shaft: Point[], style: ArrowShaft | undefined, mark: string, radii?: readonly number[]) => {
          if (assembly) return drawAssemblyStems(canvas, shaft, assembly, mark, dashed, style);
          if (!compact.length && !inlineLabel) return drawSegment(shaft, style, mark, true, true, radii);
          if (!compact.length && inlineLabel) {
            for (const [partIndex, part] of inlineLabelShafts(shaft, inlineLabel, inlineClearance).entries()) {
              const corners = radii?.length ? part.map(point => radii[shaft.indexOf(point)] ?? 0) : undefined;
              drawSegment(part, style, mark + ':caption:' + partIndex, part[0] === shaft[0],
                part.at(-1) === shaft.at(-1), corners);
            }
            return;
          }
          const parts = compactInterfaceRoute(shaft, compact);
          for (const [partIndex, part] of parts.entries()) if (part.length > 1)
            drawSegment(part, style, mark + ':part:' + partIndex, partIndex === 0, partIndex === parts.length - 1);
        };
        const shafts = placeParallelShafts(edge, route, renderer);
        if (!shafts) {
          if (assembly) drawAssembly(canvas, points, assembly, key, dashed, pen);
          else draw(route, pen, key, routeRadii);
          return;
        }
        for (const shaft of shafts) {
          if (shaft.style.hidden) continue;
          const color = escapeXml(shaft.style.color ?? 'default');
          const line = shaft.style.line ?? (dashed ? 'dashed' : 'solid');
          canvas.group(`data-arrow-shaft="${shaft.index}" data-shaft-offset="${shaft.offset}" data-shaft-color="${color}" data-shaft-line="${line}"`,
            () => draw(shaft.points, shaft.style, key + ':shaft:' + shaft.index, shaftCornerRadii?.[shaft.index]));
        }
        if (assembly) drawAssemblySymbol(canvas, assembly, key, pen);
      }, edge.link), true);
      for (const glyph of compact) drawCompactInterface(canvas, glyph, edgeId, key + ':interface:' + glyph.position,
        edge.interfaces?.fills?.[glyph.position], pen);
    });
    for (const [index, group] of (layout.inheritanceGroups ?? []).entries()) {
      if (hidden.has(group.parent)) continue;
      const relationships = group.members.map(member => layout.edges[member.edgeIndex]!);
      const owners = [...new Set(relationships.flatMap(({ edge }) => edgeOwners(edge)))];
      const ids = relationships.map(({ edge }, position) => edge.id ?? String(group.members[position]!.edgeIndex));
      const style = resolveStyle(diagram, { target: 'edge' });
      const groupAttrs = `data-inheritance-group="${index}" data-inheritance-parent="${escapeXml(group.parent)}"` +
        ` data-inheritance-edges="${escapeXml(ids.join(' '))}"`;
      drawFocusContext(canvas, owners, interactive, () => canvas.group(groupAttrs, () =>
        canvas.arrow([group.junction, group.tip], 'triangle', `inheritance-${index}`, false,
          { color: style?.color, roughness: style?.roughness })), true);
    }
    for (const link of layout.associationClassLinks ?? []) {
      const edge = diagram.edges[link.edgeIndex]!;
      if (hidden.has(link.classifier) || edgeHidden(edge) || !graphEdgeVisible(edge)) continue;
      const edgeId = edge.id ?? String(link.edgeIndex);
      const owner = edge.associationClass ? 'data-association-class' : 'data-association-attachment';
      const attachment = edge.associationAttachment;
      const annotation = associationTetherView(edge);
      // The annotation starts on the path and ends at the attached box.
      // Apply the shared end-symbol vocabulary to those two positions.
      // PlantUML Deployment, “Appendix: All type of arrow head or '0' arrow”.
      // https://plantuml.com/deployment-diagram
      const marks = annotation && (annotation.endNotation || annotation.navigation !== undefined)
        ? edgeNotation(annotation) : undefined;
      const markerAttrs = marks ? ` data-attachment-source-marker="${marks.source}" data-attachment-target-marker="${marks.target}"` : '';
      drawFocusContext(canvas, edgeOwners(edge), interactive, () =>
        canvas.group(`${owner}="${escapeXml(link.classifier)}" data-association="${escapeXml(edgeId)}"${markerAttrs}`, () => {
          const { style, label, interfaceGlyphs } = link;
          if (style?.hidden) return;
          const key = `association-class-${link.edgeIndex}`;
          const fallback = attachment || style ? mutedInkFor(renderer, diagram) : undefined;
          const pen = { color: fallback, ...style, width: style?.width ?? (style?.line === 'bold' ? 4 : undefined) };
          if (pen.width !== 0) {
            const parts = interfaceGlyphs?.length ? compactInterfaceRoute(link.points, interfaceGlyphs) : [link.points];
            for (const [index, part] of parts.entries()) {
              if (part.length < 2) continue;
              const partKey = index ? key + ':part:' + index : key;
              if (marks?.authoredEnds) canvas.arrow(part, index + 1 === parts.length ? marks.target : 'none', partKey,
                true, pen, index === 0 ? marks.source : 'none', true);
              else canvas.line(part, partKey, true, pen);
            }
          }
          for (const glyph of interfaceGlyphs ?? []) {
            canvas.group(`data-association-interface="${glyph.position}" data-interface-kind="${glyph.kind}"`, () =>
              drawCompactInterface(canvas, glyph, edgeId, key + ':interface:' + glyph.position,
                attachment?.interfaces?.fills?.[glyph.position], pen));
          }
          if (label) canvas.group('data-association-attachment-label="true"', () => drawRelationshipRows(canvas, label));
        }), true);
    }
    for (const link of layout.noteLinks ?? []) {
      // UML 2.5.1 §7.2.4 keeps the Comment on the annotated element.
      // The tether index addresses the measured route. A flow anchor can
      // split that route and move its slot away from the authored index.
      // https://www.omg.org/spec/UML/2.5.1/PDF
      const edge = layout.edges[link.edgeIndex]!.edge;
      if (hidden.has(link.note) || edgeHidden(edge) || !graphEdgeVisible(edge) || link.points.length < 2) continue;
      const note = nodesById.get(link.note)!;
      drawFocusContext(canvas, [note.id, ...edgeOwners(edge)], interactive, () =>
        canvas.group(`data-note-owner="${escapeXml(note.id)}" data-note-edge="${escapeXml(edge.id!)}"`, () =>
          canvas.line(link.points, 'relationship-note:' + note.id, true, { color: note.style?.color })), true);
    }
    for (const node of layout.nodes) {
      if (hidden.has(node.node.id)) continue;
      if (isFrame(node)) continue;
      paintNode(node.node, () => {
        if (node.node.kind === 'association') return drawAssociationHub(canvas, node);
        if (node.node.kind === 'note') return drawGraphNote(canvas, node, renderer);
        if (node.node.descriptionShape) return drawDescriptionNode(canvas, node);
        if (node.node.kind === 'actor' || node.node.kind === 'usecase') return drawUseCase(canvas, node);
        if (node.node.stateNotation) return drawStateStencil(canvas, node);
        if (workflowShapes.has(node.node.kind)) return drawWorkflow(canvas, node, junctionArms.get(node.node.id));
        if (node.node.kind === 'interaction') return drawInteractionReference(canvas, node);
        const symbol = interfaceSymbol(node.node);
        if (symbol) return drawInterfaceSymbol(canvas, node, symbol);
        if (isDescriptionNode(node.node)) return drawDescriptionNode(canvas, node);
        drawClassifierNode(canvas, node, swatches.get(node.node.id));
      });
    }
    for (const { node, ports } of layout.nodes) if (ports.length && !hidden.has(node.id))
      drawFocusContext(canvas, [node.id], interactive,
        () => canvas.withLinkSurface(linkSurface(node), () => drawPorts(canvas, node.id, ports, pageBackground)));
    for (const qualifier of layout.qualifiers ?? []) {
      const edge = diagram.edges[qualifier.edgeIndex]!;
      if (edgeHidden(edge) || !graphEdgeVisible(edge)) continue;
      drawFocusContext(canvas, edgeOwners(edge), interactive,
        () => drawQualifier(canvas, qualifier, edge.id ?? String(qualifier.edgeIndex)), true);
    }
    for (const dot of layout.ownershipDots ?? []) {
      const edge = diagram.edges[dot.edgeIndex]!;
      if (edgeHidden(edge) || !graphEdgeVisible(edge)) continue;
      drawFocusContext(canvas, edgeOwners(edge), interactive, () => drawOwnershipDot(canvas, dot, edge), true);
    }
    for (const [index, placed] of layout.edges.entries()) {
      if (edgeHidden(placed.edge)) continue;
      for (const label of placed.labels) {
        const key = placed.edge.id ?? String(index);
        drawFocusContext(canvas, edgeOwners(placed.edge), interactive, () => canvas.link(placed.edge.link, () => {
          if (label.position === 'center' && label.inlineNode) canvas.group(`data-edge-label-node="true" data-label-edge="${escapeXml(key)}"`,
            () => drawRelationshipName(canvas, placed, label, key, pageBackground));
          else if (label.position === 'center') drawRelationshipName(canvas, placed, label, key, pageBackground);
          else canvas.group(`data-edge-label="${label.position}" data-label-edge="${escapeXml(key)}"`,
            () => drawRelationshipRows(canvas, label));
        }, label), true);
      }
    }
  });
}

function drawInteractionReference(canvas: DrawingSurface, { node, x, y, width, height, header }: PlacedNode): void {
  // UML 2.5.1 §§17.7.4 and 17.10.1.1 use the ref tab for an
  // InteractionUse. The control-flow endpoints attach to the outer frame.
  canvas.group(`data-node="${escapeXml(node.id)}" data-kind="interaction"`, () => {
    canvas.rectangle(x, y, width, height, node.id);
    canvas.line([{ x, y: y + 26 }, { x: x + 42, y: y + 26 }, { x: x + 54, y: y + 14 }, { x: x + 54, y }], `${node.id}:ref`);
    canvas.text('ref', x + 10, y + 3, 14, 'left');
    for (const [index, line] of header.entries()) {
      canvas.text(line.text, x + width / 2, y + 32 + index * LINE_HEIGHT);
    }
  }, node.link, { x, y, width, height });
}

function drawClassifierNode(canvas: DrawingSurface, node: PlacedNode, colors?: FrameSwatch): void {
  const visibility = node.node.visibility ? ` data-visibility="${node.node.visibility}"` : '';
  canvas.group(`data-node="${escapeXml(node.node.id)}" data-kind="${node.node.kind}"${visibility}`, () => {
    const shadow = classifierBoxShadow(node);
    if (shadow) canvas.symbolShadow(shadow);
    // UML 2.5.1 §§14.2.4.4 and 14.2.4.5 use rounded State outlines.
    const database = node.node.kind === 'database';
    const fill = node.node.headerFillStyle;
    const box = node.node.style;
    const samePaint = fill?.fill === undefined && JSON.stringify(fill?.background) === JSON.stringify(box?.background) &&
      (fill?.roughness === undefined || fill.roughness === box?.roughness);
    const separate = fill && !samePaint && fill.fill !== 'none' && (fill.background !== undefined || fill.fill !== undefined);
    const headerBackground = separate ? fill.background ?? node.node.style?.background ?? colors?.[1] : node.node.style?.background;
    if (node.node.kind === 'state') {
      const style = node.node.style;
      const paint = style && (style.background !== undefined || style.color !== undefined || style.strokeGradient !== undefined ||
        style.line !== undefined || style.fill !== undefined || style.width !== undefined || style.dash !== undefined || style.roughness !== undefined)
        ? style : undefined;
      canvas.roundedRectangle(node.x, node.y, node.width, node.height, 14, node.node.id, paint, true);
    } else if (database) {
      const style = node.node.style;
      drawDatabase(canvas, node, style && { background: style.background, fill: style.fill });
    }
    else {
      const body = classifierBody(node);
      const paint = node.node.style;
      const corners = node.cornerInset ? boxCorners(body, paint) : undefined;
      // SVG 2 §§13.4–13.5 separate the node's background from the
      // outline and the dividers drawn at the measured table positions.
      // https://www.w3.org/TR/SVG2/painting.html
      const boxPaint = colors || paint?.background !== undefined || paint?.fill !== undefined || paint?.color !== undefined || paint?.roughness !== undefined
        ? paint ?? {} : undefined;
      if (separate) {
        // UML 2.5.1 §9.2.4.1 supplies the first compartment's limits.
        // Paint its interior through the same clipped box as the body,
        // then draw the existing outline once. The measured divider,
        // template signature and attachment geometry stay shared.
        // https://www.omg.org/spec/UML/2.5.1/PDF
        const bounds = { x: node.x, ...body };
        const height = Math.min(body.height, node.y + node.headerHeight - body.y);
        const paintFills = () => {
          canvas.frameFill(node.x, body.y, body.width, body.height, node.node.id + ':body-fill',
            boxPaint ?? { background: defaultNodeBackground, fill: 'solid' }, colors);
          canvas.group(`data-header-fill="${escapeXml(node.node.id)}"`, () =>
            canvas.frameFill(node.x, body.y, body.width, height, node.node.id + ':header-fill',
              { ...paint, ...fill, fill: fill.fill ?? 'solid' }, colors));
        };
        if (corners) canvas.clipBox(bounds, corners, paintFills);
        else paintFills();
        canvas.rectangle(node.x, body.y, body.width, body.height, node.node.id, false, { ...paint, fill: 'none' }, colors, corners);
      } else canvas.rectangle(node.x, body.y, body.width, body.height, node.node.id, false, boxPaint, colors, corners);
    }
    const bodyWidth = classifierBody(node).width;
    const inset = node.cornerInset ?? 0;
    const { headerSpacing } = node;
    const headerBase = node.y + (node.template?.height ?? 0) + inset;
    let headerTop = headerBase + (database ? 32 : headerSpacing && !headerSpacing.stereotypeRows ? 0 : 11);
    const { spot, spotMetrics: metrics } = node;
    const headingLeft = node.x + (metrics?.reserve ?? 0);
    if (spot && metrics) {
      const captionHeight = node.header.reduce((sum, row) => sum + (row.height ?? LINE_HEIGHT), 0);
      const x = node.x + 15 + metrics.width / 2 + inset;
      const y = headerSpacing
        ? node.y + node.headerHeight / 2
        : headerTop + Math.max(captionHeight, metrics.height) / 2;
      canvas.group(`data-classifier-spot="${escapeXml(node.node.id)}" data-spot-label="${escapeXml(spot.label)}"`, () =>
        drawSpot(canvas, spot, node.node.spotStyle, metrics, x, y, node.node.id + ':spot'));
    }
    const drawHeader = () => {
      for (const [index, row] of node.header.entries()) {
        // Keep any stereotype rows at their measured position when the
        // author pads only the name. Apply the name insets to the draw
        // bounds and the header divider used by the member compartments.
        const namePadding = headerSpacing && index >= headerSpacing.stereotypeRows ? headerSpacing.padding : undefined;
        if (namePadding && index === headerSpacing?.stereotypeRows) headerTop += namePadding.top;
        const { text, underline, italic, structured } = row;
        if (row.appearance || namePadding) drawStyledCaption(canvas, row,
          headingLeft + (namePadding?.left ?? 20) + inset, node.x + bodyWidth - (namePadding?.right ?? 20) - inset,
          headerTop, 'center', headerBackground);
        else canvas.text(text, (headingLeft + node.x + bodyWidth) / 2, headerTop, undefined, 'center', { italic, underline, structured });
        headerTop += row.height ?? LINE_HEIGHT;
      }
    };
    if (separate) canvas.withLinkSurface(headerBackground, drawHeader);
    else drawHeader();
    if (node.jsonTable) drawJsonData(canvas, node, node.jsonTable);
    if (node.mapTable) drawMapTable(canvas, node, node.mapTable);
    // UML 2.5.1 §9.2.4.1. Keep the horizontal dividers and the painted
    // rows inside the same measured compartments used for routing.
    let y = node.y + node.headerHeight;
    const state = node.node.kind === 'state';
    const stateScope = state && (node.hasChildren || node.node.container);
    // The same explicit pen controls the outline and the thinner
    // compartment dividers. Theme mapping keeps their ink consistent.
    const { color, roughness } = node.node.style ?? {};
    const divider = color === undefined && roughness === undefined ? undefined : {
      ...(color !== undefined && { color: colors?.[0] ?? color }), ...(roughness !== undefined && { roughness }),
    };
    if (node.compartmentViews?.length)
      canvas.line([{ x: node.x, y }, { x: node.x + bodyWidth, y }], node.node.id + ':header', false, divider);
    node.compartments.forEach((rows, index) => {
      const view = node.compartmentViews?.[index];
      if (!view && (index === 0 || rows.length || node.compartments[index - 1]?.length)) {
        const key = index === 0 ? `${node.node.id}:header` : `${node.node.id}:compartment-${index}`;
        if (state) drawStateDescriptionDivider(canvas, node, y, 'header');
        else canvas.line([{ x: node.x, y }, { x: node.x + bodyWidth, y }], key, false, divider);
      }
      const title = view ? rows.slice(0, view.titleLines) : [];
      const titleHeight = title.reduce((sum, row) => sum + (row.height ?? LINE_HEIGHT), 0);
      const drawRows = () => {
        let top = y + (title.length ? titleHeight + 12 : 7);
        for (const row of rows.slice(title.length)) {
          canvas.group(`data-member-key="${row.key}"`, () => {
            drawMemberVisibility(canvas, row, node.x + 20 + inset, top, node.node.id);
            // PlantUML "Using Hyperlinks", "Links in class diagram" gives
            // fields and methods their own destination. Link each measured
            // caption line so visibility glyphs retain the classifier's
            // scope and inline spans keep their independent anchors.
            // https://plantuml.com/link
            canvas.link(row.link, () => drawStyledCaption(canvas, row,
              node.x + 20 + row.leadingWidth + inset, node.x + bodyWidth - 20 - inset, top + (row.captionOffset ?? 0), 'left', node.node.style?.background));
          });
          top += row.height ?? LINE_HEIGHT;
        }
      };
      if (view) {
        // Leave the line physically open around the title. The box fill
        // and its pattern can show through the missing stroke.
        const center = node.x + bodyWidth / 2, half = Math.max(0, ...title.map(row => row.width ?? 0)) / 2 + 8;
        const spans = title.length ? [[node.x, center - half], [center + half, node.x + bodyWidth]]
          : [[node.x, node.x + bodyWidth]];
        const separator = view.separator;
        const key = node.node.id + ':member-group:' + index;
        canvas.group(`data-member-owner="${escapeXml(node.node.id)}" data-member-compartment="${view.sourceIndex ?? 'header'}" data-member-separator="${separator}"`, () => {
          if (separator !== 'none') for (const [span, [left, right]] of spans.entries()) {
            for (const offset of separator === 'double' ? [-1.5, 1.5] : [0]) {
              const at = y + titleHeight / 2 + offset;
              canvas.line([{ x: left!, y: at }, { x: right!, y: at }], key + ':' + span + ':' + offset,
                false, { ...divider, ...(separator === 'dotted' && { dash: [2, 6] }), ...(separator === 'thin' && { width: 1 }) });
            }
          }
          let top = y + 6;
          for (const row of title) {
            drawStyledCaption(canvas, row, node.x + 20 + inset, node.x + bodyWidth - 20 - inset,
              top, 'center', node.node.style?.background);
            top += row.height ?? LINE_HEIGHT;
          }
          drawRows();
        });
      } else drawRows();
      y += view?.height ?? memberCompartmentHeight(rows);
    });
    if (node.node.regionLayout) {
      // UML 2.5.1 §14.2.4.3 separates the State text and Region areas
      // with a solid divider. Region boundaries themselves are dashed.
      canvas.group(`data-state-region-header="${escapeXml(node.node.id)}"`, () =>
        state ? drawStateDescriptionDivider(canvas, node, y, node.compartments.length ? 'children' : 'header')
          : canvas.line([{ x: node.x, y }, { x: node.x + bodyWidth, y }], node.node.id + ':region-header'));
    } else if (stateScope) {
      drawStateDescriptionDivider(canvas, node, y, node.compartments.length ? 'children' : 'header');
    }
    drawTemplate(canvas, node);
  }, node.node.link, node);
}

function drawStateDescriptionDivider(canvas: DrawingSurface, node: PlacedNode, y: number, kind: 'header' | 'children'): void {
  const id = escapeXml(node.node.id);
  canvas.group(`data-state-description="${id}" data-state-description-divider="${kind}"`, () =>
    canvas.line([{ x: node.x, y }, { x: node.x + node.width, y }], `${node.node.id}:${kind}:${y}`));
}

function drawDescriptionNode(canvas: DrawingSurface, node: PlacedNode): void {
  canvas.group(`data-node="${escapeXml(node.node.id)}" data-kind="${node.node.kind}"`, () => {
    const shape = node.node.descriptionShape;
    if (shape) return drawDescriptionStencil(canvas, node, shape);
    const style = componentView(node.node);
    if (style) drawComponent(canvas, node, style);
    else if (node.node.kind === 'artifact') drawArtifact(canvas, node);
    else drawDeploymentNode(canvas, node);
    const deployment = isDeploymentNode(node.node);
    const shift = style === 'uml1' ? componentGutter / 2 : style === 'uml2' || node.node.kind === 'artifact' ? -12 : deployment ? -deploymentBevel / 2 : 0;
    const left = node.x + shift;
    let captionTop = node.y + 11 + (deployment ? deploymentBevel : 0);
    // UML 2.5.1 §§11.6.4, 19.3.4 and 19.4.4 describe these symbols.
    // Keep the component gutter or deployment bevel while drawing
    // the measured caption rows.
    // https://www.omg.org/spec/UML/2.5.1/PDF
    for (const row of node.header) {
      if (row.appearance) drawStyledCaption(canvas, row, left, left + node.width, captionTop, 'center', node.node.style?.background);
      else canvas.text(row.text, left + node.width / 2, captionTop);
      captionTop += row.appearance ? row.height ?? LINE_HEIGHT : LINE_HEIGHT;
    }
  }, node.node.link, node);
}

function isDescriptionNode(node: DiagramNode): boolean {
  return node.descriptionShape !== undefined || node.kind === 'component' || node.kind === 'artifact' || isDeploymentNode(node);
}
