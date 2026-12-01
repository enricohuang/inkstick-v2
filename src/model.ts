import { actionTypes, activityShapes } from './activity-shapes.js';
import { graphLayoutEngines } from './layout-engines.js';
import { z } from 'zod';
import { maxStyleRules } from './style-limits.js';
import { classifierNotations } from './classifier-notations.js';
import { classifierSymbols, nodeNotations } from './classifier-symbols.js';
import { stateNotations } from './state-symbols.js';
import { descriptionShapes } from './description-shapes.js';
export type { DescriptionShape } from './description-shapes.js';
import { HyperlinkSchema, supportedHyperlinkTarget } from './hyperlinks.js';
export { HyperlinkSchema, type Hyperlink } from './hyperlinks.js';
import { namedColorNames } from './colors.js';
import { FontAliasesSchema, FontNameSchema, FontsSchema } from './fonts.js';
import { JsonDataSchema } from './json-data.js';
import { TextWidthsSchema } from './text-widths.js';
import { SpritesSchema } from './sprites.js';
import { ImagesSchema } from './images.js';
import type { Subdiagram, SubdiagramInput, Subdiagrams, SubdiagramsInput } from './subdiagrams.js';
export type { Subdiagram, SubdiagramInput, Subdiagrams, SubdiagramsInput } from './subdiagrams.js';
import { defaultUmlVersion, supportedUmlVersions } from './uml.js';
import { graphTypes, diagramTypes } from './diagram-families.js';
export { graphTypes, diagramTypes } from './diagram-families.js';
export { TextWidthsSchema, type TextWidths } from './text-widths.js';

export const diagramThemeNames = ['paper', 'pastel', 'blueprint', 'chalk', 'clean'] as const;
export const DiagramThemeSchema = z.enum(diagramThemeNames);
export type DiagramTheme = z.infer<typeof DiagramThemeSchema>;
export const ColorSchemeSchema = z.enum(['light', 'dark']);
export type ColorScheme = z.infer<typeof ColorSchemeSchema>;
export const colorModes = ['color', 'monochrome', 'reverse'] as const;
export const ColorModeSchema = z.enum(colorModes);
export type ColorMode = z.infer<typeof ColorModeSchema>;

export const nodeKinds = [
  'class', 'object', 'package', 'interface', 'enumeration', 'datatype', 'association', 'association-class', 'component', 'artifact',
  'provided-interface', 'required-interface', 'part', 'device', 'execution-environment', 'actor', 'usecase', 'system',
  'process', 'terminator', 'decision', 'input-output', 'database', 'document',
  'action', 'object-node', 'initial', 'final', 'flow-final', 'fork', 'join', 'synchronization', 'split', 'split-merge', 'flow-connector', 'merge', 'swimlane', 'state',
  'choice', 'junction', 'history', 'deep-history', 'entry-point', 'exit-point', 'terminate', 'group', 'region', 'interaction', 'stereotype', 'metaclass', 'note',
] as const;
export const relationKinds = [
  'association', 'directed-association', 'aggregation', 'composition', 'generalization', 'realization', 'dependency', 'link', 'import', 'merge', 'connector', 'assembly', 'delegation', 'include', 'extend',
  'control-flow', 'object-flow', 'transition', 'message', 'extension', 'association-class-binding', 'view-connection', 'annotation',
] as const;
export type GraphType = typeof graphTypes[number];
export type DiagramType = typeof diagramTypes[number];
export type NodeKind = typeof nodeKinds[number];
export type RelationKind = typeof relationKinds[number];

const id = z.string().regex(
  /^[A-Za-z_][A-Za-z0-9_-]*$/,
  'Use a letter/underscore followed by letters, digits, underscores or hyphens.',
);
const endpoint = z.string().regex(/^[A-Za-z_][A-Za-z0-9_-]*(\.[A-Za-z_][A-Za-z0-9_-]*)?$/, 'Use nodeId or nodeId.portId.');
const text = z.string().max(8000);
const styleClasses = z.array(text).min(1).max(64);
const tagName = z.string().min(1).max(128).regex(/^[\p{L}\p{N}_][\p{L}\p{N}_.:-]*$/u,
  'Use a tag name without the source $ prefix.');

export const DirectionSchema = z.enum(['right', 'down', 'left', 'up']);
export type Direction = z.infer<typeof DirectionSchema>;

export const VisibilitySchema = z.enum(['public', 'private', 'protected', 'package']);
export type Visibility = z.infer<typeof VisibilitySchema>;
const visibilityIconPaint = z.lazy(() => FrameStyleSchema).optional();

export const MemberPresentationSchema = z.strictObject({
  /** Information Engineering marker printed beside a member row. */
  mandatory: z.boolean().optional(),
  mandatoryIconStyle: visibilityIconPaint,
  display: text.optional(),
  literalPrefix: z.boolean().optional(),
  displayKind: z.enum(['field', 'method']).optional(),
  /** Field visibility membership is independent of the displayed glyph. */
  filterAsField: z.boolean().optional(),
  visibility: VisibilitySchema.optional(),
  visibilityIconStyle: visibilityIconPaint,
  static: z.boolean().optional(),
  abstract: z.boolean().optional(),
  textStyle: z.lazy(() => TextStyleSchema).optional(),
});
export type MemberPresentation = z.infer<typeof MemberPresentationSchema>;
export const MemberSchema = z.union([text, z.strictObject({
  ...MemberPresentationSchema.shape,
  name: text.min(1),
  type: text.optional(),
  value: text.optional(),
  parameters: z.array(text).optional(),
  multiplicity: text.optional(),
  link: HyperlinkSchema.optional(),
})]);
export type Member = z.infer<typeof MemberSchema>;

/** Ordered drawing compartments use the authored row sequence.
 * UML 2.5.1 §9.2.4.1 defines classifier compartments. PlantUML Class,
 * “Advanced class body”, supplies the available separator presentation.
 * https://www.omg.org/spec/UML/2.5.1/PDF
 * https://plantuml.com/class-diagram */
export const MemberCompartmentSchema = z.strictObject({
  title: text.optional(),
  separator: z.enum(['none', 'solid', 'dotted', 'double', 'thin']).default('solid'),
  rows: z.array(z.discriminatedUnion('kind', [
    z.strictObject({ kind: z.literal('attribute'), member: MemberSchema }),
    z.strictObject({ kind: z.literal('operation'), member: MemberSchema }),
    z.strictObject({ kind: z.literal('literal'), member: text,
      textStyle: z.lazy(() => TextStyleSchema).optional(), presentation: MemberPresentationSchema.optional() }),
  ])).default([]),
}).meta({ id: 'MemberCompartment' });
export type MemberCompartment = z.infer<typeof MemberCompartmentSchema>;
export const VisibilityIconsSchema = z.strictObject({
  size: z.number().nonnegative().max(2147483647).optional(),
  styles: z.strictObject({ public: visibilityIconPaint, private: visibilityIconPaint,
    protected: visibilityIconPaint, package: visibilityIconPaint, mandatory: visibilityIconPaint }).optional(),
}).meta({ id: 'VisibilityIcons' });
export type VisibilityIcons = z.infer<typeof VisibilityIconsSchema>;

/** UML 2.5.1 §7.8.24 names the visibility literals. Applying a glyph
 * to a relationship caption carries presentation data on that label. */
export const RelationshipLabelPresentationSchema = z.strictObject({
  visibility: VisibilitySchema,
  visibilityIcons: VisibilityIconsSchema.optional(),
  visibilityIconStyle: visibilityIconPaint,
}).meta({ id: 'RelationshipLabelPresentation' });
export type RelationshipLabelPresentation = z.infer<typeof RelationshipLabelPresentationSchema>;

/** Actor silhouettes are presentation choices for the same UML role. */
export const actorStyles = ['stickman', 'awesome', 'hollow'] as const;
export type ActorStyle = typeof actorStyles[number];
const actorStyle = z.enum(actorStyles).optional();

/** The selected Package stencil keeps the same namespace and members. */
export const packageStyles = ['package', 'node', 'rectangle', 'folder', 'frame', 'cloud', 'database', 'card'] as const;
export type PackageStyle = typeof packageStyles[number];
const packageStyle = z.enum(packageStyles).optional();
const packageFrame = z.boolean().optional();

export const componentStyles = ['uml1', 'uml2', 'rectangle'] as const;
export type ComponentStyle = typeof componentStyles[number];
const componentStyle = z.enum(componentStyles).optional();
const conditionStyle = z.enum(['inside', 'diamond', 'inside-diamond']);
const mergeStyle = z.enum(['diamond', 'hline', 'wire']);
const boxCornerFields = {
  cornerRadius: z.number().nonnegative().optional(), cornerCut: z.number().nonnegative().optional(),
};
const nodeStyle = z.strictObject({
  minimumWidth: z.number().nonnegative().optional(),
  actorStyle, packageStyle, packageFrame, componentStyle, conditionStyle: conditionStyle.optional(), mergeStyle: mergeStyle.optional(),
  shadow: z.number().nonnegative().optional(),
  ...boxCornerFields,
  color: z.lazy(() => ColorSchema).optional(),
  strokeGradient: z.lazy(() => PageBorderSchema.shape.strokeGradient.unwrap()).optional(),
  width: z.lazy(() => PageBorderSchema.shape.width.unwrap()).optional(),
  line: z.lazy(() => PageBorderSchema.shape.line.unwrap()).optional(),
  dash: z.lazy(() => PageBorderSchema.shape.dash.unwrap()).optional(),
  roughness: z.lazy(() => PageBorderSchema.shape.roughness.unwrap()).optional(),
  background: z.lazy(() => BackgroundPaintSchema).optional(),
  fill: z.lazy(() => FrameStyleSchema.shape.fill.unwrap()).optional(),
  text: z.lazy(() => TextStyleSchema).optional(),
  padding: z.lazy(() => BoxSpacingSchema).optional(),
});

export const PortSchema = z.strictObject({
  id, label: text.optional(), side: z.enum(['north', 'east', 'south', 'west']).default('east'),
  /** The boundary spelling carries presentation identity and routing. */
  notation: z.literal('boundary').optional(),
  tags: z.array(tagName).min(1).optional(),
  stereotype: text.optional(),
  stereotypes: z.lazy(() => z.array(StereotypeSchema).min(1).max(64)).optional(),
  /** Presentation class selectors use the authored strings as exact matches. */
  styleClasses: z.array(text).min(1).optional(),
  link: HyperlinkSchema.optional(),
  style: z.lazy(() => StyleSchema).optional(),
});
export type Port = z.infer<typeof PortSchema>;

/** Ordered display labels carry selector names independently of their printed text. */
export const StereotypeSchema = z.union([
  text.min(1),
  z.strictObject({
    name: text,
    label: text.optional(),
    delimiters: z.enum(['guillemet', 'angle', 'none']).optional(),
  }),
]);
export type Stereotype = z.infer<typeof StereotypeSchema>;
export const NodeStereotypeSchema = StereotypeSchema;
export type NodeStereotype = Stereotype;

/** Ordered display prose. A section carries its own separator and caption. */
export const DescriptionSectionSchema = z.strictObject({
  separator: z.enum(['none', 'solid', 'dotted', 'double', 'thin']).default('solid'),
  title: text.optional(),
  rows: z.array(text).default([]),
});
export type DescriptionSection = z.infer<typeof DescriptionSectionSchema>;

export const MapEntrySchema = z.strictObject({ key: text, value: text.optional() });
export type MapEntry = z.infer<typeof MapEntrySchema>;

export const QualifiedNameSchema = z.array(text.regex(/\S/, 'A name segment cannot be blank.')).min(1).max(20);
export type QualifiedName = z.infer<typeof QualifiedNameSchema>;

export const GraphNoteShapeSchema = z.enum(['folded', 'rectangle', 'hexagon', 'callout']);
export type GraphNoteShape = z.infer<typeof GraphNoteShapeSchema>;

/** UML 2.5.1 §§7.2.4 and 7.8.2.5. A Comment can reference an existing
 * Element independently of drawing-side and leader visibility choices.
 * https://www.omg.org/spec/UML/2.5.1/PDF */
const notePlacement = {
  position: z.enum(['left', 'right', 'top', 'bottom']).default('right'),
  floating: z.boolean().default(false),
};
export const NoteAttachmentSchema = z.union([
  z.strictObject({ of: endpoint, member: text.regex(/\S/, 'A member selector cannot be blank.').optional(), ...notePlacement }),
  z.strictObject({ edge: id, ...notePlacement }),
]).meta({ id: 'NoteAttachment' });
export type NoteAttachment = z.infer<typeof NoteAttachmentSchema>;

export const NodeSchema = z.strictObject({
  id,
  kind: z.enum(nodeKinds),
  parent: id.optional(),
  style: nodeStyle.optional(),
  styleClasses: styleClasses.optional(),
  headerTextStyle: z.lazy(() => TextStyleSchema).optional(),
  headerPadding: z.lazy(() => BoxSpacingSchema).optional(),
  headerFillStyle: z.lazy(() => FillStyleSchema).optional(),
  memberTextStyle: z.lazy(() => TextStyleSchema).optional(),
  stereotypeTextStyle: z.lazy(() => TextStyleSchema).optional(),
  qualifiedName: QualifiedNameSchema.optional(),
  container: z.literal(true).optional(),
  partitionGroup: id.optional(),
  containerShape: z.enum(['group', 'partition', 'package', 'rectangle', 'card']).optional(),
  label: text.optional(),
  outgoingLabel: text.regex(/\S/, 'An outgoing label cannot be blank.').optional(),
  outgoingLabelStyle: z.lazy(() => TextStyleSchema).optional(),
  activityShape: z.enum(activityShapes).optional(),
  actionType: z.enum(actionTypes).optional(),
  objectNodeNotation: z.literal('signal').optional(),
  noteShape: GraphNoteShapeSchema.optional(),
  attachment: NoteAttachmentSchema.optional(),
  tags: z.array(tagName).min(1).optional(),
  link: HyperlinkSchema.optional(),
  abstract: z.boolean().optional(),
  interfaceNotation: z.literal('circle').optional(),
  classifierSymbol: z.enum(classifierSymbols).optional(),
  classifierNotation: z.enum(classifierNotations).optional(),
  spot: z.lazy(() => SpotSchema).optional(),
  spotStyle: z.lazy(() => SpotStyleSchema).optional(),
  compactLabel: z.boolean().optional(),
  regionLayout: z.enum(['stacked', 'side-by-side']).optional(),
  stateNotation: z.enum(stateNotations).optional(),
  descriptionShape: z.enum(descriptionShapes).optional(),
  descriptionSections: z.array(DescriptionSectionSchema).min(1).optional(),
  objectNotation: z.enum(['map', 'json']).optional(),
  mapEntries: z.array(MapEntrySchema).optional(),
  jsonData: JsonDataSchema.optional(),
  templateParameters: z.array(text.regex(/\S/, 'A template parameter label cannot be blank.')).min(1).optional(),
  templateCaption: text.regex(/\S/, 'A template caption cannot be blank.').optional(),
  templateDisplay: z.enum(['box', 'inline']).optional(),
  stereotype: text.optional(),
  stereotypes: z.array(NodeStereotypeSchema).min(1).max(64).optional(),
  visibility: VisibilitySchema.optional(),
  visibilityIcons: VisibilityIconsSchema.optional(),
  attributes: z.array(MemberSchema).default([]),
  operations: z.array(MemberSchema).default([]),
  body: z.array(text).default([]),
  memberCompartments: z.array(MemberCompartmentSchema).min(1).optional(),
  bodyPresentations: z.record(z.string().regex(/^(0|[1-9]\d*)$/), MemberPresentationSchema).optional(),
  bodyTextStyles: z.record(z.string().regex(/^(0|[1-9]\d*)$/), z.lazy(() => TextStyleSchema)).optional(),
  constraints: z.array(text).default([]),
  ports: z.array(PortSchema).default([]),
});
export type DiagramNode = z.infer<typeof NodeSchema>;
export type NodeOptions = Omit<z.input<typeof NodeSchema>, 'id' | 'kind' | 'label'>;

// Placement is relative to stable model endpoints. In UML 2.5.1 §9.2.3.2
// a Generalization relates the specific classifier (from) to the general one (to).
export const EdgeLayoutSchema = z.strictObject({
  direction: DirectionSchema,
  length: z.number().int().positive().max(8000).optional(),
  priority: z.enum(['normal', 'strong']).optional(),
});

export const linkNotations = [
  'association', 'directed-association', 'aggregation', 'composition', 'generalization', 'realization', 'dependency',
] as const;
export type LinkNotation = typeof linkNotations[number];
export const navigationDirections = ['none', 'source', 'target', 'both'] as const;
export type Navigation = typeof navigationDirections[number];

/** A pair of displayed captions belongs to a stable relationship terminal. */
export const RelationshipEndLabelsSchema = z.strictObject({ primary: text.min(1), secondary: text });
export type RelationshipEndLabels = z.infer<typeof RelationshipEndLabelsSchema>;

const EndAdornmentSchema = z.strictObject({
  navigation: z.enum(['navigable', 'non-navigable']),
  wholePart: z.enum(['aggregation', 'composition']).optional(),
  ownershipDot: z.literal(true).optional(),
});
export const associationEndNotations = [
  'aggregation', 'composition', 'generalization', 'non-navigable', 'square', 'encircled-plus', 'crow-foot',
  'filled-arrow', 'notched-arrow', 'filled-circle', 'barred-triangle', 'dotted-triangle',
  'half-arrow-clockwise', 'half-arrow-counterclockwise',
] as const;
const endView = z.enum(associationEndNotations);
export const AssociationEndNotationSchema = z.strictObject({
  source: endView.optional(),
  target: endView.optional(),
}).refine(value => value.source !== undefined || value.target !== undefined, 'Declare at least one end to display.')
  .meta({ minProperties: 1 });
export type AssociationEndNotation = z.infer<typeof AssociationEndNotationSchema>;

const interfaceEnd = z.enum(['provided', 'required', 'assembly']);
export const InterfaceSymbolsSchema = z.strictObject({
  source: interfaceEnd.optional(),
  middle: z.enum(['provided', 'assembly-left', 'assembly-right', 'assembly-both']).optional(),
  target: interfaceEnd.optional(),
  fills: z.strictObject({
    source: z.lazy(() => InterfaceFillSchema).optional(),
    middle: z.lazy(() => InterfaceFillSchema).optional(),
    target: z.lazy(() => InterfaceFillSchema).optional(),
  }).optional(),
}).refine(value => value.source !== undefined || value.middle !== undefined || value.target !== undefined,
  'Declare at least one interface symbol.')
  .meta({ minProperties: 1, anyOf: [{ required: ['source'] }, { required: ['middle'] }, { required: ['target'] }] });
export type InterfaceSymbols = z.infer<typeof InterfaceSymbolsSchema>;

export const QualifierSchema = z.strictObject({
  name: text.min(1), type: text.min(1).optional(), multiplicity: text.optional(),
});
export type Qualifier = z.infer<typeof QualifierSchema>;

/** PlantUML State, “Specific SkinParameter”, Edge Label Style. An
 * inline caption is a drawing placement and keeps the relationship ends.
 * https://plantuml.com/state-diagram */
const edgeLabelPlacement = z.enum(['adjacent', 'node']).optional();

export const EdgeSchema = z.strictObject({
  id: id.optional(),
  /** Presentation classes for the relationship's paint and caption. */
  styleClasses: styleClasses.optional(),
  from: endpoint,
  to: endpoint,
  /** Display row selectors preserve the semantic owner at each end. */
  fromEntry: text.optional(),
  toEntry: text.optional(),
  fromMember: text.min(1).optional(),
  toMember: text.min(1).optional(),
  kind: z.enum(relationKinds),
  label: text.optional(),
  labelPlacement: edgeLabelPlacement,
  labelPresentation: RelationshipLabelPresentationSchema.optional(),
  labelFrameStyle: z.lazy(() => FrameStyleSchema).optional(),
  link: HyperlinkSchema.optional(),
  /** Name-reading symbol relative to the canonical relationship ends. */
  labelDirection: z.enum(['source', 'target']).optional(),
  showKindLabel: z.boolean().optional(),
  guard: text.optional(),
  guardDisplay: z.enum(['brackets', 'plain', 'hidden']).optional(),
  sequence: text.optional(),
  trigger: text.optional(),
  effect: text.optional(),
  /** Transition adornments preserve both logical State endpoints. */
  sourceDecoration: z.enum(['circle', 'circled-cross']).optional(),
  targetDecoration: z.enum(['circle', 'circled-cross']).optional(),
  /** Orthogonal History selection keeps the canonical State endpoint. */
  sourceHistory: z.enum(['shallow', 'deep']).optional(),
  targetHistory: z.enum(['shallow', 'deep']).optional(),
  implementationBinding: z.strictObject({
    kind: z.enum(['deployment', 'implementation', 'residence']),
    visibility: VisibilitySchema.optional(),
  }).optional(),
  style: z.lazy(() => GraphEdgeStyleSchema).optional(),
  linkNotation: z.enum(linkNotations).optional(),
  realizationType: z.enum(['generic', 'interface']).optional(),
  inheritanceGrouping: z.literal('separate').optional(),
  endNotation: AssociationEndNotationSchema.optional(),
  navigation: z.enum(navigationDirections).optional(),
  endAdornments: z.strictObject({ source: EndAdornmentSchema, target: EndAdornmentSchema }).optional(),
  associationClass: id.optional(),
  associationAttachment: z.strictObject({ node: id, label: text.optional(), style: z.lazy(() => EdgeStyleSchema).optional(),
    endNotation: AssociationEndNotationSchema.optional(), navigation: z.enum(navigationDirections).optional(),
    interfaces: InterfaceSymbolsSchema.optional(),
    rankConstraint: z.literal(false).optional(),
    layout: EdgeLayoutSchema.optional(),
  }).optional()
    .describe('A presentation box attached to the path of a structural relationship.'),
  sourceQualifiers: z.array(QualifierSchema).min(1).optional(),
  targetQualifiers: z.array(QualifierSchema).min(1).optional(),
  sourceQualifierLabel: text.min(1).optional(),
  targetQualifierLabel: text.min(1).optional(),
  sourceQualifierTextStyle: z.lazy(() => TextStyleSchema).optional(),
  targetQualifierTextStyle: z.lazy(() => TextStyleSchema).optional(),
  sourceRole: text.optional(),
  targetRole: text.optional(),
  sourceMultiplicity: text.optional(),
  targetMultiplicity: text.optional(),
  sourceEndLabels: RelationshipEndLabelsSchema.optional(),
  targetEndLabels: RelationshipEndLabelsSchema.optional(),
  interfaces: InterfaceSymbolsSchema.optional(),
  /** Both logical ends survive when the edge does not rank its vertices. */
  rankConstraint: z.boolean().optional(),
  layout: EdgeLayoutSchema.optional(),
});
export type DiagramEdge = z.infer<typeof EdgeSchema>;

/** UML 2.5.1 §11.8.1.1 describes Links as Association instances.
 * Select the drawing role while retaining the modeled instance ends.
 * https://www.omg.org/spec/UML/2.5.1/PDF */
export function relationshipViewKind(edge: Pick<DiagramEdge, 'kind' | 'linkNotation'>): DiagramEdge['kind'] {
  return edge.kind === 'link' ? edge.linkNotation ?? 'association' : edge.kind;
}
export type EdgeOptions = Omit<z.input<typeof EdgeSchema>, 'from' | 'to' | 'kind'>;
export type ViewConnectionOptions = Pick<EdgeOptions,
  'id' | 'label' | 'labelDirection' | 'labelPlacement' | 'labelFrameStyle' | 'labelPresentation' | 'fromMember' | 'toMember' | 'fromEntry' | 'toEntry' |
  'endNotation' | 'navigation' | 'sourceRole' | 'targetRole' |
  'sourceEndLabels' | 'targetEndLabels' | 'sourceQualifierLabel' | 'targetQualifierLabel' |
  'sourceQualifierTextStyle' | 'targetQualifierTextStyle' | 'inheritanceGrouping' | 'interfaces' | 'layout' | 'style' | 'link'>;

/** Physical export intent is shared across diagram families. */
export const ExportFitSchema = z.strictObject({
  width: z.number().positive().optional(),
  height: z.number().positive().optional(),
  maxFactor: z.number().positive().optional(),
}).refine(value => value.width !== undefined || value.height !== undefined, 'Supply a fit width, height, or both.')
  .meta({ id: 'ExportFit', anyOf: [{ required: ['width'] }, { required: ['height'] }] });
export const ExportScaleSchema = z.union([z.number().positive(), ExportFitSchema]);
export type ExportScale = z.infer<typeof ExportScaleSchema>;
export const ColorSchema = z.union([
  z.enum(namedColorNames),
  z.string().regex(/^#(?:[0-9a-fA-F]|[0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/,
    'Use a lowercase CSS color name or #RGB, #RRGGBB, #RRGGBBAA, or a one-digit gray shorthand.'),
]);
export const ArrowHeadColorSchema = z.union([ColorSchema, z.literal('none')]);
export type ArrowHeadColor = z.infer<typeof ArrowHeadColorSchema>;
export const LinearGradientSchema = z.strictObject({
  kind: z.literal('linear-gradient'),
  from: ColorSchema,
  to: ColorSchema,
  direction: z.enum(['horizontal', 'vertical', 'diagonal-down', 'diagonal-up']),
}).meta({ id: 'LinearGradient' });
export type LinearGradient = z.infer<typeof LinearGradientSchema>;
export const BackgroundPaintSchema = z.union([ColorSchema, LinearGradientSchema]).meta({ id: 'BackgroundPaint' });
export type BackgroundPaint = z.infer<typeof BackgroundPaintSchema>;
// A number uses the same logical distance on all sides. Objects
// describe each side explicitly so source shorthands have one model.
const boxDistance = z.number().nonnegative().max(2147483647);
export const InsetsSchema = z.strictObject({
  top: boxDistance, right: boxDistance, bottom: boxDistance, left: boxDistance,
}).meta({ id: 'Insets' });
export type Insets = z.infer<typeof InsetsSchema>;
export const BoxSpacingSchema = z.union([boxDistance, InsetsSchema]).meta({ id: 'BoxSpacing' });
export type BoxSpacing = z.infer<typeof BoxSpacingSchema>;

export const DashPatternSchema = z.array(z.number().nonnegative()).min(2).max(16).meta({ id: 'DashPattern' });

/** A whole-sheet stroke; zero width explicitly clears its ink. */
export const PageBorderSchema = z.strictObject({
  color: ColorSchema.optional(),
  strokeGradient: LinearGradientSchema.nullable().optional(),
  width: z.number().nonnegative().optional(),
  line: z.enum(['solid', 'dashed', 'dotted', 'bold']).optional(),
  dash: DashPatternSchema.optional(),
  roughness: z.number().min(0).max(3).optional(),
}).meta({ id: 'PageBorder' });
export type PageBorder = z.infer<typeof PageBorderSchema>;
export const StrokeStyleSchema = PageBorderSchema.omit({ strokeGradient: true }).meta({ id: 'StrokeStyle' });
export type StrokeStyle = z.infer<typeof StrokeStyleSchema>;

/** Paint and outline geometry for a frame with independently measured text. */
export const FrameStyleSchema = PageBorderSchema.extend({
  background: BackgroundPaintSchema.optional(),
  fill: z.enum(['solid', 'hachure', 'cross-hatch', 'dots', 'zigzag', 'dashed', 'zigzag-line', 'none']).optional(),
  ...boxCornerFields,
  minimumWidth: z.number().nonnegative().optional(),
  shadow: z.number().nonnegative().optional(),
}).meta({ id: 'FrameStyle' });
export type FrameStyle = z.infer<typeof FrameStyleSchema>;

export const FillStyleSchema = FrameStyleSchema.pick({
  background: true, fill: true, roughness: true,
}).meta({ id: 'FillStyle' });
export type FillStyle = z.infer<typeof FillStyleSchema>;
export const InterfaceFillSchema = FrameStyleSchema.pick({ background: true, fill: true }).meta({ id: 'InterfaceFill' });
export type InterfaceFill = z.infer<typeof InterfaceFillSchema>;

export const TextAlignmentSchema = z.enum(['left', 'center', 'right']);
export type TextAlignment = z.infer<typeof TextAlignmentSchema>;
export const MessageLabelAlignmentSchema = z.enum(['left', 'center', 'right', 'source', 'target']);
export type MessageLabelAlignment = z.infer<typeof MessageLabelAlignmentSchema>;
export const ConditionalTextColorSchema = z.strictObject({
  kind: z.literal('conditional-color'), light: ColorSchema, dark: ColorSchema,
}).meta({ id: 'ConditionalTextColor' });
export const TextColorSchema = z.union([ColorSchema, ConditionalTextColorSchema]).meta({ id: 'TextColor' });
export type TextColor = z.infer<typeof TextColorSchema>;
export const SvgLinkTargetSchema = text.min(1)
  .regex(/^(?![\s\S]*[\u0000-\u001f\u007f])/, 'Use a browsing-context name without control characters.')
  .meta({ id: 'SvgLinkTarget' });
export const HyperlinkUnderlineSchema = z.union([z.boolean(), z.number().min(0).max(20)])
  .meta({ id: 'HyperlinkUnderline' });
export const HyperlinkDashSchema = z.union([z.array(z.number().nonnegative()).length(0), DashPatternSchema])
  .meta({ id: 'HyperlinkDash' });
export const HyperlinkOptionsSchema = z.strictObject({
  target: SvgLinkTargetSchema.optional(),
  topUrl: text.refine(supportedHyperlinkTarget, 'Use a supported hyperlink base URL.').optional(),
  color: TextColorSchema.optional(),
  underline: HyperlinkUnderlineSchema.optional(),
}).meta({ id: 'HyperlinkOptions' });
export type HyperlinkOptions = z.infer<typeof HyperlinkOptionsSchema>;
export const TextStyleSchema = z.strictObject({
  color: TextColorSchema.optional(),
  hyperlinkColor: TextColorSchema.optional(),
  hyperlinkUnderline: HyperlinkUnderlineSchema.optional(),
  hyperlinkDash: HyperlinkDashSchema.optional(),
  contrastBackground: z.enum(['surface', 'page']).optional(),
  size: z.number().nonnegative().max(2147483647).optional(),
  bold: z.boolean().optional(),
  italic: z.boolean().optional(),
  weight: z.number().int().min(100).max(900).optional(),
  font: FontNameSchema.optional(),
  monospacedFont: FontNameSchema.optional(),
  tabSize: z.number().int().min(1).max(2147483647).optional(),
  alignment: TextAlignmentSchema.optional(),
  wrapWidth: z.number().nonnegative().optional(),
  /** Insets around one caption, including all wrapped rows. */
  padding: BoxSpacingSchema.optional(),
}).meta({ id: 'TextStyle' });
export type TextStyle = z.infer<typeof TextStyleSchema>;
export const SpotStyleSchema = FrameStyleSchema.extend({
  radius: z.number().nonnegative().max(2147483647).optional(),
  text: TextStyleSchema.optional(),
}).meta({ id: 'SpotStyle' });
export type SpotStyle = z.infer<typeof SpotStyleSchema>;

export const StyleSchema = FrameStyleSchema.extend({
  actorStyle, packageStyle, packageFrame, componentStyle,
  conditionStyle: conditionStyle.optional(), mergeStyle: mergeStyle.optional(),
  text: TextStyleSchema.optional(), padding: BoxSpacingSchema.optional(), margin: BoxSpacingSchema.optional(),
  /** PlantUML Skinparam “Text Alignment”. Source and target follow the
   * message ends, independently of the alignment of rows in style.text.
   * https://plantuml.com/skinparam */
  messageLabelAlignment: MessageLabelAlignmentSchema.optional(),
}).meta({ id: 'Style' });
export type Style = z.infer<typeof StyleSchema>;

/** A Sequence tab can inherit its outline and compose its own typography. */
export const SequenceHeaderStyleSchema = StyleSchema.extend({
  inherit: z.boolean().optional(),
}).meta({ id: 'SequenceHeaderStyle' });
export type SequenceHeaderStyle = z.infer<typeof SequenceHeaderStyleSchema>;

export const SequenceFrameOptionsSchema = z.strictObject({
  style: StyleSchema.optional(),
  headerStyle: SequenceHeaderStyleSchema.optional(),
  labelTextStyle: TextStyleSchema.optional(),
}).meta({ id: 'SequenceFrameOptions' });
export type SequenceFrameOptions = z.infer<typeof SequenceFrameOptionsSchema>;

const sequenceDurationStyle = StyleSchema.omit({
  actorStyle: true, packageStyle: true, packageFrame: true, componentStyle: true,
  strokeGradient: true, padding: true, margin: true, shadow: true, cornerRadius: true, cornerCut: true,
});
export const ArrowShaftSchema = PageBorderSchema.extend({
  hidden: z.boolean().optional(),
  headColor: ArrowHeadColorSchema.optional(),
  headGradient: LinearGradientSchema.nullable().optional(),
}).meta({ id: 'ArrowShaft' });
export type ArrowShaft = z.infer<typeof ArrowShaftSchema>;

export const ParallelArrowSchema = z.strictObject({
  shafts: z.array(ArrowShaftSchema).min(2).max(32),
  gap: z.number().min(0).max(256).optional(),
}).meta({ id: 'ParallelArrow' });
export type ParallelArrow = z.infer<typeof ParallelArrowSchema>;

/** SVG 2 §13.5 defines shaft paint and dashes. These appearance
 * fields change neither the direction nor the UML relationship kind.
 * https://www.w3.org/TR/SVG2/painting.html#StrokeProperties */
export const EdgeStyleSchema = StyleSchema.omit({
  conditionStyle: true, mergeStyle: true, cornerRadius: true, cornerCut: true,
  shadow: true, padding: true, margin: true, minimumWidth: true,
}).extend({
  hidden: z.boolean().optional(),
  /** Undefined inherits shaft paint. Null gives the endpoint scalar paint. */
  headGradient: LinearGradientSchema.nullable().optional(),
});
export type EdgeStyle = z.infer<typeof EdgeStyleSchema>;

/** Graph relationships may draw parallel shafts and paint the head
 * separately. All shafts still represent one authored relationship. */
export const GraphEdgeStyleSchema = EdgeStyleSchema.extend({
  parallel: ParallelArrowSchema.optional(), headColor: ArrowHeadColorSchema.optional(),
}).meta({ id: 'GraphEdgeStyle' });
export type GraphEdgeStyle = z.infer<typeof GraphEdgeStyleSchema>;
const sequenceMessageStyle = PageBorderSchema.extend({
  hidden: z.boolean().optional(),
  /** A null head paint selects the scalar pen, independently of the shaft. */
  headGradient: LinearGradientSchema.nullable().optional(),
  messageLabelAlignment: StyleSchema.shape.messageLabelAlignment,
  text: TextStyleSchema.optional(),
});

const PagePaintSchema = z.strictObject({
  background: BackgroundPaintSchema.optional(), margin: BoxSpacingSchema.optional(),
});
export const PageStyleSchema = PagePaintSchema.extend({ border: PageBorderSchema.optional() }).meta({ id: 'PageStyle' });
export type PageStyle = z.infer<typeof PageStyleSchema>;

const documentStyleTargets = ['title', 'header', 'footer', 'caption', 'legend', 'notice'] as const;
const documentFrameTargets = documentStyleTargets.map(role => `${role}-frame` as const);
const graphTextTargets = ['node-header', 'node-member', 'node-stereotype', 'qualifier'] as const;
const participantStyle = FrameStyleSchema.extend({ actorStyle, text: TextStyleSchema.optional() });
const sequenceFrameTextTargets = ['frame-header', 'frame-label', 'reference-header', 'reference-label'] as const;
const sequenceFramePaintTargets = ['frame-tab', 'reference-tab'] as const;
const sequenceFrameBodyTargets = ['frame', 'reference', 'operand'] as const;
const sequenceStyleTargets = ['participant', 'participant-stereotype', 'box',
  ...sequenceFrameTextTargets, ...sequenceFramePaintTargets, ...sequenceFrameBodyTargets,
  'divider', 'divider-frame', 'divider-fill', 'lifeline', 'lifeline-delay', 'delay', 'execution', 'duration', 'message'] as const;
export const styleTargets = ['page', 'page-border', ...documentStyleTargets, ...documentFrameTargets, 'port', 'element', 'node', ...graphTextTargets, 'node-header-fill', 'note', 'spot', 'visibility-icon', 'edge', 'association-attachment', ...sequenceStyleTargets, 'track', 'signal', 'timeline'] as const;
const styleSelectorFields = z.strictObject({
  target: z.enum(styleTargets),
  cascade: z.enum(['specificity', 'source-order']).optional(),
  diagram: z.enum(diagramTypes).optional(),
  kind: z.string().min(1).max(80).optional(),
  descriptionShape: z.enum(descriptionShapes).optional(),
  noteShape: GraphNoteShapeSchema.optional(),
  excludeKinds: z.array(z.string().min(1).max(80)).min(1).max(64).optional(),
  id: id.optional(),
  excludeIds: z.array(id).min(1).max(8000).optional(),
  stereotype: text.optional(),
  /** An exact presentation class match, independent of UML stereotypes. */
  styleClass: text.optional(),
  stereotypeCase: z.literal('insensitive').optional(),
  stereotypePriority: z.literal('first').optional(),
  notation: z.enum(['classifier-box','object-map','interaction-frame','partition']).optional(),
});
const workflowScopedSelector = styleSelectorFields.extend({ workflowScope: z.enum(['lane', 'partition']).optional() });
const workflowBoundaryRoles = ['node', 'node-header', 'node-header-fill', 'node-member', 'node-stereotype'];
const scopeRequiresBoundary = {
  if: { required: ['workflowScope'] }, then: { properties: { target: { enum: workflowBoundaryRoles } } },
};
const spotLabel = z.lazy(() => SpotSchema.shape.label).optional();
export const StyleSelectorSchema = workflowScopedSelector.extend({
  spotLabel, visibility: VisibilitySchema.optional(), labelPlacement: edgeLabelPlacement,
})
  .refine(selector => selector.spotLabel === undefined || selector.target === 'spot',
    'Mark-label selectors belong to spot rules.')
  .refine(selector => selector.visibility === undefined || selector.target === 'visibility-icon',
    'Visibility selectors belong to visibility icon rules.')
  .meta({ allOf: [
    { if: { required: ['spotLabel'] }, then: { properties: { target: { const: 'spot' } } } },
    { if: { required: ['visibility'] }, then: { properties: { target: { const: 'visibility-icon' } } } },
  ] });
export type StyleSelector = z.infer<typeof StyleSelectorSchema>;
const noKindSelector = { not: { properties: { selector: { required: ['kind'] } } } };
const documentSelector = styleSelectorFields.omit({ stereotypeCase: true, stereotypePriority: true, notation: true });
const elementStyle = sequenceMessageStyle.omit({ hidden: true, headGradient: true })
  .extend(StyleSchema.pick({ background: true, fill: true, shadow: true, cornerRadius: true, cornerCut: true }).shape)
  .extend({ actorStyle, packageStyle, packageFrame, componentStyle, minimumWidth: StyleSchema.shape.minimumWidth, padding: StyleSchema.shape.padding, conditionStyle: StyleSchema.shape.conditionStyle, mergeStyle: StyleSchema.shape.mergeStyle });
const styleRuleBase = z.strictObject({ colorScheme: ColorSchemeSchema.optional() });
// The public Style can travel through a builder before it has a role.
// Only an element or message rule can place a Sequence message caption.
const nonMessageRuleStyle = StyleSchema.omit({ messageLabelAlignment: true });
// Validate the relationship between the selector and its style at the
// rule path. The JSON Schema also describes each part's allowed fields.
const excludedFrameProperties = (...keys: string[]) => ({
  not: { properties: { style: { anyOf: keys.map(key => ({ required: [key] })) } } },
});
export const StyleRuleSchema = z.union([
  styleRuleBase.extend({ selector: documentSelector.omit({ id: true, stereotype: true, descriptionShape: true, noteShape: true }).extend({ target: z.literal('page') }), style: PagePaintSchema })
    .refine(rule => rule.selector.kind === undefined, 'Page rules support a literal or gradient background, logical margins and optional diagram scope.')
    .meta(noKindSelector),
  styleRuleBase.extend({ selector: documentSelector.omit({ id: true, stereotype: true, descriptionShape: true, noteShape: true }).extend({ target: z.literal('page-border') }), style: PageBorderSchema })
    .refine(rule => rule.selector.kind === undefined, 'Page-border rules support stroke paints and optional diagram scope.')
    .meta(noKindSelector),
  styleRuleBase.extend({ selector: documentSelector.omit({ kind: true }).extend({ target: z.enum(documentStyleTargets) }), style: nonMessageRuleStyle }),
  styleRuleBase.extend({ selector: documentSelector.omit({ kind: true }).extend({ target: z.enum(documentFrameTargets) }), style: FrameStyleSchema }),
  styleRuleBase.extend({ selector: styleSelectorFields.extend({ target: z.literal('port') }),
    style: nonMessageRuleStyle.omit({ padding: true, margin: true }) }),
  styleRuleBase.extend({ selector: styleSelectorFields.extend({ target: z.literal('element') }), style: elementStyle }),
  styleRuleBase.extend({ selector: workflowScopedSelector.extend({ target: z.literal('node') }),
    style: StyleSchema.pick({ actorStyle: true, packageStyle: true, packageFrame: true, componentStyle: true, text: true, minimumWidth: true, padding: true, conditionStyle: true, mergeStyle: true,
      background: true, fill: true, color: true, strokeGradient: true, width: true, line: true, dash: true,
      roughness: true, shadow: true, cornerRadius: true, cornerCut: true }) }),
  styleRuleBase.extend({ selector: styleSelectorFields.extend({ target: z.literal('note') }), style: nonMessageRuleStyle }),
  styleRuleBase.extend({ selector: workflowScopedSelector.extend({ target: z.literal('node-header-fill') }), style: FillStyleSchema }),
  styleRuleBase.extend({ selector: styleSelectorFields.extend({ target: z.literal('spot'), spotLabel }), style: SpotStyleSchema }),
  styleRuleBase.extend({ selector: styleSelectorFields.extend({ target: z.literal('visibility-icon'), visibility: VisibilitySchema.optional() }),
    style: FrameStyleSchema }),
  styleRuleBase.extend({ selector: workflowScopedSelector.extend({ target: z.enum([...graphTextTargets, 'participant-stereotype']) }),
    style: z.strictObject({ text: TextStyleSchema.optional(), padding: BoxSpacingSchema.optional() }) })
    .refine(rule => rule.selector.workflowScope === undefined || workflowBoundaryRoles.includes(rule.selector.target),
      'Workflow scope selectors belong to graph boundaries and their text parts.')
    .refine(rule => rule.style.padding === undefined || rule.selector.target === 'node-header',
      'Padding belongs to the node-header role.')
    .meta({ allOf: [{ properties: { selector: scopeRequiresBoundary } }], if: { properties: { style: { required: ['padding'] } } },
      then: { properties: { selector: { properties: { target: { const: 'node-header' } } } } } }),
  styleRuleBase.extend({ selector: styleSelectorFields.extend({ target: z.literal('participant') }), style: participantStyle }),
  styleRuleBase.extend({ selector: styleSelectorFields.extend({ target: z.enum(sequenceFrameBodyTargets) }), style: nonMessageRuleStyle })
    .refine(rule => rule.style.padding === undefined && rule.style.margin === undefined,
      'Frame and operand rules support shape paint and caption typography.')
    .meta(excludedFrameProperties('padding', 'margin')),
  styleRuleBase.extend({ selector: styleSelectorFields.extend({ target: z.enum(sequenceFramePaintTargets) }), style: nonMessageRuleStyle })
    .refine(rule => rule.style.text === undefined && rule.style.padding === undefined && rule.style.margin === undefined,
      'Use the matching header or label role for typography and the tab role for paint.')
    .meta(excludedFrameProperties('text', 'padding', 'margin')),
  styleRuleBase.extend({ selector: styleSelectorFields.extend({ target: z.enum(sequenceFrameTextTargets) }), style: nonMessageRuleStyle })
    .refine(rule => Object.keys(rule.style).every(field => field === 'text'),
      'Frame caption rules use style.text. Use the body or tab role for paints.')
    .meta({ allOf: [{ properties: { style: { properties: { text: {} }, additionalProperties: false } } }] }),
  styleRuleBase.extend({ selector: styleSelectorFields.extend({
    target: z.literal('edge'), labelPlacement: edgeLabelPlacement,
  }), style: ArrowShaftSchema.omit({ hidden: true }).extend({ text: TextStyleSchema.optional() }) })
    .refine(rule => rule.style.headColor === undefined || !['sequence', 'timing'].includes(rule.selector.diagram ?? ''),
      'Head colors belong to graph edge rules; use ordinary line paints on other surfaces.'),
  styleRuleBase.extend({ selector: styleSelectorFields.extend({ target: z.literal('message') }), style: sequenceMessageStyle.omit({ hidden: true }) }),
  styleRuleBase.extend({ selector: styleSelectorFields.extend({ target: z.literal('association-attachment') }), style: EdgeStyleSchema.omit({ hidden: true, messageLabelAlignment: true }) }),
  styleRuleBase.extend({ selector: styleSelectorFields.extend({ target: z.literal('divider-frame') }), style: FrameStyleSchema }),
  styleRuleBase.extend({ selector: styleSelectorFields.extend({ target: z.literal('divider-fill') }), style: FillStyleSchema }),
  styleRuleBase.extend({ selector: styleSelectorFields.extend({ target: z.enum(['lifeline', 'lifeline-delay']) }), style: StrokeStyleSchema }),
  styleRuleBase.extend({ selector: styleSelectorFields.extend({ target: z.enum(['box', 'divider', 'delay', 'execution', 'track', 'signal', 'timeline']) }), style: nonMessageRuleStyle }),
  styleRuleBase.extend({ selector: styleSelectorFields.extend({ target: z.literal('duration') }), style: sequenceDurationStyle.omit({ messageLabelAlignment: true }) }),
]).meta({ id: 'StyleRule' });
export type StyleRule = z.infer<typeof StyleRuleSchema>;

export const ExportPagesSchema = z.strictObject({
  columns: z.number().int().positive().max(2147483647),
  rows: z.number().int().positive().max(2147483647),
  margin: z.number().nonnegative().optional(),
  externalColor: ColorSchema.optional(),
  borderColor: ColorSchema.optional(),
}).meta({ id: 'ExportPages' });
export type ExportPages = z.infer<typeof ExportPagesSchema>;
export const SvgExportOptionsSchema = z.strictObject({
  title: text.optional(), description: text.optional(), dimensionStyle: z.boolean().optional(),
  hoverColor: ColorSchema.optional(), interactive: z.boolean().optional(),
  responsiveColorScheme: z.boolean().optional(),
  textWidths: TextWidthsSchema.optional(),
}).meta({ id: 'SvgExportOptions' });
export type SvgExportOptions = z.infer<typeof SvgExportOptionsSchema>;
export const ExportOptionsSchema = z.strictObject({
  layoutTrace: z.boolean().optional(),
  handwritten: z.boolean().optional(),
  scale: ExportScaleSchema.optional(), dpi: z.number().positive().optional(), pages: ExportPagesSchema.optional(),
  svg: SvgExportOptionsSchema.optional(),
}).meta({ id: 'ExportOptions' });
export type ExportOptions = z.infer<typeof ExportOptionsSchema>;

const displayTextFormat = z.enum(['plain', 'creole']);
export type TextFormat = z.infer<typeof displayTextFormat>;

export const DocumentTextSchema = z.strictObject({
  text, alignment: TextAlignmentSchema.default('center'), textAlignment: TextAlignmentSchema.optional(),
  textFormat: displayTextFormat.optional(),
  style: StyleSchema.optional(),
  frameStyle: FrameStyleSchema.optional(),
}).meta({ id: 'DocumentText' });
export type DocumentText = z.infer<typeof DocumentTextSchema>;
export const DocumentLegendSchema = DocumentTextSchema.extend({
  position: z.enum(['top', 'bottom']).default('bottom'),
}).meta({ id: 'DocumentLegend' });
export type DocumentLegend = z.infer<typeof DocumentLegendSchema>;
export type MainframeOptions = SequenceFrameOptions;
export const MainframeSchema = SequenceFrameOptionsSchema.extend({ label: text.min(1) }).meta({ id: 'Mainframe' });
export const SequenceMainframeSchema = MainframeSchema;
export type Mainframe = z.infer<typeof MainframeSchema>;
export type SequenceMainframe = Mainframe;

// The lazy reference resolves to the same versioned model for each child.
// Only the catalog edge adds a scale. A child selects its own UML edition.
export const SubdiagramSchema: z.ZodType<Subdiagram, SubdiagramInput> = z.lazy(() => z.strictObject({
  diagram: DiagramSchema, scale: z.number().positive().max(64).optional(),
})).meta({ id: 'Subdiagram' });
export const SubdiagramsSchema: z.ZodType<Subdiagrams, SubdiagramsInput> = z.record(id, SubdiagramSchema).meta({ id: 'Subdiagrams' });

const common = {
  version: z.literal(1).default(1),
  umlVersion: z.enum(supportedUmlVersions).default(defaultUmlVersion),
  title: text.default(''),
  description: text.default(''),
  textFormat: displayTextFormat.default('plain'),
  linkOptions: HyperlinkOptionsSchema.optional(),
  titleAlignment: TextAlignmentSchema.default('center'),
  titleStyle: StyleSchema.optional(),
  titleFrameStyle: FrameStyleSchema.optional(),
  header: DocumentTextSchema.extend({ alignment: TextAlignmentSchema.default('right') }).optional(),
  footer: DocumentTextSchema.optional(),
  caption: DocumentTextSchema.optional(),
  legend: DocumentLegendSchema.optional(),
  notices: z.array(DocumentTextSchema).max(64).optional(),
  mainframe: MainframeSchema.optional(),
  theme: DiagramThemeSchema.default('paper'),
  colorMode: ColorModeSchema.optional(),
  colorScheme: ColorSchemeSchema.optional(),
  seed: z.number().int().min(1).max(2147483647).default(23),
  sprites: SpritesSchema.optional(),
  images: ImagesSchema.optional(),
  subdiagrams: SubdiagramsSchema.optional(),
  fonts: FontsSchema.optional(),
  fontAliases: FontAliasesSchema.optional(),
  exportOptions: ExportOptionsSchema.optional(),
  pageStyle: PageStyleSchema.optional(),
  styleRules: z.array(StyleRuleSchema).min(1).max(maxStyleRules).optional(),
  stereotypeDelimiters: z.enum(['guillemet', 'angle']).optional(),
};

export const ViewSelectorSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('all') }),
  z.strictObject({ kind: z.literal('id'), value: id }),
  z.strictObject({ kind: z.literal('port'), owner: id, value: id }),
  z.strictObject({ kind: z.literal('node-kind'), value: z.enum(nodeKinds) }),
  z.strictObject({ kind: z.literal('classifier-notation'), value: z.enum(['class', 'interface', ...classifierNotations, ...classifierSymbols]) }),
  z.strictObject({ kind: z.literal('stereotype'), value: text.min(1) }),
  z.strictObject({ kind: z.literal('tag'), value: tagName }),
  z.strictObject({ kind: z.literal('unlinked') }),
]);
export type ViewSelector = z.infer<typeof ViewSelectorSchema>;

export const ViewRuleSchema = z.strictObject({
  action: z.enum(['hide', 'show', 'remove', 'restore']),
  selector: ViewSelectorSchema,
  area: z.enum(['element', 'attributes', 'operations', 'members', 'stereotype', 'spot']).default('element'),
  excludeNotations: z.array(z.enum(nodeNotations)).min(1).optional(),
  empty: z.boolean().optional(),
  visibility: VisibilitySchema.optional(),
});
export type ViewRule = z.infer<typeof ViewRuleSchema>;

/** Display policy for containment and retained presentation frames. */
export const ViewOptionsSchema = z.strictObject({
  hiddenAncestors: z.enum(['independent', 'mask']).optional(),
  retainHiddenFrames: z.array(z.strictObject({ owner: id, when: z.enum(['always', 'enclosed-content']) }))
    .min(1).max(8000).optional(),
});
export type ViewOptions = z.infer<typeof ViewOptionsSchema>;

/** Logical minimum distances for measured graph nodes. They belong to
 * presentation and leave UML endpoints and containment intact. */
export const GraphLayoutOptionsSchema = z.strictObject({
  engine: z.enum(graphLayoutEngines).optional(),
  aspectRatio: z.number().positive().optional(),
  edgeRouting: z.enum(['orthogonal', 'polyline', 'spline']).optional(),
  groupInheritance: z.number().int().min(1).max(2147483647).optional(),
  nodeSpacing: z.number().nonnegative().max(2147483647).optional(),
  rankSpacing: z.number().nonnegative().max(2147483647).optional(),
  uniformClassifierWidth: z.boolean().optional(),
  balanceInterfaceLabels: z.boolean().optional(),
  conditionalLayout: z.enum(['horizontal', 'vertical']).optional(),
  swimlaneFrames: z.enum(['always', 'multiple']).optional(),
  swimlaneWidth: z.union([z.number().nonnegative(), z.literal('same')]).optional(),
}).meta({ id: 'GraphLayoutOptions' });
export type GraphLayoutOptions = z.infer<typeof GraphLayoutOptionsSchema>;

/** Presentation order for existing workflow decisions. UML 2.5.1
 * §15.3.3.6 defines the DecisionNode and its guard behavior separately.
 * https://www.omg.org/spec/UML/2.5.1/PDF */
export const ConditionalChainSchema = z.strictObject({
  decisions: z.array(id).min(2).max(1000),
  layout: z.enum(['horizontal', 'vertical']).optional(),
}).meta({ id: 'ConditionalChain' });
export type ConditionalChain = z.infer<typeof ConditionalChainSchema>;

/** UML 2.5.1 §§15.6.3.1 and 15.6.4.1 describe nested partitions.
 * A logical group identifies slices across lanes. Each slice retains
 * its own local parent and the identity of its real workflow children.
 * https://www.omg.org/spec/UML/2.5.1/PDF */
export const PartitionGroupSchema = z.strictObject({ id, parent: id.optional() }).meta({ id: 'PartitionGroup' });
export type PartitionGroup = z.infer<typeof PartitionGroupSchema>;

/** Layout proximity of existing graph elements, independent of ownership. */
export const LayoutGroupSchema = z.strictObject({ members: z.array(id).max(8000) }).meta({ id: 'LayoutGroup' });
export type LayoutGroup = z.infer<typeof LayoutGroupSchema>;

/**
 * An invisible position in a workflow view. UML 2.5.1 §§15.2.3.2–15.2.3.3
 * assigns execution order to ActivityEdges between ActivityNodes. The
 * references here constrain the drawing and carry no token semantics.
 * https://www.omg.org/spec/UML/2.5.1/PDF
 */
export const FlowAnchorSchema = z.strictObject({
  id, parent: id.optional(), after: z.array(id).min(1).max(8000).optional(), before: id.optional(),
}).meta({ id: 'FlowAnchor' });
export type FlowAnchor = z.infer<typeof FlowAnchorSchema>;

/** A displayed transfer to an anchor with an optional real workflow edge. */
export const FlowJumpSchema = z.strictObject({
  from: id, to: id, edge: id.optional(),
  label: EdgeSchema.shape.label, guard: EdgeSchema.shape.guard, guardDisplay: EdgeSchema.shape.guardDisplay,
  style: EdgeSchema.shape.style,
}).meta({ id: 'FlowJump' });
export type FlowJump = z.infer<typeof FlowJumpSchema>;

export const GraphSchema = z.strictObject({
  ...common,
  type: z.enum(graphTypes),
  nodes: z.array(NodeSchema),
  edges: z.array(EdgeSchema).default([]),
  mixedView: z.literal(true).optional(),
  emptyView: z.literal(true).optional(),
  diagnosticView: z.strictObject({ kind: z.literal('graphviz') }).optional(),
  direction: DirectionSchema.optional(),
  spacing: z.number().min(24).max(300).default(64),
  layoutOptions: GraphLayoutOptionsSchema.optional(),
  layoutGroups: z.array(LayoutGroupSchema).min(1).max(1000).optional(),
  conditionalChains: z.array(ConditionalChainSchema).min(1).max(1000).optional(),
  flowAnchors: z.array(FlowAnchorSchema).min(1).max(1000).optional(),
  flowJumps: z.array(FlowJumpSchema).min(1).max(8000).optional(),
  swimlanes: z.array(id).min(1).optional(),
  partitionGroups: z.array(PartitionGroupSchema).min(1).optional(),
  namespaceLayout: z.enum(['nested', 'compact']).optional(),
  namespaceDisplaySeparator: z.string().min(1).max(64).regex(/^[^\r\n]*$/, 'A namespace caption joiner must fit on one line.').optional(),
  stateDescription: z.enum(['always', 'nonempty']).optional(),
  templateDisplay: z.enum(['box', 'inline']).optional(),
  visibilityIcons: VisibilityIconsSchema.optional(),
  viewRules: z.array(ViewRuleSchema).min(1).optional(),
  viewOptions: ViewOptionsSchema.optional(),
});
export type GraphDiagram = z.infer<typeof GraphSchema>;
export type GraphInput = z.input<typeof GraphSchema>;
export type DiagramOptions = Omit<GraphInput, 'type' | 'nodes' | 'edges'>;

// PlantUML Sequence, “Stereotypes and Spots” describes the single-character
// marker. Count Unicode code points so a supplementary character also fits.
// https://plantuml.com/sequence-diagram
export const SpotSchema = z.strictObject({
  label: z.string().refine(value => Array.from(value).length === 1, 'A spot contains one character.')
    .meta({ minLength: 1, maxLength: 1 }),
  color: ColorSchema,
});
export type Spot = z.infer<typeof SpotSchema>;

// PlantUML Sequence, “Declaring participant”, chooses the header symbol.
export const participantKinds = ['participant', 'actor', 'boundary', 'control', 'entity', 'database', 'collections', 'queue'] as const;
export const ParticipantSchema = z.strictObject({
  id,
  label: text.optional(),
  header: text.optional(),
  headerUnderline: z.boolean().optional(),
  link: HyperlinkSchema.optional(),
  kind: z.enum(participantKinds).default('participant'),
  order: z.number().int().min(-2147483647).max(2147483647).optional(),
  stereotypes: z.array(StereotypeSchema).min(1).optional(),
  stereotypeTextStyle: TextStyleSchema.optional(),
  spot: SpotSchema.optional(),
  spotStyle: SpotStyleSchema.optional(),
  style: participantStyle.optional(),
  lifelineStyle: StrokeStyleSchema.optional(),
  lifelineDelayStyle: StrokeStyleSchema.optional(),
  executionStyle: FrameStyleSchema.optional(),
});
export type Participant = z.infer<typeof ParticipantSchema>;

// UML 2.5.1 §§17.4.3 and 17.4.4.1 distinguish unknown MessageEnds
// from Lifelines. A boundary is explicit view data and carries no lifetime.
export const ExternalMessageEndpointSchema = z.strictObject({
  kind: z.enum(['boundary', 'found', 'lost']),
  side: z.enum(['left', 'right']),
  short: z.boolean().optional(),
});
export type ExternalMessageEndpoint = z.infer<typeof ExternalMessageEndpointSchema>;
export const MessageEndpointSchema = z.union([id, ExternalMessageEndpointSchema]);
export type MessageEndpoint = z.infer<typeof MessageEndpointSchema>;
const sequenceHead = z.strictObject({
  shape: z.enum(['filled', 'notched', 'open']),
  half: z.enum(['top', 'bottom']).optional(),
});
const sequenceEndDecoration = z.enum(['circle', 'cross']);
export const SequenceArrowSchema = z.strictObject({
  sourceHead: sequenceHead.optional(),
  targetHead: sequenceHead.optional(),
  sourceDecoration: sequenceEndDecoration.optional(),
  targetDecoration: sequenceEndDecoration.optional(),
  line: z.enum(['solid', 'dashed']).optional(),
});
export type SequenceArrow = z.infer<typeof SequenceArrowSchema>;
export const SequenceAnchorNameSchema = z.string().min(1).max(8000)
  .regex(/^[\p{L}\p{N}_]+$/u, 'Use letters, digits or underscores for an anchor name.');
export const MessageSchema = z.strictObject({
  /** Stable presentation identity, independent of the timing anchor. */
  id: id.optional(),
  styleClasses: styleClasses.optional(),
  type: z.literal('message'),
  // UML 2.5.1 §17.4.3.5 distinguishes the send and receive ends.
  // Participant column order cannot determine message direction.
  from: MessageEndpointSchema,
  to: MessageEndpointSchema,
  label: text.default(''),
  link: HyperlinkSchema.optional(),
  kind: z.enum(['sync', 'async', 'reply', 'create', 'destroy']).default('sync'),
  parallel: z.boolean().optional(),
  labelPosition: z.enum(['above', 'below']).optional(),
  labelAlignment: MessageLabelAlignmentSchema.optional(),
  lifecycle: z.enum(['create', 'destroy']).optional(),
  slant: z.number().int().nonnegative().max(2147483647).optional(),
  // UML 2.5.1 §17.4.4.1 allows both MessageEnds on the same Lifeline.
  // The loop side selects drawing space for those same two occurrences.
  selfLoopSide: z.enum(['left', 'right']).optional(),
  anchor: SequenceAnchorNameSchema.optional(),
  // UML 2.5.1 §§17.4.3 and 17.4.4.1 distinguish sending and receiving
  // occurrences. A named later row displays that separation without a clock.
  receiveAt: SequenceAnchorNameSchema.optional(),
  /** Disable display-caption substitution while retaining the numbered prefix. */
  numberInterpolation: z.boolean().optional(),
  notation: SequenceArrowSchema.optional(),
  style: EdgeStyleSchema.optional(),
});
export type Message = z.infer<typeof MessageSchema>;
/** A presentation interval between two authored message sending rows. */
export const SequenceDurationSchema = z.strictObject({
  type: z.literal('duration'), from: SequenceAnchorNameSchema, to: SequenceAnchorNameSchema, label: text.default(''),
  style: sequenceDurationStyle.optional(),
}).meta({ id: 'SequenceDuration' });
export type SequenceDuration = z.infer<typeof SequenceDurationSchema>;
export const fragmentOperators = [
  'alt', 'opt', 'loop', 'par', 'break', 'critical', 'neg', 'assert', 'strict', 'seq', 'ignore', 'consider',
] as const;

export const SequenceReferenceOptionsSchema = SequenceFrameOptionsSchema.extend({ link: HyperlinkSchema.optional() })
  .meta({ id: 'SequenceReferenceOptions' });
export type SequenceReferenceOptions = z.infer<typeof SequenceReferenceOptionsSchema>;
const sequenceReference = SequenceReferenceOptionsSchema.extend({ type: z.literal('reference'), over: z.array(id).min(1), label: text });
export const SequenceNoteOptionsSchema = z.strictObject({
  position: z.enum(['over', 'left', 'right', 'across']).optional(),
  shape: z.enum(['folded', 'rectangle', 'hexagon']).optional(),
  aligned: z.boolean().optional(),
  parallel: z.boolean().optional(),
  link: HyperlinkSchema.optional(),
  styleClasses: styleClasses.optional(),
  style: StyleSchema.optional(),
}).meta({ id: 'SequenceNoteOptions' });
export type SequenceNoteOptions = z.infer<typeof SequenceNoteOptionsSchema>;
const sequenceNote = SequenceNoteOptionsSchema.extend({ type: z.literal('note'), over: z.array(id).min(1), label: text });
export type SequenceNote = z.infer<typeof sequenceNote>;
const sequenceDestroy = z.strictObject({ type: z.literal('destroy'), participant: id });
const sequenceActivate = z.strictObject({
  type: z.literal('activate'), participant: id, execution: id.optional(), style: StyleSchema.optional(),
});
const sequenceDeactivate = z.strictObject({ type: z.literal('deactivate'), participant: id, execution: id.optional() });
const sequenceSpace = z.strictObject({
  type: z.literal('space'), height: z.number().int().min(0).max(10000), point: SequenceAnchorNameSchema.optional(),
});
const sequenceDelay = z.strictObject({ type: z.literal('delay'), label: text, style: StyleSchema.optional() });
const sequenceCounter = z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER);
const sequenceCounterStart = z.union([
  sequenceCounter,
  z.string().max(512).regex(/^\d+(?:[.;,:]\d+)*$/, 'Use an integer or hierarchical integer fields.'),
]);
export const SequenceNumberingSchema = z.discriminatedUnion('action', [
  z.strictObject({ type: z.literal('numbering'), action: z.literal('start'),
    start: sequenceCounterStart.optional(), increment: sequenceCounter.optional(), format: text.optional() }),
  z.strictObject({ type: z.literal('numbering'), action: z.literal('stop') }),
  z.strictObject({ type: z.literal('numbering'), action: z.literal('resume'),
    increment: sequenceCounter.optional(), format: text.optional() }),
  z.strictObject({ type: z.literal('numbering'), action: z.literal('increment'), field: sequenceCounter }),
]);
export type SequenceNumberingEvent = z.infer<typeof SequenceNumberingSchema>;
export const SequencePageBreakSchema = z.strictObject({
  type: z.literal('page-break'), title: text.optional(),
}).meta({ id: 'SequencePageBreak' });
export type SequencePageBreak = z.infer<typeof SequencePageBreakSchema>;
export const SequenceDividerOptionsSchema = z.strictObject({
  style: StyleSchema.optional(), labelStyle: FrameStyleSchema.optional(), bandStyle: FillStyleSchema.optional(),
});
export type SequenceDividerOptions = z.infer<typeof SequenceDividerOptionsSchema>;
const sequenceDivider = SequenceDividerOptionsSchema.extend({ type: z.literal('divider'), label: text });
const sequenceBandStyle = StyleSchema;
type SequenceBandStyle = z.infer<typeof sequenceBandStyle>;
const sequenceSection = z.strictObject({
  type: z.literal('section'), label: text, style: sequenceBandStyle.optional(),
});
type SequenceControl = z.infer<typeof sequenceDivider> | z.infer<typeof sequenceSection> | z.infer<typeof sequenceActivate> | z.infer<typeof sequenceDeactivate> | z.infer<typeof sequenceSpace> |
  z.infer<typeof sequenceDelay> | SequenceNumberingEvent | SequencePageBreak;

export interface SequenceOperand<Event = SequenceEvent> {
  guard?: string;
  events: Event[];
  style?: SequenceBandStyle;
}
export interface SequenceFragmentOptions extends SequenceFrameOptions {
  parallel?: boolean;
  label?: string;
  viewOnly?: true;
  /** Historical PlantUML tab caption for a UML Par CombinedFragment. */
  notation?: 'par2';
}
interface SequenceFragment<Event> extends SequenceFragmentOptions {
  type: 'fragment';
  operator: (typeof fragmentOperators)[number];
  operands: SequenceOperand<Event>[];
}

const sequenceGroupOptions = SequenceFrameOptionsSchema.extend({
  parallel: z.boolean().optional(),
  notation: z.literal('partition').optional(),
  secondaryLabel: text.optional(),
  secondaryLabelNotation: z.enum(['plain', 'bracketed']).optional(),
});
export type SequenceGroupOptions = z.infer<typeof sequenceGroupOptions>;

interface SequenceGroup<Event> extends SequenceGroupOptions {
  type: 'group';
  label: string;
  events: Event[];
}

export type SequenceEvent = SequenceGroup<SequenceEvent> | Message | z.infer<typeof sequenceReference> | SequenceNote | z.infer<typeof sequenceDestroy> | SequenceControl | SequenceDuration | SequenceFragment<SequenceEvent>;
export type SequenceEventInput = SequenceGroup<SequenceEventInput> | z.input<typeof MessageSchema> | z.input<typeof sequenceReference> | SequenceNote | z.input<typeof sequenceDestroy> | SequenceControl | z.input<typeof SequenceDurationSchema> | SequenceFragment<SequenceEventInput>;
export const SequenceEventSchema: z.ZodType<SequenceEvent, SequenceEventInput> = z.lazy(() => z.discriminatedUnion('type', [
  MessageSchema,
  SequenceDurationSchema,
  sequenceReference,
  sequenceNote,
  sequenceDestroy,
  sequenceActivate,
  sequenceDeactivate,
  sequenceSpace,
  sequenceDelay,
  SequenceNumberingSchema,
  SequencePageBreakSchema,
  sequenceSection,
  sequenceDivider,
  sequenceGroupOptions.extend({ type: z.literal('group'), label: text, events: z.array(SequenceEventSchema) }),
  z.strictObject({
    type: z.literal('fragment'), operator: z.enum(fragmentOperators), label: text.optional(), parallel: z.boolean().optional(),
    viewOnly: z.literal(true).optional(), notation: z.literal('par2').optional(), ...SequenceFrameOptionsSchema.shape, operands: z.array(z.strictObject({
      guard: text.optional(), events: z.array(SequenceEventSchema), style: sequenceBandStyle.optional(),
    })).min(1),
  }).refine(event => event.notation === undefined || event.operator === 'par', {
    path: ['notation'], message: 'par2 notation belongs to a par fragment; it does not introduce a different UML operator.',
  }),
]));
export const SequenceViewSchema = z.strictObject({
  footbox: z.boolean().optional(), unlinked: z.enum(['show', 'hide']).optional(),
  stereotypes: z.boolean().optional(), stereotypePosition: z.enum(['top', 'bottom']).optional(),
}).meta({ id: 'SequenceView' });
export type SequenceView = z.infer<typeof SequenceViewSchema>;
export const SequenceNumberFormatOptionsSchema = z.strictObject({
  locale: z.string().min(1).max(256).optional(),
  currency: z.string().regex(/^[A-Za-z]{3}$/, 'Use a three-letter ISO currency code.').optional(),
});
export type SequenceNumberFormatOptions = z.infer<typeof SequenceNumberFormatOptionsSchema>;

/** PlantUML Sequence “Participants encompass” groups displayed
 * lifelines. The member references stay the lifeline IDs in the
 * canonical Sequence model. See UML 2.5.1 §17.3.4.1, Lifeline.
 * https://plantuml.com/sequence-diagram
 * https://www.omg.org/spec/UML/2.5.1/PDF */
const sequenceParticipantBox = z.strictObject({
  participants: z.array(id).min(1),
  label: text.optional(),
  style: StyleSchema.optional(),
});

export const SequenceSchema = z.strictObject({
  ...common,
  type: z.literal('sequence'),
  participants: z.array(ParticipantSchema),
  /** Logical clearance on each side of a visible box boundary. */
  boxBoundaryPadding: boxDistance.optional(),
  boxes: z.array(sequenceParticipantBox).optional(),
  events: z.array(SequenceEventSchema),
  messageLabelAlignment: MessageLabelAlignmentSchema.optional(),
  messageLabelSpan: z.enum(['participants', 'diagram']).optional(),
  view: SequenceViewSchema.optional(),
  lifetimePolicy: z.literal('display').optional(),
  executionOrder: z.literal('display').optional(),
  emptyView: z.literal(true).optional(),
  numbering: z.boolean().default(false),
  numberingFormat: SequenceNumberFormatOptionsSchema.optional(),
  /** Opt in to counter interpolation for event headings and guards. */
  numberingText: z.enum(['messages-and-notes', 'all-events']).optional(),
});
export type SequenceDiagram = z.infer<typeof SequenceSchema>;
export type SequenceInput = z.input<typeof SequenceSchema>;

export const timingModes = ['robust', 'concise', 'rectangle', 'binary', 'clock', 'analog'] as const;
// An authored gap is an interval with unspecified state. A hidden interval
// omits its trace. Both preserve the time domain and other tracks' positions.
export const TimingValueSchema = z.union([
  text.min(1), z.number(), z.strictObject({ kind: z.literal('gap') }), z.strictObject({ kind: z.literal('hidden') }),
  z.strictObject({ kind: z.literal('ambiguous'), states: z.array(text.min(1)).min(2), label: text.optional() }),
]);
export type TimingValue = z.infer<typeof TimingValueSchema>;
const clockParameters = {
  pulse: z.number().nonnegative().optional(), offset: z.number().optional(), startsAt: z.number().optional(),
};
export const TimingClockSchema = z.union([
  z.strictObject({ ...clockParameters, period: z.number().positive(), view: z.literal('periodic').optional() }),
  z.strictObject({ ...clockParameters, period: z.number().nonnegative(), view: z.literal('cycles') }),
]).meta({ id: 'TimingClock' });
export type TimingClock = z.infer<typeof TimingClockSchema>;
export const TimingPointSchema = z.strictObject({ track: id, at: z.number() });
export type TimingPoint = z.infer<typeof TimingPointSchema>;
export const TimingTrackSchema = z.strictObject({
  id,
  label: text.optional(),
  link: HyperlinkSchema.optional(),
  style: StyleSchema.optional(),
  styleClasses: z.array(text.min(1)).min(1).optional(),
  signalStyle: StyleSchema.optional(),
  mode: z.enum(timingModes).default('robust'),
  states: z.array(text.min(1)).default([]),
  stateLabels: z.record(z.string(), text).optional(),
  initial: TimingValueSchema,
  initialStyle: StyleSchema.optional(),
  prelude: z.strictObject({ state: TimingValueSchema, style: StyleSchema.optional() }).optional(),
  changes: z.array(z.strictObject({ at: z.number(), state: TimingValueSchema, style: StyleSchema.optional() })).default([]),
  clock: TimingClockSchema.optional(),
  range: z.strictObject({ min: z.number(), max: z.number() }).optional(),
  ticks: z.number().positive().optional(),
  height: z.number().min(24).max(1000).optional(),
  compact: z.boolean().optional(),
}).meta({ id: 'TimingTrack' });
export type TimingTrack = z.infer<typeof TimingTrackSchema>;
export const TimingMessageSchema = z.strictObject({ from: TimingPointSchema, to: TimingPointSchema, label: text.default(''),
  style: EdgeStyleSchema.optional(), link: HyperlinkSchema.optional(),
}).meta({ id: 'TimingMessage' });
export type TimingMessage = z.infer<typeof TimingMessageSchema>;
export const TimingNoteSchema = TimingPointSchema.extend({
  label: text, position: z.enum(['top', 'bottom']).default('top'), shape: z.enum(['folded', 'plain']).default('folded'),
  styleClasses: z.array(text.min(1)).min(1).optional(), style: StyleSchema.optional(),
  link: HyperlinkSchema.optional(),
}).meta({ id: 'TimingNote' });
export type TimingNote = z.infer<typeof TimingNoteSchema>;
export const TimingTickSchema = z.strictObject({ at: z.number(), label: text.optional() });
export type TimingTick = z.infer<typeof TimingTickSchema>;
export const TimingTimeFormatSchema = z.strictObject({
  kind: z.enum(['clock', 'date']), pattern: text.optional(),
  timeZone: z.string().min(1).max(256).optional().describe('Explicit timezone for date captions; elapsed clock formatting has no timezone.'),
}).meta({ id: 'TimingTimeFormat' });
export type TimingTimeFormat = z.infer<typeof TimingTimeFormatSchema>;
export const TimingHighlightSchema = z.strictObject({
  from: z.number(), to: z.number(), label: text.default(''),
  style: EdgeStyleSchema.optional(),
}).meta({ id: 'TimingHighlight' });
export type TimingHighlight = z.infer<typeof TimingHighlightSchema>;
export const TimingSchema = z.strictObject({
  ...common,
  type: z.literal('timing'),
  startTime: z.number().optional(),
  duration: z.number().nonnegative(),
  unit: text.default('ms'),
  timeAxis: z.enum(['visible', 'hidden', 'manual']).optional(),
  timeAxisStyle: StyleSchema.optional(),
  timeTicks: z.array(TimingTickSchema).optional(),
  timeGridStyle: StrokeStyleSchema.optional().describe('Plot guide strokes. The ruler and its captions have their own style.'),
  timeFormat: TimingTimeFormatSchema.optional(),
  scale: z.strictObject({ units: z.number().positive(), pixels: z.number().positive().max(2000) }).optional(),
  compact: z.boolean().optional(),
  tracks: z.array(TimingTrackSchema).min(1),
  constraints: z.array(z.strictObject({ from: TimingPointSchema, to: TimingPointSchema, label: text,
    style: EdgeStyleSchema.optional(),
  })).default([]),
  messages: z.array(TimingMessageSchema).default([]),
  notes: z.array(TimingNoteSchema).default([]),
  highlights: z.array(TimingHighlightSchema).default([]),
});
export type TimingDiagram = z.infer<typeof TimingSchema>;
export type TimingInput = z.input<typeof TimingSchema>;

export const DiagramSchema = z.discriminatedUnion('type', [GraphSchema, SequenceSchema, TimingSchema]);
export type Diagram = z.infer<typeof DiagramSchema>;
export type DiagramInput = z.input<typeof DiagramSchema>;

/** A source page identifies one logical part of an authored document. */
export const SourcePageSchema = z.strictObject({
  group: id,
  number: z.number().int().positive().max(1000),
  count: z.number().int().positive().max(1000),
}).meta({ id: 'SourcePage' });
export type SourcePage = z.infer<typeof SourcePageSchema>;

/** Each document preserves its own UML version and scoped diagram identities. */
export const DocumentEntrySchema = z.strictObject({
  id,
  sourceId: text.optional(),
  outputName: text.optional(),
  sourcePage: SourcePageSchema.optional(),
  diagram: DiagramSchema,
}).meta({ id: 'DocumentEntry' });
export type DocumentEntry = z.infer<typeof DocumentEntrySchema>;
export type DocumentEntryInput = z.input<typeof DocumentEntrySchema>;

export const DocumentSetSchema = z.strictObject({
  version: z.literal(1).default(1),
  type: z.literal('document-set'),
  name: text.optional(),
  documents: z.array(DocumentEntrySchema).min(1).max(1000),
}).meta({ id: 'DocumentSet' });
export type DocumentSet = z.infer<typeof DocumentSetSchema>;
export type DocumentSetInput = z.input<typeof DocumentSetSchema>;
