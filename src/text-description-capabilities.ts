import { descriptionShapeDefinitions, descriptionShapes } from './description-shapes.js';
import { actorStyles, graphTypes } from './model.js';
import { notation } from './registry.js';

const guide = 'docs/description-source.md';
const declarationSection = `${guide}#declarations-and-reader-selection`;
const linkSection = `${guide}#relationships-and-captions`;

/** PlantUML Deployment “Declaring element” and “Nestable elements”
 * define the source stencils. Use the runtime registry for discovery
 * because a shape can render a typed element or an opaque group.
 * https://plantuml.com/deployment-diagram */
export const descriptionCapabilities = {
  descriptionDeclarations: {
    source: 'Bare and quoted declarations accept aliases, stereotypes, bracketed Component captions and Use Case or Actor delimiters.',
    canonical: 'Declarations lower to typed nodes or opaque groups with descriptionShape, optional parent and optional descriptionSections.',
    origins: 'Captions, aliases and stereotype groups retain physical source positions through expansion.',
    reference: declarationSection,
    limits: 'Use the chosen diagram reader and UML profile for admissible node kinds and nesting.',
  },
  descriptionReaders: {
    source: 'A flat interface or circle can share an opaque Description view. An Interface with a member body establishes Class.',
    canonical: 'A Description interface has kind provided-interface. An opaque circle uses kind group and descriptionShape circle.',
    captions: 'The first unquoted colon after the right endpoint opens a caption. A second adjacent colon stays in the label.',
    styles: 'Shared caption and stencil styles combine family rules, skin options and inline appearance.',
    gaps: ['Complete native shape-specific style vocabulary and geometry'],
    reference: declarationSection,
  },
  descriptionShapes: {
    values: descriptionShapes,
    definitions: descriptionShapeDefinitions,
    canonical: 'Use descriptionShape for the stencil and descriptionSections for prose compartments.',
    source: 'Recognized shapes include deployment containers, opaque graphics, and slash forms for Business Actor and Business Use Case.',
    gaps: ['Exhaustive cross-reader declaration combinations and native geometry'],
    reference: declarationSection,
  },
  descriptionBlocks: {
    values: ['code', 'table', 'list', 'tree'],
    canonical: 'Node captions and descriptionSections retain display rows with rich-text formatting.',
    source: 'Bracketed description bodies keep code, tables, lists and trees as display content.',
    literalPolicy: 'An embedded bracket inside a standalone code fence stays in the code. Close the enclosing description bracket on its own row.',
    reference: `${guide}#prose-in-stencils`,
  },
  actorStyles: {
    values: actorStyles,
    canonical: 'Set style.actorStyle on an Actor or on an applicable style rule.',
    source: 'Use skinparam actorStyle stickman, awesome or hollow. Business Actor keeps its slash and stick figure.',
    reference: 'docs/actor-silhouettes.md',
  },
  mixedViews: {
    field: 'mixedView',
    value: true,
    families: ['class', 'object'],
    directives: ['allowmixing', 'allow_mixing'],
    source: 'Mix classified elements and structural stencils. A flat State has a descriptive body and connections. Composite State behavior uses a State diagram.',
    reference: 'docs/mixed-structural-views.md',
  },
  viewConnections: {
    kind: 'view-connection',
    families: graphTypes.filter(family => notation[family].edges.includes('view-connection')),
    builder: 'viewConnect(from,to,options)',
    fields: ['endNotation', 'navigation', 'interfaces', 'sourceRole', 'targetRole', 'sourceEndLabels', 'targetEndLabels',
      'label', 'labelDirection', 'layout', 'style', 'fromEntry', 'toEntry'],
    semantics: 'A visual connection uses measured endpoints without creating a semantic relationship, owned Port or operation.',
    source: 'A link involving an opaque stencil or visual boundary port uses explicit visual endpoints. Typed dependencies retain their assigned kind.',
    gaps: ['Full native layout equivalence'],
    reference: linkSection,
  },
  relationshipKeywordCaptions: {
    canonical: 'Edge.showKindLabel controls the conventional relationship keyword independently of label.',
    source: 'A dotted recognized include or extend between Use Cases can select the typed relation. The authored caption still supplies its own text and origin.',
    reference: linkSection,
  },
} as const;
