import { mixedStateKinds } from './mixed-views.js';
import { outsideGraphNoteBodies, closesGraphNote, graphNoteOpening, readGraphNote } from './text-graph-notes.js';
import { sourceCatalogCommand } from './text-catalog-statements.js';
import { lateralHint, structuralSheetDirection } from './text-sheet-direction.js';
import { outsidePageStyleBlocks, TextPageStyles } from './text-page-style.js';
import { separateWrittenInheritance } from './text-inheritance-grouping.js';
import { readClassifierClauses, type ClassifierClause } from './text-classifier-clauses.js';
import { genericRealizationEndpoint, interfaceRealizationClient } from './realizations.js';
import { outsideDocumentAnnotations, TextDocumentAnnotations } from './text-document-annotations.js';
import { TextMainframe } from './text-mainframe.js';
import type { TextPageBorderSettings } from './text-page-border.js';
import { TextExportSizing } from './text-export-size.js';
import { lowerLegacyImplementationPlacement } from './implementation-policy.js';
import { readUmlEditionDeclaration } from './text-uml-edition.js';
import { withSourceContext, type Diagnostic, type SourceLocation } from './diagnostics.js';
import type { DiagramEdge, DiagramNode, Direction, GraphDiagram, GraphType, Hyperlink, LayoutGroup, NodeKind, ViewOptions, ViewSelector } from './model.js';
import { descriptionShapeDefinitions } from './description-shapes.js';
import { classifierNotationDefinitions, classifierNotations, type ClassifierNotation } from './classifier-notations.js';
import { classifierVisibility, classifierVisibilityPrefix, opensClassifierMembers, reorderIndexedLocations, sequenceArrowToken, sourceIdentity, type SourceMap, type TextCompilation } from './text-source.js';
import { memberViewFamilyHint, readMemberView, type LocatedViewRule } from './text-member-views.js';
import { readDeclarationTags } from './text-view-tags.js';
import { matchesNodeViewRule } from './view-selectors.js';
import { finishGraphViews, readWholeElementView, selectsWholeElementView, structuralNamePath } from './text-element-views.js';
import { lowerClassMember, lowerExplicitMember, lowerLinkedClassMember, lowerMarkedMember, readMemberPresentation } from './text-class-members.js';
import { lowerMemberCompartments, readMemberSeparator, type LocatedMemberSeparator } from './text-member-compartments.js';
import { readQuotedTextTemplate, readTextTemplateLabels } from './text-template-labels.js';
import { memberSelectorOwner, selectedMember } from './members.js';
import {
  classArrowStart, classRelationship, descriptionRelationship, graphicalRelationship, isDescriptionArrow, lateTildeOffset, packageRelationship, plainClassArrow,
} from './text-class-edges.js';
import { readGraphArrowOptions } from './text-graph-arrow-options.js';
import { clearInlineGraphArrowGradients } from './text-graph-arrow-gradients.js';
import { readRelationshipCaption } from './text-relationship-caption.js';
import { anonymousInterfaceRefusal, readAnonymousInterface } from './text-anonymous-interface.js';
import { readAssociationTuple } from './text-association-tuples.js';
import { readRelationshipPaint } from './text-relationship-paint.js';
import { readLinkStyleClasses, type LinkClassIssue, type LinkStyleClasses } from './text-link-style-classes.js';
import { lowerLinkStyleSnapshots } from './text-link-style-snapshots.js';
import { assignStructuralEndCaption, endCaptionPattern, mapStructuralDisplay, readStructuralEndCaption, type StructuralEndCaption } from './text-structural-ends.js';
import { packageShapeLabel } from './text-package-shape-label.js';
import { applyComponentStyle, readComponentStyle, type ComponentStyleRule } from './text-component-style.js';
import { boxedClassifierKinds, containerKinds, isBoundaryPortOwner, isStateFrame, umlPortOwners } from './registry.js';
import { isBusinessUseCaseEndpoint, readUseCaseDeclaration, useCaseCaption, useCaseDescriptionShape, useCaseEndpoint, useCaseEndpointKind, useCaseRelation } from './text-use-case.js';
import { anonymousStateVertex, applyStateDisplayDeclarations, namedStateMarker, orderStateNodes, qualifiedStateHistory, stateDisplayMarker, stateTransition,
  stateTransitionAdornments, useNamedStateHistory, type QualifiedStateHistory, type StateDisplayDeclaration } from './text-state.js';
import { applySourceClassifierPaint, applySourceStatePaint, compactNodePaintTokens } from './text-state-paint.js';
import { timingRectangleContext } from './text-timing.js';
import { readJsonBody, readJsonHeader } from './text-json-data.js';
import { readMapBody, readMapHeader } from './text-object-maps.js';
import { mapInlineDisplay, mapInlineDisplayOrigins, matchDisplaySyntax, readInlineDisplay, type InlineDisplay } from './text-display.js';
import { applyClassifierLabels, readClassifierLabels, type ClassifierLabels } from './text-classifier-labels.js';
import { compactDirectionPrefix, malformedQualifierOffset, qualifiedArrow, qualifierCaptionPattern, structuralArrowWithDirection } from './text-qualified-association.js';
import { sequenceGroupOpener } from './text-sequence-group-labels.js';
import { isSequenceArrowToken, isSequenceConversationLine } from './text-sequence.js';
import { isPortDeclaration, portSourceName, readPortDeclaration } from './text-ports.js';
import { namespaceSyntax, readNamespaceSeparator, type NamespaceSyntax } from './text-namespace-separators.js';
import { hyperlinkIssue, padHyperlinkClause, readDeclarationHyperlink, readMemberHyperlink, readSourceHyperlink, readSourceUrlDirective, sourceHyperlinkOpening } from './text-hyperlinks.js';

const identifier = '[A-Za-z_][A-Za-z0-9_-]*';
const relationshipName = `-?${identifier}`;
const declarationName = `-*${identifier}`;
const namespacePrefix = /^namespace(?:\s+|$)/i;
const namespaceLayoutPragma = /^!pragma\s+useIntermediatePackages(?:\s+(.*))?$/;
const namespaceLayoutCommand = new RegExp(namespaceLayoutPragma.source, 'i');
const classifierNamespacePrefix = new RegExp(String.raw`^${classifierVisibilityPrefix}(?:abstract(?:\s+class)?|class|interface|enum|datatype)\s+`, 'i');
const bracketName = '\\[([^\\[\\]]+)\\]';
const bracketComponentHead = new RegExp(`^(?:component\\s+)?${bracketName}(?:\\s+as\\s+(${identifier}))?`, 'id');
const defaultNamespace = namespaceSyntax('.', relationshipName);
const qualifiedNamespaceEndpoint = defaultNamespace.endpoint;
const qualifiedNamespaceToken = defaultNamespace.token;
const qualifiedNamespaceInStatement = defaultNamespace.inStatement;
const simpleEndpoint = `${relationshipName}(?:::[\\w-]+)?`;
const rowOwner = String.raw`${identifier}(?:\.${identifier})*`;
const rowKey = String.raw`[\p{L}\p{M}\p{N}_.-]+`;
const rowEndpoint = `${rowOwner}::${rowKey}`;
const dataEndpoint = new RegExp(`^(${rowOwner})::(${rowKey})$`, 'u');
const quotedEndpoint = String.raw`"(?:[^"\\]|\\.)*"`;
const quotedRowOwner = new RegExp(`^${rowOwner}$`, 'u');
const rowLinkStart = new RegExp(String.raw`^(${rowOwner}|"(?:[^"\\]|\\.)*")::(${rowKey})?`, 'u');
const rowLinkArrow = new RegExp(String.raw`\s(${plainClassArrow})\s`, 'u');
const endpoint = `(?:${simpleEndpoint}|\\[[^\\[\\]]+\\]|${useCaseEndpoint})`;
const circleInterface = new RegExp(`^\\(\\)\\s+(?:"((?:[^"\\\\]|\\\\.)+)"(?:\\s+as\\s+(${identifier}))?|(${identifier}))$`, 'id');
const deploymentDeclaration = new RegExp(`^(node|artifact)\\s+(?:"((?:[^"\\\\]|\\\\.)+)"(?:\\s+as\\s+(${identifier}))?|(${identifier}))(?:\\s*<<([^<>]+)>>)?(?:\\s*\\{\\s*(.*))?$`, 'id');
const structuralStencilNames = ['file', 'folder', 'action', 'cloud', 'hexagon', 'process', 'stack', 'storage'] as const;
const sharedPeopleStencilNames = ['boundary', 'collections', 'control', 'entity'] as const;
const sequenceStencilNames = ['database', 'queue', ...sharedPeopleStencilNames] as const;
const boxStencilNames = ['rectangle', 'frame', 'card', 'agent', 'label', 'person', ...sequenceStencilNames, ...structuralStencilNames] as const;
type BoxStencilName = typeof boxStencilNames[number];
const boxStencils: ReadonlySet<string> = new Set(boxStencilNames);
function boxStencilName(name: string | undefined): BoxStencilName | undefined {
  return name && boxStencils.has(name) ? name as BoxStencilName : undefined;
}
const extraClassifierNames = classifierNotations.filter(notation => notation !== 'entity');
const elementNames = ['class', 'object', 'package', 'interface', 'circle', 'diamond', 'enum', 'datatype', 'component', 'artifact', 'state',
  ...boxStencilNames, ...extraClassifierNames].join('|');
const sourceClassifierNotation = (name: string | undefined): ClassifierNotation | undefined =>
  name && Object.hasOwn(classifierNotationDefinitions, name) ? name as ClassifierNotation : undefined;
const flexibleNotations = new Set<ClassifierNotation>(['annotation', 'record', 'dataclass']);
const lockedNotation = (name: ClassifierNotation | undefined) => name !== undefined && !flexibleNotations.has(name);
// Keep all regex match spans relative to the authored statement, including
// a prefix separated from the keyword by spaces. The abstract shorthand
// shares the Class factory while retaining its own keyword span.
const abstractClassModifier = String.raw`(abstract\s+(?=class\s))?`;
const declarationStart = classifierVisibilityPrefix + abstractClassModifier;
const declarationKeywords = elementNames + '|abstract';
const declarationKeyword = (word: string | undefined): string | undefined => word === 'abstract' ? 'class' : word;
const declarationHead = new RegExp(`^${declarationStart}(${declarationKeywords})\\b`, 'i');
function structuralNamePatterns(name: string) {
  return {
    bareElement: new RegExp(`^${declarationStart}(${declarationKeywords})\\s+(${name})`, 'id'),
    aliasedElement: new RegExp(`^${declarationStart}(${declarationKeywords})\\s+"((?:[^"\\\\]|\\\\.)*)"\\s+as\\s+(${name})`, 'id'),
    reverseAliasedElement: new RegExp(`^${declarationStart}(${declarationKeywords})\\s+(${name})\\s+as\\s+"((?:[^"\\\\]|\\\\.)*)"`, 'id'),
    unquotedComponentAlias: new RegExp(`^${declarationStart}(component)\\s+(${name})\\s+as\\s+(${name})`, 'id'),
  };
}
const ordinaryNames = structuralNamePatterns(declarationName);
const literalNames = structuralNamePatterns(String.raw`${declarationName}(?:\.${declarationName})*`);
const literalColonNames = structuralNamePatterns(`${declarationName}(?:::${declarationName})*`);
const literalDotColonNames = structuralNamePatterns(String.raw`${declarationName}(?:(?:\.|::)${declarationName})*`);
const quotedElement = new RegExp(`^${declarationStart}(${declarationKeywords})\\s+"((?:[^"\\\\]|\\\\.)*)"`, 'id');
const descriptionOpening = /^(?:node|usecase\/?|actor\/?|rectangle)\s|^(?:\[|\(|:[^:])/i;

/** PlantUML Component, “Components” and “Individual colors”. Read
 * stereotype groups after the optional alias. A bracketed endpoint
 * followed by an arrow remains available to the relationship reader.
 * https://plantuml.com/component-diagram */
function readBracketComponent(value: string) {
  const head = bracketComponentHead.exec(value);
  if (!head) return;
  const labels = readClassifierLabels(value, head[0].length, true);
  if (labels.issue) return { issue: labels.issue };
  const rest = value.slice(labels.end).trimStart();
  if (rest && !rest.startsWith('{')) return;
  const alias = head[2];
  return { label: head[1]!, alias, nameColumn: head.indices![2]?.[0] ?? head.indices![1]![0] - 1,
    tail: rest ? rest.slice(1).trimStart() : undefined, labels };
}
const memberStatement = new RegExp(`^(${identifier})\\s*:\\s*(.+)$`, 'd');
const qualifiedMemberStatement = new RegExp(String.raw`^(${qualifiedNamespaceEndpoint})\s+:\s*(\S.*)$`, 'du');
const stateDescriptionCommand = /^(hide|show)\s+empty\s+description\b/i;
// A simple color can touch the caption colon. Fix the semicolon
// token's end before reading the caption so its property colons
// cannot turn into caption delimiters during regex backtracking.
const relationshipPaintTail = String.raw`(?=(?<paint>#(?:(?:line|text|back|header):\S*|[a-zA-Z0-9]+(?=[:\s]|$)|\S*)))\k<paint>`;
const relationshipCaptionTail = String.raw`(?:\s*:\s*(?<label>.*)|(?<=:)\s+.*)?$`;
const relationshipTail = String.raw`(?:\s+${relationshipPaintTail})?${relationshipCaptionTail}`;

const compactDottedSource = String.raw`${relationshipName}(?:\.${identifier})*`;
const compactDottedTarget = String.raw`${identifier}(?:\.${identifier})*`;
// PlantUML Class “Relations between classes”. Without another shaft,
// a complete dotted row splits at the last dot its source can own.
// Whitespace can instead mark a dotted shaft before a qualified target.
// A spaced member colon preserves the complete qualified receiver.
// https://plantuml.com/class-diagram#9dd2a6eca0c2a0e7
const compactDottedRelationship = new RegExp(
  String.raw`^(?<left>${compactDottedSource})\s*(?<arrow>\.+)\s*(?<right>${compactDottedTarget})(?:\s*${relationshipPaintTail})?${relationshipCaptionTail}`, 'du',
);
const dashDottedPath = new RegExp(String.raw`^-${identifier}(?:\.-?${identifier})+$`, 'u');
export function isCompleteDashDottedPath(value: string): boolean {
  return value.startsWith('-') && !value.includes('-.') && dashDottedPath.test(value);
}
function compactDottedConnection(value: string): RegExpExecArray | null {
  if (!value.includes('.') || qualifiedMemberStatement.test(value)) return null;
  return compactDottedRelationship.exec(value);
}
const relationshipArrow = `(?:${plainClassArrow}|${qualifiedArrow})`;
const relationship = new RegExp(`^(?<left>${endpoint})\\s+(?<arrow>${relationshipArrow})\\s+(?<right>${endpoint})${relationshipTail}`, 'd');
const extendedEndpoint = `(?:${rowEndpoint}|${qualifiedNamespaceEndpoint}|${portSourceName}|${endpoint})`;
const extendedRelationship = new RegExp(
  `^(?<left>${extendedEndpoint})\\s+(?<arrow>${relationshipArrow})\\s+(?<right>${extendedEndpoint})${relationshipTail}`, 'du',
);
// PlantUML State “History [[H], [H*]]” appends the marker directly
// to a State name. Keep it inside the endpoint span for diagnostics.
// https://plantuml.com/state-diagram
const stateHistoryEnd = String.raw`(?:(?:${extendedEndpoint})\[H\*?\]|${extendedEndpoint})`;
// A target decoration needs a following operand separated by whitespace.
const stateArrowPaint = String.raw`\[[^\[\]]*\]`;
const stateShaft = `-+(?:(?:[a-z]+(?:${stateArrowPaint})?|${stateArrowPaint}[a-z]+)-+|${stateArrowPaint}-*)?>`;
const stateDecoratedShaft = `(?:x${stateShaft}(?:o(?=\\s))?|${stateShaft}o(?=\\s))`;
const stateRelationship = new RegExp(
  `^(?<left>${stateHistoryEnd})\\s*(?<arrow>${stateDecoratedShaft}|${relationshipArrow})\\s*(?<right>${stateHistoryEnd})${relationshipTail}`, 'diu',
);
const bareQualifiedEndpoint = `(?:${qualifiedNamespaceEndpoint}|${identifier})`;
// PlantUML Class “Changing arrows orientation” admits direction words
// and abbreviations. The compact reader can consume a prefix where a
// headless shaft touches a bare target. Keep the two physical spans.
// https://plantuml.com/class-diagram
const compactTerminalRelationship = new RegExp(
  String.raw`^(?<left>${bareQualifiedEndpoint})\s+(?<arrow>${classArrowStart})(?<terminalDirection>${compactDirectionPrefix})(?<right>${bareQualifiedEndpoint})${relationshipTail}`, 'diu',
);
const leftEndpoint = `(?:${identifier}?(?:::[\\w-]+?)?|\\[[^\\[\\]]+\\]|${useCaseEndpoint})`;
const captionedRelationshipPattern = (left: string, right: string, preferRightEndpoint = false) =>
  `^(?<left>${left})\\s*(?:(?<leftCaption>${endCaptionPattern('left')})\\s*)?(?<arrow>${relationshipArrow})\\s*` +
  `(?:(?<rightCaption>${endCaptionPattern('right')})\\s*)${preferRightEndpoint ? '??' : '?'}` +
  `(?<right>${right})${relationshipTail}`;
const captionedRelationship = new RegExp(captionedRelationshipPattern(leftEndpoint, endpoint), 'd');
const descriptionCaptionedRelationship = new RegExp(captionedRelationshipPattern(
  `(?:${qualifiedNamespaceEndpoint}|${quotedEndpoint}|${leftEndpoint})`,
  `(?:${qualifiedNamespaceEndpoint}|${quotedEndpoint}|${relationshipName}|\\[[^\\[\\]]+\\]|${useCaseEndpoint})`,
  true,
), 'du');
const rowCaptionedRelationship = new RegExp(
  captionedRelationshipPattern(`(?:${rowEndpoint}|${quotedEndpoint}|${leftEndpoint})`,
    `(?:${rowEndpoint}|${quotedEndpoint}|${endpoint})`), 'du',
);
const qualifiedRelationshipPattern = (end: string) =>
  `^(?<left>${end})\\s+(?:(?<leftQualifier>${qualifierCaptionPattern})\\s+)?` +
  `(?:(?<leftCaption>${endCaptionPattern('left')})\\s*)?(?<arrow>${qualifiedArrow})\\s+` +
  `(?:(?<rightCaption>${endCaptionPattern('right')})\\s*)?(?:(?<rightQualifier>${qualifierCaptionPattern})\\s+)?` +
  `(?<right>${end})${relationshipTail}`;
// PlantUML Class “Relations between classes” uses the same node
// identity for an explicit classifier and an inferred endpoint. A
// leading dash is source spelling and is excluded from the ASCII ID.
// Match the name lazily at the left so an adjacent shaft keeps its dash.
// https://plantuml.com/class-diagram#9dd2a6eca0c2a0e7
const markedLeft = String.raw`\.?${relationshipName}?(?:\.${relationshipName}?)*`;
const markedRight = String.raw`\.?${relationshipName}(?:\.${relationshipName})*`;
const markedRelationship = new RegExp(
  String.raw`^(?<left>${markedLeft})\s*(?<arrow>${plainClassArrow})\s*(?<right>${markedRight})${relationshipTail}`, 'diu',
);
const markedQuotedRelationship = new RegExp(captionedRelationshipPattern(
  `(?:${quotedEndpoint}|${markedLeft})`, `(?:${quotedEndpoint}|${markedRight})`,
), 'du');
const markedName = /(?:^|\.)-[A-Za-z_]/;
function leadingDashRelationship(value: string): RegExpExecArray | null {
  if (!/-[A-Za-z_]/.test(value) || value.includes('.-') && isCompleteDashDottedPath(value)) return null;
  const tokens = (value.includes('"') ? markedQuotedRelationship.exec(value) : null) ?? markedRelationship.exec(value);
  if (!tokens?.groups || /^\.+$/.test(tokens.groups.arrow!)) return null;
  const names = [tokens.groups.left!, tokens.groups.right!];
  return names.every(name => name.startsWith('"') || !name.includes('.-')) &&
    names.some(name => markedName.test(sourceIdentity(name))) ? tokens : null;
}
export function isImplicitDashRelationship(value: string): boolean {
  if (!value.startsWith('-')) return false;
  const tokens = leadingDashRelationship(value);
  return Boolean(tokens?.groups && isSequenceArrowToken(tokens.groups.arrow!));
}

const qualifiedRelationship = new RegExp(qualifiedRelationshipPattern(simpleEndpoint), 'id');
const qualifiedRowRelationship = new RegExp(
  qualifiedRelationshipPattern(`(?:${rowEndpoint}|${quotedEndpoint}|${simpleEndpoint})`), 'idu');
const possibleArrowOptions = new RegExp('^' + endpoint + '\\s+' + classArrowStart + '(\\[)', 'd');
const malformedClassArrow = new RegExp('^' + endpoint + String.raw`\s+([-.*o#x+{}^<>|]+)(?=\s)`, 'd');
const malformedInterfaceArrow = new RegExp('^' + endpoint + String.raw`\s+([-.~=0()<>|*o#x+{}^@]+)(?=\s)`, 'd');
const incompleteHalfHead = new RegExp('^' + endpoint + String.raw`\s+[-.=~]+[/\\]\s+(.+)$`, 'd');
const decoratedQualifierArrow = new RegExp('^' + simpleEndpoint + '\\s+' + qualifierCaptionPattern +
  '\\s+(' + classArrowStart + '\\[)', 'd');
const misplacedLinkClass = new RegExp('^' + endpoint + '\\s+' + plainClassArrow + '\\s+(?=<<)');
const qualifierOpening = new RegExp(`^${simpleEndpoint}\\s+(?:${qualifiedArrow}\\s+)?(\\[)`, 'id');
const implicitSequenceLinkEnd = new RegExp(`^${identifier}\\s*(?:${sequenceArrowToken})\\s*\\[\\[`);
const sequencePaintOption = String.raw`\[(?:#[\da-z]+|dashed|dotted|hidden|bold)(?=[,\]])[^\[\]]*\]`;
const sequenceOptionBeforeShaft = new RegExp(String.raw`^${identifier}\s+${sequencePaintOption}-+[>/\\]`, 'i');
const sequenceOptionAfterSpacedShaft = new RegExp(String.raw`^${identifier}\s+-+\s+${sequencePaintOption}`, 'i');
const hasQualifiers = (fields: RegExpExecArray['groups']): boolean =>
  fields?.leftQualifier !== undefined || fields?.rightQualifier !== undefined;

interface ConfiguredNamespaceConnection {
  syntax: NamespaceSyntax;
  relationship: RegExp;
}

function configuredNamespaceConnection(separator: string): ConfiguredNamespaceConnection {
  const syntax = namespaceSyntax(separator, relationshipName);
  const end = `(?:${syntax.endpoint}|${extendedEndpoint})`;
  const pattern = String.raw`^(?<left>${end})\s+(?<arrow>${relationshipArrow})\s+(?<right>${end})${relationshipTail}`;
  return { syntax, relationship: new RegExp(pattern, 'du') };
}

function structuralRelationship(
  value: string, extendedNames = false, configured?: ConfiguredNamespaceConnection, stateSource = false,
): RegExpExecArray | null {
  if (stateSource && /\[h\*?\]|x-|>o/i.test(value)) {
    const state = stateRelationship.exec(value);
    if (state) {
      const { left, arrow, right } = state.groups!;
      const adjacentTarget = arrow!.endsWith('>') && /^o/i.test(right!) && state.indices!.groups!.arrow![1] === state.indices!.groups!.right![0];
      if (adjacentTarget || stateTransitionAdornments(arrow!) || qualifiedStateHistory(left!) || qualifiedStateHistory(right!)) return state;
    }
  }
  const scoped = configured?.relationship.exec(value);
  if (scoped?.groups && [scoped.groups.left!, scoped.groups.right!].some(end => configured!.syntax.token.test(end))) return scoped;
  const hasRowToken = extendedNames && value.includes('::');
  if (hasRowToken) {
    const qualified = value.includes('[') ? qualifiedRowRelationship.exec(value) : null;
    if (hasQualifiers(qualified?.groups)) return qualified;
    const rowLink = extendedRelationship.exec(value);
    if (rowLink?.groups && [rowLink.groups.left, rowLink.groups.right].some(name => dataEndpoint.test(name!))) return rowLink;
    if (value.includes('"')) {
      const captionedRow = rowCaptionedRelationship.exec(value);
      if (captionedRow?.groups && (captionedRow.groups.leftCaption || captionedRow.groups.rightCaption ||
        [captionedRow.groups.left, captionedRow.groups.right].some(name => name?.startsWith('"') && name.includes('::')))) return captionedRow;
    }
  }
  const plain = relationship.exec(value);
  // A right-hand ::key also matches the generic caption colon. Let the
  // decoration reader first try a whole key followed by a URL or style.
  const right = plain?.indices?.groups?.right;
  if (hasRowToken && plain?.groups?.label?.startsWith(':') && right) {
    const token = rowLinkStart.exec(value.slice(right[0]));
    if (token?.[2] && /^\s+(?:\[\[|<<)/.test(value.slice(right[0] + token[0].length))) return null;
  }
  if (plain) return plain;
  if (extendedNames && value.includes('"')) {
    const quoted = rowCaptionedRelationship.exec(value);
    if (quoted?.groups && [quoted.groups.left, quoted.groups.right].some(name => name?.startsWith('"'))) return quoted;
  }
  const qualified = value.includes('[') ? qualifiedRelationship.exec(value) : null;
  if (hasQualifiers(qualified?.groups)) return qualified;
  const captioned = value.includes('"') ? captionedRelationship.exec(value) : null;
  if (captioned?.groups?.leftCaption || captioned?.groups?.rightCaption) return captioned;
  return (extendedNames ? extendedRelationship.exec(value) : null) ?? leadingDashRelationship(value) ??
    (!stateSource && !configured ? compactDottedConnection(value) : null);
}

interface StructuralConnection {
  tokens: RegExpExecArray;
  classes?: LinkStyleClasses;
  issue?: LinkClassIssue;
}

/** Class groups belong after the second endpoint and any URL. A group
 * inside a caption is display text. Padding keeps later caption and
 * endpoint spans at their physical columns.
 * https://plantuml.com/style-evolution
 * https://plantuml.com/class-diagram#4a705b44651caa59 */
function readStructuralConnection(
  value: string, extendedNames = false, configured?: ConfiguredNamespaceConnection, stateSource = false,
): StructuralConnection | undefined {
  const ordinary = structuralRelationship(value, extendedNames, configured, stateSource);
  if (ordinary) return { tokens: ordinary };
  if (!value.includes('<<')) return;
  for (const { index } of value.matchAll(/<<+/g)) {
    const head = structuralRelationship(value.slice(0, index).trimEnd(), extendedNames, configured, stateSource);
    if (!head || head.groups?.label !== undefined) continue;
    const classes = readLinkStyleClasses(value, index);
    if ('message' in classes) return { tokens: head, issue: classes };
    const padded = padHyperlinkClause(value, classes.start, classes.end);
    const tokens = structuralRelationship(padded, extendedNames, configured, stateSource);
    if (tokens && (tokens.indices!.groups!.paint?.[0] ?? -1) <= classes.start) return { tokens, classes };
    return { tokens: head, issue: {
      message: 'Unexpected option after relationship style groups.',
      hint: 'Put paint and [[URL]] before <<style>>, then write : caption.',
      offset: classes.end,
    } };
  }
}

function relationshipLinkPrefix(
  value: string, extendedNames = false, configured?: ConfiguredNamespaceConnection, stateSource = false,
) {
  if (!value.includes('[[')) return;
  const opening = sourceHyperlinkOpening(value, true);
  if (opening === undefined) return;
  const prefix = structuralRelationship(value.slice(0, opening).trimEnd(), extendedNames, configured, stateSource);
  if (prefix && prefix.groups?.label === undefined) return { opening, prefix };
}

function elementLinkOpening(value: string): number | undefined {
  if (value.includes('[[') && (declarationHead.test(value) || descriptionOpening.test(value)))
    return sourceHyperlinkOpening(value);
}

function structuralDeclaration(value: string, linked = false, literalDots = false, literalColons = false,
  clauseSeparator: string | false = '.') {
  if (/^[+#~\-]/.test(value) && classifierVisibility(value) === undefined) return;
  const { bareElement, aliasedElement, reverseAliasedElement, unquotedComponentAlias } = literalColons
    ? literalDots ? literalDotColonNames : literalColonNames
    : literalDots ? literalNames : ordinaryNames;
  const named = matchDisplaySyntax(aliasedElement, value) ?? (linked ? unquotedComponentAlias.exec(value) : null);
  const reverse = linked ? matchDisplaySyntax(reverseAliasedElement, value) : null;
  const quoted = linked && !named && !reverse ? matchDisplaySyntax(quotedElement, value) : null;
  const match = named ?? reverse ?? quoted ?? bareElement.exec(value);
  if (!match) return;
  const word = match[2]!.toLowerCase();
  const kind = declarationKeyword(word)!;
  const nameSlot = named ? 4 : 3;
  const labelSlot = reverse ? 4 : named || quoted ? 3 : undefined;
  const rawDisplay = labelSlot === undefined ? undefined : match[labelSlot];
  const labelColumn = labelSlot === undefined ? undefined : match.indices![labelSlot]?.[0];
  const classifier = ['class', 'interface', 'enum', 'datatype'].includes(kind) || sourceClassifierNotation(kind);
  if (!classifier && !quoted && match[nameSlot]!.startsWith('-')) return;
  const quotedTemplate = classifier && (named || reverse) && rawDisplay !== undefined && labelColumn !== undefined
    ? readQuotedTextTemplate(rawDisplay, labelColumn) : undefined;
  if (quotedTemplate && 'issue' in quotedTemplate) return { issue: quotedTemplate.issue };
  const suffixTemplate = readTextTemplateLabels(value, match[0].length);
  if (suffixTemplate && 'issue' in suffixTemplate) return { issue: suffixTemplate.issue };
  if (quotedTemplate && suffixTemplate) return { issue: {
    offset: suffixTemplate.open, message: 'A declaration has two template parameter lists.',
    hint: 'Keep the signature in the display name or after the alias.',
  } };
  const template = suffixTemplate ?? quotedTemplate?.template;
  if (template && !classifier)
    return { issue: { offset: template.open, message: 'Template parameter boxes require a classifier.',
      hint: 'Use class or interface for the parameterized declaration.', unsupported: true } };
  const annotationsEnd = suffixTemplate?.end ?? match[0].length;
  const metadata = readDeclarationTags(value, annotationsEnd);
  if (metadata.issue) return { issue: metadata.issue };
  // Deployment and Sequence share these stencil words. Recognize a
  // stereotype during family detection so it cannot hide a declaration
  // from the Description reader. Entity keeps its Class member grammar.
  // PlantUML Deployment “Appendix: Test of stereotype with style on all element”.
  // https://plantuml.com/deployment-diagram
  const stencil = isSequenceStencil(boxStencilName(kind));
  const labels = stencil || sourceClassifierNotation(kind) || ['class', 'object', 'interface', 'enum', 'datatype', 'diamond', 'state', 'package', 'component'].includes(kind)
    ? readClassifierLabels(metadata.text, annotationsEnd, kind === 'object' || kind === 'package' || kind === 'component' || stencil && kind !== 'entity') : undefined;
  if (labels?.issue) return { issue: labels.issue };
  const end = labels?.end ?? annotationsEnd;
  const ignoredDiamondPaint = kind === 'diamond' ? /^\s*#\S+(?:\s+##\S+)?/.exec(metadata.text.slice(end))?.[0] : undefined;
  const clauses = readClassifierClauses(metadata.text, end + (ignoredDiamondPaint?.length ?? 0), clauseSeparator);
  if ('issue' in clauses) return { issue: clauses.issue };
  if (clauses.targets.length && !classifier && kind !== 'diamond' && kind !== 'circle') return { issue: {
    offset: clauses.targets[0]!.clauseAt, message: 'This declaration cannot author an extends or implements clause.',
    hint: 'Use a classifier declaration or connect the intended elements with their explicit relationship.',
  } };
  const statePaint = kind === 'state' ? compactNodePaintTokens(metadata.text, clauses.end) : undefined;
  const classifierPaint = classifier || kind === 'object' || kind === 'package'
    ? compactNodePaintTokens(metadata.text, clauses.end) : undefined;
  const suffixOffset = statePaint?.end ?? classifierPaint?.end ?? clauses.end;
  let suffix = metadata.text.slice(suffixOffset);
  let stateRow: { text: string; offset: number; colon: number } | undefined;
  if (kind === 'state' && suffix.startsWith(':')) {
    const text = value.slice(suffixOffset + 1).trimStart();
    stateRow = { text, offset: value.length - text.length, colon: suffixOffset };
    suffix = '';
  }
  const unquotedAlias = linked && !named && !reverse && !quoted ? /^as\s+\S/.exec(suffix) : null;
  if (unquotedAlias) return { issue: {
    offset: value.length - suffix.length + unquotedAlias[0].length - 1,
    message: 'This declaration needs one quoted display name.',
    hint: 'Quote either the display name or the name in the reverse alias form.',
  } };
  if (suffix && suffix[0] !== '{') {
    if (statePaint) return { issue: { offset: suffixOffset, message: `Unexpected text "${suffix}".`,
      hint: 'Keep one background and optional compact border before the State body.' } };
    if (classifierPaint) return { issue: { offset: suffixOffset, message: `Unexpected text "${suffix}".`,
      hint: 'Keep one inline paint and optional compact border before the classifier body.' } };
    if (labels?.groups.length || labels?.spot) return { issue: { offset: value.length - suffix.length, message: 'Unexpected text after the stereotype group.' } };
    return;
  }
  const rawLabel = quotedTemplate?.heading ?? rawDisplay;
  const decoded = rawLabel?.replace(/\\(["\\])/g, '$1');
  const label = quotedTemplate ? decoded?.trim() : decoded;
  if (linked && label === '') return { issue: {
    offset: match.indices![labelSlot!]![0] - 1,
    message: 'Element names cannot be empty.',
    hint: 'Use a nonempty display name.',
  } };
  return {
    kind, id: quoted ? label! : match[nameSlot]!, nameColumn: match.indices![nameSlot]![0], quotedIdentity: Boolean(quoted),
    abstract: match[1] !== undefined || word === 'abstract', tail: suffix ? suffix.slice(1).trimStart() : undefined,
    label, rawLabel, labelColumn, trimHeading: Boolean(quotedTemplate), labels, tags: metadata.tags, template, clauses: clauses.targets, ignoredDiamondPaint, statePaint, stateRow, classifierPaint,
  };
}

function usesDescriptionDeclaration(lines: readonly string[], names: readonly string[], flat = false): boolean {
  let members = false;
  return lines.some(raw => {
    const value = raw.trim();
    if (members) {
      if (value === '}') members = false;
      return false;
    }
    members = opensClassifierMembers(value);
    const link = elementLinkOpening(value);
    const prefix = link === undefined ? value : value.slice(0, link).trimEnd();
    const kind = declarationKeyword(declarationHead.exec(prefix)?.[2]?.toLowerCase());
    if (kind === undefined) return names.includes('node') && deploymentDeclaration.exec(prefix)?.[1]?.toLowerCase() === 'node';
    if (!names.includes(kind)) return false;
    const declaration = structuralDeclaration(prefix, true);
    return declaration !== undefined && !declaration.issue && (!flat || declaration.tail === undefined);
  });
}

function possibleDescriptionLink(value: string) {
  // A caption following a quoted target can contain a complete actor
  // delimiter. Read the target first so caption text cannot select the
  // Use Case reader. PlantUML Use Case, “Actors” and “Links”.
  // https://plantuml.com/use-case-diagram
  const written = value.includes('"') && value.includes('::') ? descriptionCaptionedRelationship.exec(value)?.groups : undefined;
  if (written?.right?.startsWith('"') && written.label !== undefined) return written;
  const link = (readStructuralConnection(value)?.tokens ?? relationshipLinkPrefix(value)?.prefix)?.groups;
  if (link || !value.includes('"')) return link;
  // A quoted name also suits Sequence and Class. Require a written
  // Actor or Use Case delimiter before choosing the Description reader.
  const extended = (readStructuralConnection(value, true)?.tokens ?? relationshipLinkPrefix(value, true)?.prefix)?.groups;
  if (extended && [extended.left!, extended.right!].some(end => useCaseEndpointKind(end) !== undefined)) return extended;
}

function usesBusinessDescription(lines: readonly string[]): boolean {
  let members = false;
  return lines.some(raw => {
    const value = raw.trim();
    if (members) {
      if (value === '}') members = false;
      return false;
    }
    members = opensClassifierMembers(value);
    if (!value.includes('/')) return false;
    const opening = elementLinkOpening(value);
    const head = opening === undefined ? value : value.slice(0, opening).trimEnd();
    if (readUseCaseDeclaration(head)?.businessOffset !== undefined) return true;
    const link = possibleDescriptionLink(value);
    return link !== undefined && [link.left!, link.right!].some(isBusinessUseCaseEndpoint);
  });
}

const descriptionStencilCompanions = ['frame', 'card', 'agent', 'label', 'person', ...structuralStencilNames] as const;
const isStructuralStencil = (shape: DiagramNode['descriptionShape']) =>
  structuralStencilNames.some(name => name === shape);
const isSequenceStencil = (shape: DiagramNode['descriptionShape']) =>
  sequenceStencilNames.some(name => name === shape);

export type StructuralTextFamily = Extract<GraphType, 'class' | 'object' | 'package' | 'component' | 'deployment' | 'use-case' | 'state'>;

const structuralViewKinds = new Set<DiagramEdge['kind']>([
  'association', 'directed-association', 'aggregation', 'composition', 'generalization', 'connector', 'link',
]);
const oppositeDirection = { left: 'right', right: 'left', up: 'down', down: 'up' } as const;

function restoreWrittenViewEnds(edge: DiagramEdge, key: string, map: SourceMap): void {
  [edge.from, edge.to] = [edge.to, edge.from];
  [map[key + '.from'], map[key + '.to']] = [map[key + '.to']!, map[key + '.from']!];
  for (const [from, to] of [['fromEntry', 'toEntry'], ['fromMember', 'toMember']] as const) {
    const rows = [edge[from], edge[to]];
    const origins = [map[key + '.' + from], map[key + '.' + to]];
    for (const [index, field] of [to, from].entries()) {
      const originKey = key + '.' + field;
      const row = rows[index], origin = origins[index];
      if (row === undefined) delete edge[field];
      else edge[field] = row;
      if (origin === undefined) delete map[originKey];
      else map[originKey] = origin;
    }
  }
  if (edge.labelDirection) edge.labelDirection = edge.labelDirection === 'source' ? 'target' : 'source';
  const { sourceQualifierLabel, targetQualifierLabel } = edge;
  if (targetQualifierLabel === undefined) delete edge.sourceQualifierLabel;
  else edge.sourceQualifierLabel = targetQualifierLabel;
  if (sourceQualifierLabel === undefined) delete edge.targetQualifierLabel;
  else edge.targetQualifierLabel = sourceQualifierLabel;
  const qualifierOrigins = Object.entries(map).filter(([path]) => path.startsWith(key + '.sourceQualifierLabel') ||
    path.startsWith(key + '.targetQualifierLabel'));
  for (const [path] of qualifierOrigins) delete map[path];
  for (const [path, origin] of qualifierOrigins) {
    const tail = path.slice(key.length + 1);
    const side = tail.startsWith('source') ? 'target' : 'source';
    map[key + '.' + side + tail.slice(6)] = origin;
  }
}

function usesPackageScopeReader(lines: readonly string[]): boolean {
  let hasPackageBody = false;
  let hasInlinePackage = false;
  let hasDescription = false;
  let allDescriptionsHaveBodies = true;
  for (const raw of lines) {
    const value = raw.trim();
    if (isPortDeclaration(value) || /^allow_?mixing$/i.test(value)) return false;
    const opening = elementLinkOpening(value);
    const link = opening === undefined ? undefined : readDeclarationHyperlink(value, opening,
      column => ({ line: 1, column: column + 1 }));
    const statement = link && 'statement' in link ? link.statement : value;
    const deployed = deploymentDeclaration.exec(statement);
    if (deployed?.[1]?.toLowerCase() === 'node') return false;
    const declaration = structuralDeclaration(statement, true);
    if (declaration?.issue) continue;
    if (declaration?.kind === 'package') {
      hasPackageBody ||= declaration.tail !== undefined;
      hasInlinePackage ||= declaration.tail?.endsWith('}') === true;
    } else if (declaration?.kind === 'component' || declaration?.kind === 'artifact' || deployed) {
      hasDescription = true;
      allDescriptionsHaveBodies &&= (declaration?.tail ?? deployed?.[6]) !== undefined;
    } else if (boxStencilName(declaration?.kind)) {
      hasDescription = true;
      allDescriptionsHaveBodies &&= declaration?.tail !== undefined;
    } else if (readBracketComponent(statement) || readUseCaseDeclaration(statement)?.kind === 'usecase') {
      hasDescription = true;
      allDescriptionsHaveBodies = false;
    }
  }
  // PlantUML Deployment “Packages and nested elements” allows a typed
  // description declaration inside an ordinary multiline package. Compact
  // Package braces or a set of braced visual scopes select the scope reader.
  // Port declarations instead require the description reader's ownership.
  // https://plantuml.com/deployment-diagram
  return hasDescription && hasPackageBody && (hasInlinePackage || allDescriptionsHaveBodies);
}

const layoutGroupOpening = /^together\s*\{$/i;
const layoutGroupCommand = /^together(?:\s*\{|\s+[a-z_][\w-]*\s*\{|\s*$)/i;

export function structuralFamily(lines: readonly string[]): StructuralTextFamily | undefined {
  let object = false;
  let mapClauses = false;
  let hasJson = false;
  let hasJsonArray = false;
  const dataNames = new Set<string>();
  let packages = false;
  let packageScope = false;
  let namespaceScope = false;
  let namespaceLayoutDirective = false;
  let component = false;
  let deployment = false;
  let useCase = false;
  let actor = false;
  let keywordActor = false;
  let delimitedActor = false;
  let business = false;
  let circleDeclared = false;
  let boxStencilsUsed = false;
  let deploymentStencil = false;
  let flatBoxStencil = false;
  let bareRectanglesOnly = true;
  let participantStencil = false;
  let bracedParticipantStencil = false;
  let entityParticipant = false;
  let personDeclaration = false;
  let precedingParticipant = false;
  let standaloneNote = false;
  let noteBody = false;
  let interfaceOnly = false;
  let flatInterface = false;
  let interfaceBody = false;
  let body = false;
  let classArrow = false;
  let diamondDeclared = false;
  let sheetOrientation = false;
  let dottedLinks = false;
  let configured: ConfiguredNamespaceConnection | undefined;
  let memberView = false;
  let wholeView = false;
  let layoutGrouping = false;
  const mixing = hasCompactMixing(lines);
  const anonymousInterface = hasStructuralDirective(lines, value => {
    const stem = readAnonymousInterface(value);
    return stem !== undefined && !stem.viewSelector;
  });
  let sequenceContext: boolean | undefined;
  for (const raw of lines) {
    const value = raw.trim();
    if (namespaceLayoutCommand.test(value)) {
      namespaceLayoutDirective = true;
      continue;
    }
    if (body) {
      if (value === '}') body = false;
      continue;
    }
    if (noteBody) {
      if (closesGraphNote(value)) noteBody = false;
      continue;
    }
    if (layoutGroupCommand.test(value)) {
      layoutGrouping = true;
      continue;
    }
    const note = graphNoteOpening(value);
    if (note) {
      standaloneNote = true;
      noteBody = note === 'block';
      continue;
    }
    const stem = readAnonymousInterface(value);
    if (stem?.viewSelector) wholeView = true;
    if (stem) continue;
    if (structuralSheetDirection(value)) {
      sheetOrientation = true;
      continue;
    }
    const explicit = /^diagram\s+(\S+)/i.exec(value);
    if (explicit) {
      const name = explicit[1]?.toLowerCase();
      return name === 'object' || name === 'package' || name === 'component' || name === 'deployment' || name === 'use-case' || name === 'state' ? name : 'class';
    }
    const separator = readNamespaceSeparator(value);
    if (separator && !('issue' in separator)) {
      configured = separator.separator && separator.separator !== '.' ? configuredNamespaceConnection(separator.separator) : undefined;
      continue;
    }
    if (/^(?:diamond(?:\s|$)|<>)/i.test(value)) {
      diamondDeclared = true;
      continue;
    }
    if (namespacePrefix.test(value)) {
      namespaceScope = true;
      packages = true;
      packageScope = true;
      continue;
    }
    const viewFamily = memberViewFamilyHint(value);
    memberView ||= viewFamily === 'compartment';
    wholeView ||= viewFamily === undefined && selectsWholeElementView(value);
    const map = readMapHeader(value, { line: 1, column: 1 });
    if (map) {
      object = true;
      body = 'mapBody' in map && map.mapBody;
      mapClauses ||= 'clauses' in map && map.clauses.length > 0;
      continue;
    }
    const json = readJsonHeader(value, { line: 1, column: 1 });
    if (json) {
      hasJson = true;
      if (!('issue' in json)) {
        if (value[json.dataColumn] === '[') hasJsonArray = true;
        for (const segment of json.name.split('.')) dataNames.add(segment);
      }
      continue;
    }
    precedingParticipant ||= /^participant\s/i.test(value);
    const declaration = declarationHead.exec(value);
    const opening = elementLinkOpening(value);
    const declarationPrefix = opening === undefined ? value : value.slice(0, opening).trimEnd();
    const keyword = declarationKeyword(declaration?.[2]?.toLowerCase());
    if (classifierVisibility(value)) return 'class';
    const boxKeyword = boxStencilName(keyword);
    if (keyword && ['class', 'enum', 'datatype'].includes(keyword)) return 'class';
    if (sourceClassifierNotation(keyword) && keyword !== 'entity' && structuralDeclaration(declarationPrefix, true)) return 'class';
    // An implicit State declaration competes with structural visual
    // scopes. A preceding [*] or explicit State header already
    // selects its own grammar before this declaration is reached.
    if (keyword === 'state') return mixing || anonymousInterface || usesDescriptionDeclaration(lines, structuralStencilNames) ? 'class' : 'state';
    if (boxKeyword) {
      const stencil = structuralDeclaration(declarationPrefix, true);
      if (stencil && !stencil.issue) {
        // PlantUML Sequence “Declaring participant” and Deployment
        // “Declaring element” share these keywords. An explicit companion
        // selects the graphical form. Entity also has a classifier form.
        // https://plantuml.com/sequence-diagram
        // https://plantuml.com/deployment-diagram
        if (boxKeyword === 'entity') {
          // PlantUML Class “Declarative element” uses members to select
          // the classifier. A bare Entity can still be a Sequence head.
          // https://plantuml.com/class-diagram#96f154df2bc1cb46
          if (stencil.tail !== undefined) return 'class';
          entityParticipant = true;
          continue;
        }
        if (isSequenceStencil(boxKeyword) && (stencil.tail === undefined || stencil.tail.endsWith('}'))) {
          participantStencil = true;
          continue;
        }
        if (boxKeyword === 'person') {
          if (precedingParticipant) continue;
          personDeclaration = true;
        }
        boxStencilsUsed = true;
        bracedParticipantStencil ||= isSequenceStencil(boxKeyword) && stencil.tail !== undefined;
        deploymentStencil ||= boxKeyword !== 'rectangle' && !isSequenceStencil(boxKeyword);
        flatBoxStencil ||= stencil.tail === undefined;
        bareRectanglesOnly &&= boxKeyword === 'rectangle' && stencil.tail === undefined;
        continue;
      }
    }
    if (value.startsWith('()')) {
      interfaceOnly = true;
      continue;
    }
    if (deploymentDeclaration.test(declarationPrefix)) {
      deployment = true;
      continue;
    }
    const useCaseDeclaration = readUseCaseDeclaration(declarationPrefix);
    if (useCaseDeclaration?.kind === 'actor') {
      actor = true;
      keywordActor ||= useCaseDeclaration.keyword;
      delimitedActor ||= !useCaseDeclaration.keyword;
    }
    business ||= useCaseDeclaration?.businessOffset !== undefined;
    if (useCaseDeclaration?.kind === 'usecase') {
      useCase = true;
      continue;
    }
    if (keyword === 'circle') {
      const circle = structuralDeclaration(declarationPrefix, true);
      if (circle && !circle.issue) circleDeclared = true;
      continue;
    }
    if (keyword === 'interface') {
      interfaceOnly = true;
      const declared = structuralDeclaration(declarationPrefix, true);
      const tail = declared?.tail;
      interfaceBody ||= tail !== undefined;
      flatInterface ||= declared !== undefined && !declared.issue && tail === undefined;
      body = tail !== undefined && !tail.endsWith('}');
      continue;
    }
    if (!precedingParticipant && (leadingDashRelationship(value) || compactDottedConnection(value) ||
      qualifiedMemberStatement.test(value) || isCompleteDashDottedPath(value))) classArrow = true;
    const configuredSyntax = configured?.syntax;
    const qualification = configuredSyntax?.inStatement.test(value) || qualifiedNamespaceInStatement.test(value);
    const dotted = qualification ? structuralRelationship(value, true, configured)?.groups : undefined;
    if (dotted && [dotted.left!, dotted.right!].some(name => configuredSyntax?.token.test(name) || qualifiedNamespaceToken.test(name))) {
      dottedLinks = true;
      if (!precedingParticipant && !isSequenceConversationLine(value)) classArrow = true;
    }
    const link = /[\[(:"]|<</.test(value) ? possibleDescriptionLink(value) : undefined;
    if (link?.left === '[*]' || link?.right === '[*]') return mixing ? 'class' : 'state';
    if (link) {
      const ends = [link.left!, link.right!];
      // A left member selector can introduce an implicit classifier.
      // A plain sender and a right-hand colon can still begin a
      // Sequence message. Existing participant declarations take priority.
      // PlantUML Class, “Arrows from/to class members”.
      // https://plantuml.com/class-diagram
      if (!precedingParticipant && (dataEndpoint.test(link.left!) ||
        link.left!.startsWith('"') && link.left!.includes('::'))) classArrow = true;
      const caseEnd = ends.some(end => useCaseEndpointKind(end) === 'usecase');
      const businessEnd = ends.some(isBusinessUseCaseEndpoint);
      business ||= businessEnd;
      actor ||= businessEnd && ends.some(end => useCaseEndpointKind(end) === 'actor');
      useCase ||= caseEnd || !businessEnd && ends.some(end => useCaseEndpointKind(end) === 'actor');
    }
    // A bracketed arrow can be a literal Component caption. With explicit
    // Sequence context it instead remains available for the message reader
    // to report a missing participant. See PlantUML Component “Components”
    // (https://plantuml.com/component-diagram) and Sequence “Incoming and
    // outgoing messages” (https://plantuml.com/sequence-diagram).
    if (/^\[(?:-{1,2}>{1,2}|<{1,2}-{1,2})\]$/.test(value) && (sequenceContext ??= lines.some(line =>
      /^\s*(?:participant|alt|opt|loop|par|break|critical|ref\s+over)(?:\s|$)/i.test(line)))) continue;
    if (keyword === 'component' || readBracketComponent(declarationPrefix) || link?.left?.startsWith('[') || link?.right?.startsWith('[')) {
      component = true;
      continue;
    }
    if (keyword === 'package') {
      packages = true;
      packageScope ||= structuralDeclaration(declarationPrefix, true)?.tail !== undefined;
      continue;
    }
    // A stencil keyword can also be a Sequence participant alias. Only
    // a complete stencil declaration participates in that reader choice.
    if (declaration && !boxKeyword && !sourceClassifierNotation(keyword)) {
      object = true;
      const tail = structuralDeclaration(value)?.tail;
      body = tail !== undefined && !tail.endsWith('}');
      continue;
    }
    // A boundary message can put its URL immediately after the arrow.
    // PlantUML “Links in sequence diagram”, https://plantuml.com/link.
    // Visual frame headings and else captions can begin with brackets.
    // Actual relationships still participate in structural detection.
    const qualifier = !link && !sequenceGroupOpener.test(value) && !/^else(?=\s|$)/i.test(value)
      && qualifierOpening.test(value) && !implicitSequenceLinkEnd.test(value)
      // PlantUML Sequence “Change arrow color” permits brackets in the
      // shaft. A detached option after a dash still belongs to its error.
      // https://plantuml.com/sequence-diagram
      && !sequenceOptionBeforeShaft.test(value) && !sequenceOptionAfterSpacedShaft.test(value);
    if (link?.leftCaption || link?.rightCaption || hasQualifiers(link) || qualifier ||
        /^[\w-]+\s+(?:[-.]{1,2}\|>|<\|[-.]{1,2})\s+/.test(value)) classArrow = true;
  }
  if (mixing) return 'class';
  // PlantUML Class “Lollipop interface”. A written stem selects the
  // Class reader for an inferred view, including an existing Object or
  // Map. The explicit diagram-family directive above remains decisive.
  // https://plantuml.com/class-diagram
  if (anonymousInterface && !precedingParticipant) return 'class';
  if (!deployment && !useCase && !component && !object && hasJson) {
    const joinsImplicitClassifier = lines.some(raw => {
      const link = structuralRelationship(raw.trim())?.groups;
      return link && [link.left!, link.right!].some(end => !dataNames.has(dataEndpoint.exec(end)?.[1] ?? end));
    });
    // A standalone array root selects the Class reader. An explicit
    // object declaration still gives the shared data panel its Object view.
    // PlantUML Object Diagram, “Display JSON Data” https://plantuml.com/object-diagram
    return joinsImplicitClassifier || interfaceOnly || classArrow || hasJsonArray ? 'class' : 'object';
  }
  if (mapClauses) return 'class';
  // UML 2.5.1 §11.5.4 gives the junction its own Association notation.
  // In a compact view the diamond alone selects Class. When Objects
  // are declared, their links select Object unless a Class was declared.
  // https://www.omg.org/spec/UML/2.5.1/PDF
  if (object && !mixing) return circleDeclared ? 'class' : 'object';
  if (diamondDeclared) return 'class';
  if (namespaceScope && dottedLinks) return 'class';
  if (namespaceScope && (deployment || component || useCase || actor || participantStencil || entityParticipant)) return 'class';
  // PlantUML Deployment “Declaring element”. A flat Interface can
  // participate in a description view. An Interface member body and an
  // Interface nested in a plain Package keep the classifier reader.
  // https://plantuml.com/deployment-diagram
  if (interfaceBody && !component) return 'class';
  // A Business Actor can stand alone in a Description diagram. A case
  // or Package selects the Use Case view when all stencils fit that view.
  // PlantUML Use Case, “Business Use Case” and “Use package”.
  // https://plantuml.com/use-case-diagram
  if (business) {
    if (deployment || deploymentStencil || component || circleDeclared || flatInterface || participantStencil) return 'deployment';
    if (useCase || actor && packages) return 'use-case';
    if (actor) return 'deployment';
  }
  if (circleDeclared && actor) return 'use-case';
  if (packages && (deployment || useCase || component || boxStencilsUsed) && usesPackageScopeReader(lines)) return 'package';
  if (flatInterface && packages && !deployment && !useCase && !component && !boxStencilsUsed && !participantStencil)
    return packageScope ? 'class' : 'deployment';
  if (circleDeclared && packages || flatInterface && participantStencil) return 'deployment';
  // PlantUML Deployment, “Declaring element”. A document that uses
  // both Use Case and Component declarations alongside owned ports
  // needs a view that can retain all three identities.
  // https://plantuml.com/deployment-diagram
  if (component && useCase && hasStructuralDirective(lines, isPortDeclaration)) return 'deployment';
  // PlantUML Deployment, “Declaring element” and “Port [port, portIn,
  // portOut]”. A braced database or queue can also share a participant
  // keyword. Actual owned ports select the Description variant.
  // https://plantuml.com/deployment-diagram#76402ab93d6541bf
  if ((deploymentStencil || bracedParticipantStencil && hasStructuralDirective(lines, isPortDeclaration)) &&
    (component || useCase)) return 'deployment';
  if (personDeclaration && actor) return 'deployment';
  if (participantStencil && (packages || component || deployment || boxStencilsUsed || useCase)) return 'deployment';
  if (entityParticipant && (component || deployment || boxStencilsUsed || useCase || actor && packages)) return 'deployment';
  if (deployment || useCase || component || object) return deployment ? 'deployment' : useCase ? 'use-case' : component ? 'component' : 'object';
  if (keywordActor && (packages || (sheetOrientation || wholeView) && !precedingParticipant) || delimitedActor && !packages) return 'use-case';
  if (entityParticipant && packages) return 'class';
  if (boxStencilsUsed) {
    if (bareRectanglesOnly && timingRectangleContext(lines)) return undefined;
    return flatBoxStencil ? 'deployment' : 'class';
  }
  if (packages) return 'package';
  if (classArrow || interfaceOnly || circleDeclared || namespaceLayoutDirective || sheetOrientation || layoutGrouping) return 'class';
  if (!precedingParticipant && (wholeView || standaloneNote)) return 'class';
  if (memberView && !precedingParticipant && !keywordActor && !participantStencil &&
      !entityParticipant && !lines.some(line => isSequenceConversationLine(line.trim()))) return 'class';
}

/** Only structural rows can select source-wide directives. Notes, style
 * blocks and classifier members may contain the same spelling literally. */
function hasStructuralDirective(lines: readonly string[], matches: (line: string) => boolean): boolean {
  if (!lines.some(line => matches(line.trim()))) return false;
  const statements = outsidePageStyleBlocks(outsideDocumentAnnotations(outsideGraphNoteBodies(lines)));
  let body = false;
  for (const raw of statements) {
    const line = raw.trim();
    if (body) {
      if (line === '}') body = false;
      continue;
    }
    if (matches(line)) return true;
    const map = readMapHeader(line, { line: 1, column: 1 });
    body = opensClassifierMembers(line) || Boolean(map && 'mapBody' in map && map.mapBody);
  }
  return false;
}

/** PlantUML Deployment, “Mixing Deployment ... within a Class or Object diagram”.
 * https://plantuml.com/deployment-diagram */
function hasCompactMixing(lines: readonly string[]): boolean {
  return hasStructuralDirective(lines, line => /^allow_?mixing$/i.test(line));
}

export function compileStructural(lines: readonly string[], type: StructuralTextFamily, allowEmptyPage = false,
  borderSettings?: TextPageBorderSettings): TextCompilation {
  const sourceMap: SourceMap = { $: { line: 1, column: 1 } };
  const sizing = new TextExportSizing(lines, sourceMap);
  const mixed = (type === 'class' || type === 'object') && hasCompactMixing(lines);
  const portReader = hasStructuralDirective(lines, isPortDeclaration);
  const nativeClassifierPorts = portReader && (type === 'class' || type === 'object' || type === 'state') &&
    hasStructuralDirective(lines, value => {
      const keyword = declarationKeyword(declarationHead.exec(value)?.[2]?.toLowerCase());
      if (!keyword || !['class', 'object', 'interface', 'enum', 'datatype', 'state'].includes(keyword) &&
        !sourceClassifierNotation(keyword)) return false;
      const declaration = structuralDeclaration(value, true);
      return declaration !== undefined && declaration.issue === undefined;
    });
  const pageStyles = new TextPageStyles(lines, sourceMap, {
    borderSettings, ownedPorts: portReader, state: type === 'state',
    graphFontSize: type,
  });
  const annotations = new TextDocumentAnnotations(lines, sourceMap);
  const mainframe = new TextMainframe(lines, sourceMap);
  let sheetDirection: 'right' | 'down' | undefined;
  const descriptionDiagram = type === 'component' || type === 'deployment' || type === 'use-case';
  const packageReader = type === 'package';
  const descriptionReader = descriptionDiagram || packageReader;
  const stencilSource = descriptionReader || type === 'class' ? outsidePageStyleBlocks(outsideDocumentAnnotations(lines)) : [];
  const explicitStencils = descriptionReader && usesDescriptionDeclaration(stencilSource, descriptionStencilCompanions);
  const explicitFamily = stencilSource.some(line => /^\s*diagram\s+\S/i.test(line));
  const implicitDescription = type === 'deployment' || type === 'component' && !explicitFamily;
  const descriptionCircle = descriptionDiagram && !explicitFamily && usesDescriptionDeclaration(stencilSource, ['circle'], true);
  const descriptionInterface = type === 'deployment' && !explicitFamily && usesDescriptionDeclaration(stencilSource, ['interface'], true);
  const structuralCompanion = explicitStencils || descriptionInterface ||
    usesDescriptionDeclaration(stencilSource, ['package', 'rectangle', 'node', 'component', 'artifact']);
  const caseCompanion = stencilSource.some(line => readUseCaseDeclaration(line.trim())?.kind === 'usecase');
  const sharedPeopleDescription = descriptionDiagram && usesDescriptionDeclaration(stencilSource, sharedPeopleStencilNames) &&
    (structuralCompanion || caseCompanion);
  const personDescription = descriptionDiagram && usesDescriptionDeclaration(stencilSource, ['person']);
  const sequenceStencilDescription = sharedPeopleDescription ||
    descriptionReader && structuralCompanion && usesDescriptionDeclaration(stencilSource, sequenceStencilNames);
  const structuralContours = explicitStencils || sequenceStencilDescription;
  const businessDescription = descriptionReader && usesBusinessDescription(stencilSource);
  const packageActors = type === 'use-case' && usesDescriptionDeclaration(stencilSource, ['package']) &&
    stencilSource.some(line => /^\s*actor\s/i.test(line));
  const peopleContours = businessDescription || packageActors || sharedPeopleDescription || personDescription;
  const descriptionContours = structuralContours || descriptionCircle || descriptionInterface || peopleContours;
  const classifierNotationReader = type === 'class' && usesDescriptionDeclaration(stencilSource, classifierNotations);
  const extendedEndpoints = portReader || type === 'use-case' || type === 'state' || classifierNotationReader;
  const nodes: DiagramNode[] = [];
  const edges: DiagramEdge[] = [];
  const anonymousInterfaces: { owner: DiagramNode; edge: DiagramEdge; name: string; at: SourceLocation; stem: SourceLocation }[] = [];
  const associationTuples: { left: string; right: string; box: number; inferred: boolean; edgeCount: number;
    source: Exclude<NonNullable<ReturnType<typeof readAssociationTuple>>, { issue: unknown }>; location: SourceLocation }[] = [];
  const relationshipNotes: { note: DiagramNode; index: number; relationship: number;
    position: NonNullable<DiagramNode['attachment']>['position']; at: SourceLocation }[] = [];
  type DeferredClause = {
    edge: DiagramEdge; index: number; target: ClassifierClause; location: SourceLocation;
    scope: { index: number; location: SourceLocation }[];
    mapRows: boolean;
    groupIndices: number[];
  };
  const deferredClauses: DeferredClause[] = [];
  const earlierClauseSuppliers = new Map<string, DeferredClause>();
  const deferredClauseEnds: { edge: DiagramEdge; end: 'from' | 'to'; supplier: DeferredClause }[] = [];
  const structuralViews = new Map<number, {
    arrow: string; parsed: ReturnType<typeof classRelationship>; reverse: boolean;
    arrowLocation: SourceLocation;
    readerSolid?: boolean;
    decorated?: boolean;
    placement?: Direction;
    stateCaption?: { value: string; location: SourceLocation };
  }>();
  const views: LocatedViewRule[] = [];
  const classifierLabels = new Map<DiagramNode, { labels: ClassifierLabels; location: SourceLocation }>();
  const endCaptions = new Map<number, { end: 'source' | 'target'; caption: StructuralEndCaption }[]>();
  type Scope = { index: number; location: SourceLocation; brace?: SourceLocation; restore?: Scope[]; stateRegion?: number };
  let scope: Scope[] = [];
  const layoutGroups: LayoutGroup[] = [];
  const activeLayoutGroups: { index: number; scopeDepth: number; seen: Set<string>; location: SourceLocation }[] = [];
  const deferredGroupMembers = new Map<number, { id: string; at: SourceLocation }[]>();
  const includeInLayoutGroups = (id: string, at: SourceLocation) => {
    for (const { index, seen } of activeLayoutGroups) {
      if (seen.has(id)) continue;
      seen.add(id);
      const { members } = layoutGroups[index]!;
      sourceMap[`layoutGroups.${index}.members.${members.length}`] = at;
      members.push(id);
    }
  };
  const inferredNamespaceOwners = new Set<number>();
  const referenceNamespaceOwners = new Set<number>();
  const implicitQualifiedEndpoints = new Set<number>();
  let namespaceSeparator: string | false = '.';
  let namespaceLayout: GraphDiagram['namespaceLayout'];
  let namespaceSeparatorAt: SourceLocation | undefined;
  let configuredNamespace: ConfiguredNamespaceConnection | undefined;
  const flatPackages: { index: number; location: SourceLocation }[] = [];
  const diagnostics: Diagnostic[] = [];
  const componentStyles: ComponentStyleRule[] = [];
  const packageShapes = new Map<DiagramNode, { value: NonNullable<ReturnType<typeof packageShapeLabel>>['value'];
    at: SourceLocation; hideCaption: boolean }>();
  const expanded = new Set<number>();
  const ids = new Map<string, number>();
  let envelope: 'none' | 'open' | 'closed' = 'none';
  const sourceNames = new Map<string, string>();
  const scopedAliases = new Map<string, string>();
  const repeatedShortNames = new Set<string>();
  const portNames = new Map<string, {
    owner: DiagramNode; declarationOwner: DiagramNode; index: number; keyword: string; identity: string; at: SourceLocation;
  }>();
  const resolvePortView = (name: string): Extract<ViewSelector, { kind: 'port' }> | undefined => {
    const draft = portNames.get(name) ?? portNames.get(sourceNames.get(name) ?? '');
    const port = draft?.owner.ports[draft.index];
    if (draft && port) return { kind: 'port', owner: draft.owner.id, value: port.id };
  };
  const sourcePath = (node: DiagramNode) => structuralNamePath(node, id => {
    const index = ids.get(id);
    return index === undefined ? undefined : nodes[index];
  });
  // PlantUML State “Composite state” uses dotted substate names.
  // Resolve the authored path to the declared state's canonical ID.
  // https://plantuml.com/state-diagram#composite-state
  const scopedStateEndpoint = (name: string) => {
    if (type !== 'state' || name.startsWith('"') || !name.includes('.')) return;
    const index = ids.get(name.slice(name.lastIndexOf('.') + 1));
    const node = index === undefined ? undefined : nodes[index];
    if (node && sourcePath(node).join('.') === name) return node.id;
  };
  const stateVertices = new Map<string, string>();
  const inferredHistoryNodes = new Set<number>();
  const qualifiedHistories: { edge: DiagramEdge; index: number; end: 'from' | 'to'; history: QualifiedStateHistory; at: SourceLocation }[] = [];
  const stateDeclarations = new Set<number>();
  const stateLabelHides = new Map<string, SourceLocation>();
  const stateDisplays = new Map<DiagramNode, StateDisplayDeclaration>();
  const declaredNodes = new Set<number>();
  const promotedPackages = new Set<string>();
  const mapRowLinks = new Set<DiagramEdge>();
  let promotedImplicitPackage = false;
  const implicitDescriptionRoles = new Map<number, 'classifier' | 'unspecified'>();
  const quotedDescriptionNodes = new Set<number>();
  const quotedDescriptionEnds = new Map<DiagramEdge, readonly [boolean, boolean]>();
  const classRows = type === 'class' || type === 'object';
  const dataAttachments: { id: string; ownerAt: SourceLocation }[] = [];
  const rowOwnerId = (name: string) => {
    if (!name.includes('.')) {
      const known = localReference(currentOwner(), name);
      return known === name ? sourceNameId(name) : known;
    }
    const node = nodes.find(candidate => sourcePath(candidate).join('.') === name);
    return node?.id ?? sourceNameId(name);
  };
  const rowReference = (end: string) => {
    const quoted = end.startsWith('"');
    if (descriptionDiagram && quoted) return;
    const name = sourceIdentity(end);
    const literal = namesAtScope(name);
    if (literal !== undefined && declaredNodes.has(literal)) return;
    const split = name.lastIndexOf('::');
    const bare = !quoted && dataEndpoint.exec(name);
    const ownerName = quoted ? name.slice(0, split) : bare ? bare[1] : undefined;
    const fragment = quoted ? name.slice(split + 2) : bare ? bare[2] : undefined;
    if (split < 1 || !ownerName?.trim() || !fragment) return;
    // The complete quoted spelling separates a selector from its source
    // owner. An unbound display caption becomes its own inferred name;
    // the authored alias continues to own its existing fields.
    const ownerToken = quotedRowOwner.test(ownerName) ? ownerName : JSON.stringify(ownerName);
    const row = { ownerName, ownerToken, fragment, offset: end.lastIndexOf('::') + 2 };
    if (namespaceSeparator !== '::') return row;
    const owner = nodes[ids.get(rowOwnerId(ownerName))!];
    // A known non-Package owner can use a row fragment. In the
    // doubled-colon dialect the reader reports that syntax collision.
    return owner && owner.kind !== 'package' ? row : undefined;
  };
  const warnMissingMember = (fragment: string, at: SourceLocation) => {
    diagnostics.push(withSourceContext({
      severity: 'warning', code: 'text-notation-noop', path: '$', location: at,
      message: `Member fragment ${JSON.stringify(fragment)} has no displayed row on this element; the relationship attaches to the whole element.`,
      hint: 'Use a case-sensitive fragment of a field or operation on a boxed classifier/object, or omit ::selector for a whole-element connection.',
    }, lines));
  };
  let nextSourceId = 1;
  let nextPortId = 1;
  let nextNoteId = 1;
  let lastGraphElement: string | undefined;
  let hasHeader = false;
  let umlVersion: string | undefined;
  let stateDescription: { mode: NonNullable<GraphDiagram['stateDescription']>; location: SourceLocation } | undefined;
  let mixedStateLocation: SourceLocation | undefined;
  let mixingDirective: SourceLocation | undefined;
  let precedingBoundaryPort = false;
  let body: { index: number; location: SourceLocation } | undefined;
  const memberSeparators = new Map<number, LocatedMemberSeparator[]>();
  const defaultKind: NodeKind = type === 'deployment' ? 'device' : type === 'use-case' ? 'usecase' : type;

  const markEmptyScope = (index: number, brace?: SourceLocation) => {
    nodes[index]!.container = true;
    if (brace) sourceMap[`nodes.${index}.container`] = brace;
  };

  const containmentIndex = () => {
    const frame = scope.at(-1);
    return frame?.stateRegion ?? frame?.index;
  };

  const setHeadingAlignment = (index: number, display: InlineDisplay | undefined): void => {
    const key = `nodes.${index}.headerTextStyle`;
    const node = nodes[index]!;
    if (display?.alignment) {
      node.headerTextStyle = { ...node.headerTextStyle, alignment: display.alignment.value };
      sourceMap[key + '.alignment'] = display.alignment.location;
    } else if (sourceMap[key + '.alignment'] && node.headerTextStyle) {
      delete sourceMap[key + '.alignment'];
      delete node.headerTextStyle.alignment;
      if (!Object.keys(node.headerTextStyle).length) delete node.headerTextStyle;
    }
  };

  const addNode = (id: string, location: SourceLocation, label?: string, kind: NodeKind = defaultKind) => {
    lastGraphElement = id;
    const index = ids.get(id);
    if (index !== undefined) {
      if (label !== undefined) nodes[index]!.label = label;
      return index;
    }
    const key = `nodes.${nodes.length}`;
    const container = containmentIndex();
    const parent = container === undefined ? undefined : nodes[container];
    if (container !== undefined) expanded.add(container);
    ids.set(id, nodes.length);
    // Retain the namespace segments independently of the frame parent and
    // display label. Aliases provide stable path segments for references.
    nodes.push({
      id, kind, ...(label !== undefined && { label }),
      ...(parent && { parent: parent.id, ...(type !== 'state' && { qualifiedName: [...parent.qualifiedName ?? [parent.id], id] }) }),
      attributes: [], operations: [], body: [], constraints: [], ports: [],
    });
    sourceMap[key] = location;
    sourceMap[`${key}.kind`] = location;
    includeInLayoutGroups(id, location);
    return nodes.length - 1;
  };
  const freshSourceElementId = (role = 'element'): string => {
    let id: string;
    do id = `_text_${role}_${nextSourceId++}`;
    while (ids.has(id));
    return id;
  };
  // Delimited captions can be human-readable names. Keep the generated
  // endpoint ID separate from the exact source name and rendered caption.
  const sourceNameId = (label: string): string => {
    if (/^[A-Za-z_][\w-]*$/.test(label)) return label;
    const previous = sourceNames.get(label);
    if (previous) return previous;
    const id = freshSourceElementId();
    sourceNames.set(label, id);
    return id;
  };
  const namedPackageScope = type === 'class' || type === 'object' || type === 'package';
  const currentOwner = () => {
    const frame = scope.at(-1);
    return frame === undefined ? undefined : nodes[frame.index]!.id;
  };
  const localNameKey = (owner: string | undefined, name: string) => JSON.stringify([owner ?? null, name]);
  const recordClauses = (client: string, clientAt: SourceLocation, location: SourceLocation, targets: readonly ClassifierClause[],
    mapRows = false) => {
    for (const target of targets) {
      const edge: DiagramEdge = { from: client, to: client, kind: target.kind === 'extends' ? 'generalization' : 'realization' };
      const relationIndex = edges.length;
      const supplierAt = { ...location, column: location.column + target.nameAt };
      const edgePath = `edges.${relationIndex}`;
      sourceMap[edgePath] = sourceMap[edgePath + '.kind'] = sourceMap[edgePath + '.to'] = supplierAt;
      sourceMap[edgePath + '.from'] = clientAt;
      if (target.kind === 'implements')
        sourceMap[edgePath + '.realizationType'] = { ...location, column: location.column + target.clauseAt };
      const clause = { edge, index: relationIndex, target, location, scope: [...scope], mapRows,
        groupIndices: activeLayoutGroups.map(group => group.index) };
      deferredClauses.push(clause);
      const key = localNameKey(currentOwner(), target.name);
      if (!earlierClauseSuppliers.has(key)) earlierClauseSuppliers.set(key, clause);
      edges.push(edge);
    }
  };

  // UML 2.5.1 §7.4.3.1 uses owned namespace segments to distinguish
  // equal leaf names. The compact Class syntax allocates a second ID
  // when the first namespace already uses the written alias.
  // https://www.omg.org/spec/UML/2.5.1/PDF
  // https://plantuml.com/class-diagram
  const scopedDeclarationId = (proposedId: string, sourceName: string, bindQualifiedDescription = false): string => {
    if (!namedPackageScope && !bindQualifiedDescription) return proposedId;
    const owner = currentOwner();
    const key = localNameKey(owner, sourceName);
    const reserved = scopedAliases.get(key);
    if (reserved) return reserved;
    const existing = ids.get(proposedId);
    if (existing === undefined || nodes[existing]!.parent === owner) return proposedId;
    const id = freshSourceElementId();
    scopedAliases.set(key, id);
    repeatedShortNames.add(sourceName);
    return id;
  };
  const localReference = (owner: string | undefined, name: string) =>
    scopedAliases.get(localNameKey(owner, name)) ?? sourceNames.get(name) ?? name;
  const namesAtScope = (name: string) => ids.get(localReference(currentOwner(), name));
  const sourceParent = (node: DiagramNode) => {
    const parent = node.parent ? nodes[ids.get(node.parent)!] : undefined;
    return parent?.kind === 'region' ? parent.parent : node.parent;
  };
  const findScopedPath = (parts: readonly string[], owner: string | undefined): string | undefined => {
    for (const name of parts) {
      const id = localReference(owner, name);
      const index = ids.get(id);
      if (index === undefined || sourceParent(nodes[index]!) !== owner) return undefined;
      owner = id;
    }
    return owner;
  };
  const findRelativePath = (parts: readonly string[], context: string | undefined) =>
    (context === undefined ? undefined : findScopedPath(parts, context)) ?? findScopedPath(parts, undefined);
  /** PlantUML Class “Namespaces” and Deployment “Port [port, portIn,
   * portOut]”. Resolve the complete owner path first. The same port
   * alias binds only when its registered owner matches that path.
   * https://plantuml.com/class-diagram
   * https://plantuml.com/deployment-diagram#76402ab93d6541bf */
  const qualifiedBoundaryAlias = (name: string): string | undefined => {
    if (!namespaceSeparatorAt || !namespaceSeparator) return;
    const absolute = name.startsWith(namespaceSeparator);
    const written = absolute ? name.slice(namespaceSeparator.length) : name;
    const parts = written.split(namespaceSeparator);
    const leaf = parts.pop()!;
    if (!parts.length) return;
    const owner = findRelativePath(parts, absolute ? undefined : currentOwner());
    const alias = portNames.has(leaf) ? leaf : sourceNames.get(leaf);
    const declaration = alias === undefined ? undefined : portNames.get(alias);
    if (declaration && declaration.owner.id === owner && declaration.owner.ports[declaration.index]?.notation === 'boundary') return alias;
  };
  const retainScopedName = (index: number, authoredName: string, origin: SourceLocation): void => {
    const node = nodes[index]!;
    node.qualifiedName = [...(node.qualifiedName?.slice(0, -1) ?? []), authoredName];
    if (node.label === undefined) {
      node.label = authoredName;
      sourceMap[`nodes.${index}.label`] = origin;
    }
    sourceMap[`nodes.${index}.qualifiedName`] ??= origin;
  };
  const addImplicitNamedEndpoint = (name: string, origin: SourceLocation): string => {
    const id = scopedDeclarationId(sourceNameId(name), name);
    const index = addNode(id, origin, name);
    retainScopedName(index, name, origin);
    sourceMap[`nodes.${index}.label`] = origin;
    implicitQualifiedEndpoints.add(index);
    return id;
  };
  const usesExistingRoot = (parts: readonly string[]): boolean => {
    const context = currentOwner();
    const first = parts.slice(0, 1);
    return parts.length > 1 && context !== undefined && findScopedPath(first, context) === undefined &&
      findScopedPath(first, undefined) !== undefined;
  };
  /** PlantUML Class, “Automatic package creation”. Authored paths and
   * forward relationship paths share the same Package segments.
   * Track provisional origins so the first declaration can name them.
   * https://plantuml.com/class-diagram */
  const enterNamespaceOwners = (parts: readonly string[], origin: SourceLocation, root: boolean,
    fromReference = false, bindQualifiedDescription = false): string | undefined => {
    scope = root ? [] : [...scope];
    for (const segment of parts.slice(0, -1)) {
      const id = scopedDeclarationId(sourceNameId(segment), segment, bindQualifiedDescription);
      const existing = ids.get(id);
      const caption = existing === undefined && id !== segment ? segment : undefined;
      const owner = addNode(id, origin, caption, 'package');
      const node = nodes[owner]!;
      if (id !== segment) retainScopedName(owner, segment, origin);
      const descriptionOwner = bindQualifiedDescription && node.kind === 'group';
      if (node.kind !== 'package' && !descriptionOwner || node.parent !== currentOwner()) return segment;
      if (descriptionOwner) {
        scope.push({ index: owner, location: origin });
        continue;
      }
      const formal = !fromReference && referenceNamespaceOwners.delete(owner);
      if (existing === undefined || formal) {
        if (existing === undefined) inferredNamespaceOwners.add(owner);
        if (fromReference) referenceNamespaceOwners.add(owner);
        if (formal) sourceMap[`nodes.${owner}.kind`] = origin;
        if (node.qualifiedName) sourceMap[`nodes.${owner}.qualifiedName`] = origin;
      }
      declaredNodes.add(owner);
      scope.push({ index: owner, location: origin });
    }
  };
  const addDescriptionEndpoint = (id: string, leaf: string, origin: SourceLocation, implied: boolean): string => {
    const index = addNode(id, origin, leaf, implied ? 'group' : defaultKind);
    const node = nodes[index]!;
    quotedDescriptionNodes.add(index);
    if (node.parent || id !== leaf) retainScopedName(index, leaf, origin);
    sourceMap[`nodes.${index}.label`] = origin;
    if (implied) {
      node.descriptionShape = type === 'use-case' || businessDescription ? 'actor' : 'interface';
      implicitDescriptionRoles.set(index, 'unspecified');
    }
    return id;
  };
  // PlantUML Deployment “Linking elements” admits quoted endpoints.
  // Class “Automatic package creation” supplies the active separator.
  // A quoted Description path first tries its complete declared owner,
  // then builds missing Package prefixes and a separate endpoint.
  // https://plantuml.com/deployment-diagram
  // https://plantuml.com/class-diagram
  const qualifiedDescriptionEndpoint = (name: string, origin: SourceLocation): string | undefined => {
    const absolute = name.startsWith('::');
    const parts = (absolute ? name.slice(2) : name).split('::');
    const context = absolute ? undefined : currentOwner();
    const known = findRelativePath(parts, context);
    if (known !== undefined) return known;
    const parent = parts.length > 1 ? findRelativePath(parts.slice(0, -1), context) : undefined;
    const leaf = parts.at(-1)!;
    const owner = parent === undefined ? undefined : nodes[ids.get(parent)!];
    if (owner && umlPortOwners.has(owner.kind) && !portNames.has(leaf)) return `${owner.id}.${leaf}`;
    const enclosing = scope;
    const conflict = enterNamespaceOwners(parts, origin, absolute || usesExistingRoot(parts), true, true);
    if (conflict) {
      scope = enclosing;
      return;
    }
    const id = scopedDeclarationId(sourceNameId(leaf), leaf, true);
    const endpoint = addDescriptionEndpoint(id, leaf, origin, parent === undefined);
    scope = enclosing;
    return endpoint;
  };
  const quotedDescriptionColonName = (written: string) =>
    descriptionDiagram && written.startsWith('"') && written.includes('::');
  const literalDescriptionEndpoint = (name: string, origin: SourceLocation): string => {
    const known = findRelativePath([name], currentOwner());
    if (known !== undefined) return known;
    // With an inactive separator a quoted Description operand keeps
    // the spelling before its final compatibility colon pair.
    const prefix = name.slice(0, name.lastIndexOf('::'));
    const id = sourceNameId(prefix);
    return ids.has(id) ? id : addDescriptionEndpoint(id, prefix, origin, true);
  };
  const scopedReferenceId = (name: string, written: string, origin: SourceLocation): string | undefined => {
    // Two colons also occur in a relationship caption. A quoted
    // operand makes that identity explicit to the Description reader.
    const boundary = namespaceSeparator !== '::' || written.startsWith('"') ? qualifiedBoundaryAlias(name) : undefined;
    if (boundary !== undefined) {
      const port = portNames.get(boundary)!;
      return quotedDescriptionColonName(written) ? `${port.owner.id}.${port.owner.ports[port.index]!.id}` : boundary;
    }
    if (quotedDescriptionColonName(written)) return namespaceSeparator === '::'
      ? qualifiedDescriptionEndpoint(name, origin) : literalDescriptionEndpoint(name, origin);
    const context = currentOwner();
    const syntax = configuredNamespace?.syntax ?? defaultNamespace;
    // A quoted dash-named operand may carry an exact qualified spelling.
    // It reaches the same local name table as its unquoted declaration.
    const pathName = written.startsWith('"') && (markedName.test(name) || namespaceSeparator === '::') ? name : written;
    const qualifiedPath = Boolean(namespaceSeparator) && syntax.token.test(pathName);
    const literalDot = namespaceSeparator !== '.' && qualifiedNamespaceToken.test(pathName);
    if (!namedPackageScope) return sourceNameId(name);
    if (!qualifiedPath && !literalDot) {
      const proposed = sourceNameId(name);
      if (!repeatedShortNames.has(name) || portNames.has(proposed)) return proposed;
      // PlantUML Class “Namespaces”: the written scope and the root
      // may bind a repeated name. A short name with several remaining
      // candidates creates a local identity, just like a forward path.
      // https://plantuml.com/class-diagram
      return findRelativePath([name], context) ?? addImplicitNamedEndpoint(name, origin);
    }
    // PlantUML Class, “Namespaces”, reads explicit dotted paths as
    // name segments. A leading dot selects the root. Resolve the
    // segments before the shared arrow reader binds canonical IDs.
    // https://plantuml.com/class-diagram
    if (!qualifiedPath) {
      return findScopedPath([name], context) ?? addImplicitNamedEndpoint(name, origin);
    }
    const separator = syntax.separator;
    const absolute = pathName.startsWith(separator);
    const parts = (absolute ? pathName.slice(separator.length) : pathName).split(separator);
    const known = findRelativePath(parts, absolute ? undefined : context);
    if (known !== undefined) return known;
    const enclosing = scope;
    const conflict = enterNamespaceOwners(parts, origin, absolute || usesExistingRoot(parts), true);
    if (conflict) {
      scope = enclosing;
      return undefined;
    }
    const leaf = parts.at(-1)!;
    const id = addImplicitNamedEndpoint(leaf, origin);
    scope = enclosing;
    return id;
  };
  const kindOf = (keyword: string): NodeKind => {
    const name = keyword.toLowerCase();
    return name === 'enum' ? 'enumeration' : name === 'diamond' ? 'association' : name as NodeKind;
  };
  const stateVertex = (kind: NonNullable<ReturnType<typeof anonymousStateVertex>>): string => {
    const key = `${containmentIndex() ?? 'root'}:${kind}`;
    const previous = stateVertices.get(key);
    if (previous) return previous;
    let id: string;
    do id = `_text_${kind}_${nextSourceId++}`;
    while (ids.has(id));
    stateVertices.set(key, id);
    return id;
  };
  const addMember = (index: number, value: string, location: SourceLocation) => {
    // PlantUML Object guide, “Adding fields”. Instance slots preserve
    // their display text instead of authoring Class property signatures.
    const node = nodes[index]!;
    const boxed = boxedClassifierKinds.some(kind => kind === node.kind);
    if (boxed) {
      const mark = readMemberSeparator(value, location);
      if (mark) {
        const marks = memberSeparators.get(index) ?? [];
        marks.push(mark);
        memberSeparators.set(index, marks);
        return;
      }
    }
    if (node.kind === 'state') {
      sourceMap[`nodes.${index}.body.${node.body.length}`] = location;
      node.body.push(readInlineDisplay(value, location).text);
      return;
    }
    const linked = node.kind === 'enumeration' ? undefined
      : readMemberHyperlink(value, offset => ({ ...location, column: location.column + offset }));
    if (linked && 'issue' in linked) return linked;
    // PlantUML “Newline” specifies the display break and alignment
    // escapes. Remove terminal caption breaks before classifying a
    // property or operation, and carry the final alignment separately.
    // https://plantuml.com/newline
    const display = readInlineDisplay(linked?.text ?? value, location);
    const rowText = display.text.trim();
    if (!rowText) return;
    const rowStyle = display.alignment && { alignment: display.alignment.value };
    const marked = boxed ? lowerMarkedMember(rowText, node.kind === 'object', linked?.link) : undefined;
    const roles = readMemberPresentation(rowText);
    if (roles) {
      for (const { name, offset } of roles.ignoredKinds) diagnostics.push(withSourceContext({
        severity: 'warning', code: 'text-member-noop', path: '$', location: { ...location, column: location.column + offset },
        message: `The {${name}} marker is removed from the caption without overriding member kind.`,
        hint: 'Use lowercase {field} or {method} for kind overrides. Typography modifiers are case-insensitive.',
      }, lines));
      if (!roles.text) {
        diagnostics.push(withSourceContext({
          severity: 'warning', code: 'text-member-noop', path: '$', location,
          message: 'This modifier-only row does not create a member.',
          hint: 'Add a field or method name after the modifiers, or omit the row.',
        }, lines));
        return;
      }
    }
    const prepared = !marked && roles && (!linked || roles.literalPrefix) ? lowerExplicitMember(roles, node.kind === 'object') : undefined;
    const explicit = prepared && linked ? { ...prepared, member: { ...prepared.member, link: linked.link } } : prepared;
    const escapeOffset = roles?.escapeOffset;
    const literalAt = escapeOffset === undefined ? undefined : {
      ...location, column: display.columns[0]?.[escapeOffset + display.text.length - display.text.trimStart().length] ?? location.column + escapeOffset,
    };
    const marker = marked?.markerOffset === undefined ? undefined
      : { ...location, column: location.column + marked.markerOffset };
    // The compact Enumeration body is a list of literals. A literal
    // can contain parentheses without declaring an Operation.
    if (node.kind === 'enumeration') {
      const rowIndex = node.body.length;
      sourceMap[`nodes.${index}.body.${rowIndex}`] = location;
      node.body.push(display.text);
      if (rowStyle) {
        (node.bodyTextStyles ??= {})[rowIndex] = rowStyle;
        const key = `nodes.${index}.bodyTextStyles.${rowIndex}`;
        sourceMap[key] = location;
        sourceMap[key + '.alignment'] = display.alignment!.location;
      }
      if (marker && marked) {
        (node.bodyPresentations ??= {})[rowIndex] = { display: marked.caption, mandatory: true, displayKind: marked.displayKind,
          ...(marked.member.literalPrefix && { literalPrefix: true }), ...(marked.member.static && { static: true }),
          ...(marked.member.abstract && { abstract: true }) };
        const path = `nodes.${index}.bodyPresentations.${rowIndex}`;
        sourceMap[path] = location;
        sourceMap[path + '.mandatory'] = marker;
      }
      if (explicit) {
        const { visibility, static: underlined, abstract, literalPrefix } = explicit.member;
        (node.bodyPresentations ??= {})[rowIndex] = { display: explicit.caption, displayKind: explicit.displayKind,
          ...(visibility && { visibility }), ...(underlined && { static: true }), ...(abstract && { abstract: true }),
          ...(literalPrefix && { literalPrefix: true }) };
        const path = `nodes.${index}.bodyPresentations.${rowIndex}`;
        sourceMap[path] = location;
        if (literalAt) sourceMap[path + '.literalPrefix'] = literalAt;
      }
      return;
    }
    const { field, member } = marked ?? explicit ?? (linked ? lowerLinkedClassMember(rowText, linked.link, node.kind === 'object') : node.kind === 'object'
      ? { field: 'attributes' as const, member: rowText }
      : lowerClassMember(rowText));
    const rows = node[field];
    const key = `nodes.${index}.${field}.${rows.length}`;
    sourceMap[key] = location;
    if (marker) sourceMap[key + '.mandatory'] = marker;
    if (explicit?.member.filterAsField) sourceMap[key + '.filterAsField'] = location;
    if (explicit && literalAt) sourceMap[key + '.literalPrefix'] = literalAt;
    if (typeof member !== 'string' && member.multiplicity) {
      const written = linked?.text ?? value;
      const bracket = written.lastIndexOf(`[${member.multiplicity}]`);
      if (bracket >= 0) sourceMap[key + '.multiplicity'] = { ...location, column: location.column + bracket + 1 };
    }
    if (linked) pageStyles.bindHyperlink(key + '.link', linked.link, linked.location, 'member');
    if (rowStyle) {
      sourceMap[key + '.textStyle'] = location;
      sourceMap[key + '.textStyle.alignment'] = display.alignment!.location;
      rows.push(typeof member === 'string' ? { name: member, display: member, textStyle: rowStyle } : { ...member, textStyle: rowStyle });
    } else rows.push(member);
  };

  for (let index = 0; index < lines.length; index++) {
    const raw = lines[index]!;
    let value = raw.trim();
    if (!value || (!body && value.startsWith("'"))) continue;
    const location = { line: index + 1, column: raw.length - raw.trimStart().length + 1 };
    const fail = (message: string, hint: string, details: Partial<Diagnostic> = {}): TextCompilation => ({
      ok: false,
      diagnostics: [withSourceContext({
        severity: 'error', code: 'text-syntax', path: '$', location, message, hint, ...details,
      }, lines)],
    });
    const failMember = ({ issue }: ReturnType<typeof hyperlinkIssue>) => fail(issue.message, issue.hint, issue);

    if (!body && /^@startuml$/i.test(value) && envelope === 'none' && nodes.length === 0 && !hasHeader) {
      envelope = 'open';
      continue;
    }
    if (!body && /^@enduml$/i.test(value) && envelope === 'open') {
      envelope = 'closed';
      continue;
    }
    if (envelope === 'closed') return fail('Unexpected text after @enduml.', 'Keep one diagram in this source.');
    if (!body && value.toLowerCase() === `diagram ${type}` && !hasHeader && nodes.length === 0) {
      hasHeader = true;
      sourceMap.type = { ...location, column: location.column + 8 };
      continue;
    }

    const association = !body && classRows && readAssociationTuple(value, location);
    if (association) {
      if ('issue' in association) {
        const { at, message, hint, code, endLocation, expected } = association.issue;
        return fail(message, hint, { location: at, ...(code && { code }), endLocation, expected });
      }
      const known = ({ name }: typeof association.left) => namesAtScope(name) ?? (namespaceSeparator
        ? ids.get(findRelativePath(name.split(namespaceSeparator), currentOwner()) ?? '') : undefined);
      const left = known(association.left), right = known(association.right);
      if (left === undefined || right === undefined) return fail('An association tuple requires earlier endpoint identities.',
        'Declare or reference both endpoints before the tuple.', { location: (left === undefined ? association.left : association.right).at });
      if (association.length > 8000) return fail('This association tether exceeds the supported logical shaft span.',
        'Use at most 8000 dots or dashes.', { location: association.shaftAt, code: 'text-unsupported' });
      if (association.directionAt) diagnostics.push(withSourceContext({ severity: 'warning', code: 'text-attachment-layout-noop', path: '$', location: association.directionAt,
        message: 'The native association tether consumes this direction but does not use it for placement.',
        hint: 'Use associationAttachment.layout in canonical JSON/builders for explicit placement; quote or separate the target to preserve its full name.',
      }, lines));
      if (association.optionsAt) diagnostics.push(withSourceContext({ severity: 'warning', code: 'text-attachment-style-noop', path: '$', location: association.optionsAt,
        message: 'Bracket style options have no native effect on association tethers.',
        hint: 'Use global arrow settings or associationAttachment.style in canonical JSON/builders.',
      }, lines));
      if (association.gluedDirection) diagnostics.push(withSourceContext({ severity: 'warning', code: 'text-compact-direction', path: '$', location: association.directionAt,
        message: 'The compact Class/Object tether consumes a direction prefix from the target spelling.',
        hint: 'Separate the tether and complete target with whitespace, or quote the whole target to preserve its alias.',
      }, lines));
      diagnostics.push(...association.warnings.map(warning => withSourceContext(warning, lines)));
      const target = association.box;
      const prior = known(target);
      const id = prior === undefined ? scopedReferenceId(target.name, target.written, target.at) ?? sourceNameId(target.name) : nodes[prior]!.id;
      const box = prior ?? addNode(id, target.at, target.written.startsWith('"') || id !== target.name ? target.name : undefined, 'class');
      if (prior === undefined) nodes[box]!.kind = 'class';
      associationTuples.push({ left: nodes[left]!.id, right: nodes[right]!.id, box, inferred: prior === undefined, edgeCount: edges.length,
        source: association, location });
      continue;
    }

    const graphNote = !body && readGraphNote(lines, index, value, location);
    if (graphNote) {
      if ('issue' in graphNote) {
        const { message, hint, at, code } = graphNote.issue;
        return fail(message, hint, { location: at, ...(code && { code }) });
      }
      const { caption, captionAt, rows, stereotype, link, background, end } = graphNote;
      const alias = 'alias' in graphNote ? graphNote.alias : undefined;
      let id: string;
      if (alias) id = scopedDeclarationId(alias.value, alias.value);
      else do id = '_text_note_' + nextNoteId++;
        while (ids.has(id));
      const prior = ids.get(id);
      if (alias && prior !== undefined && nodes[prior]!.kind !== 'note')
        return fail('This declaration cannot replace the earlier classifier identity of "' + alias.value + '".',
          'Use a distinct note alias.', { location: alias.at });
      let endpoint: string | undefined;
      const target = 'position' in graphNote ? graphNote.target : undefined;
      const member = 'position' in graphNote ? graphNote.member : undefined;
      const onLink = 'position' in graphNote && graphNote.relationship;
      if (onLink && !edges.length) return fail('A relationship note needs an earlier relationship.',
        'Write a relationship before note on link.');
      if ('position' in graphNote && !onLink) {
        const written = target?.value;
        if (written) {
          const port = portNames.get(written) ?? portNames.get(sourceNames.get(written) ?? '') ??
            portNames.get(qualifiedBoundaryAlias(written) ?? '');
          const exact = namespaceSeparator !== false ? findRelativePath(written.split(namespaceSeparator), currentOwner()) : undefined;
          const candidate = scopedStateEndpoint(written) ?? exact ?? localReference(currentOwner(), written);
          endpoint = port ? port.owner.id + '.' + port.owner.ports[port.index]!.id : ids.has(candidate) ? candidate : undefined;
          if (endpoint === undefined) return fail('Unknown note target "' + written + '".',
            'Declare or reference the element before its note, then use its alias or qualified name.', { location: target.at });
          if (member && port) return fail('A port note cannot also select a classifier member.',
            'Use the port alias by itself after of.', { location: member.at });
          const owner = nodes[ids.get(candidate)!];
          if (member && owner && namespaceSeparator === '::' && !boxedClassifierKinds.some(kind => kind === owner.kind)) {
            diagnostics.push(withSourceContext({
              severity: 'warning', code: 'text-note-target-noop', path: '$', location: target.at,
              message: 'This unquoted multiline target selects a member on a non-classifier. The note is omitted.',
              hint: 'Quote the whole identity as "Scope::Element" to annotate the element.',
            }, lines));
            index = end;
            continue;
          }
          if (member && owner?.objectNotation) {
            diagnostics.push(withSourceContext({
              severity: 'warning', code: 'text-notation-noop', path: '$', location: member.at,
              message: 'Native map and JSON member notes have no displayed effect.',
            }, lines));
            index = end;
            continue;
          }
        } else endpoint = lastGraphElement;
        if (endpoint === undefined) return fail('A positioned structural note needs an earlier element.',
          'Declare an element first, use note right of Alias, or write note as Reason for a standalone note.');
      }
      const repeated = prior !== undefined && declaredNodes.has(prior);
      const slot = addNode(id, location, repeated ? undefined : caption, 'note');
      const node = nodes[slot]!, path = 'nodes.' + slot;
      declaredNodes.add(slot);
      node.kind = 'note';
      sourceMap[path + '.kind'] = location;
      if (alias) {
        sourceMap[path + '.id'] = alias.at;
        if (id !== alias.value) retainScopedName(slot, alias.value, alias.at);
      }
      if (onLink) relationshipNotes.push({ note: node, index: slot, relationship: edges.length - 1,
        position: graphNote.position, at: location });
      if ('position' in graphNote && endpoint !== undefined) {
        node.attachment = { of: endpoint, position: graphNote.position, floating: false,
          ...(member && { member: member.value }) };
        sourceMap[path + '.attachment.of'] = target?.at ?? location;
        sourceMap[path + '.attachment.position'] = location;
        if (member) sourceMap[path + '.attachment.member'] = member.at;
      }
      if (!repeated) mapInlineDisplayOrigins(sourceMap, path + '.label', {
        text: caption, location: captionAt, rows: rows.flatMap(row => row.rows), columns: rows.flatMap(row => row.columns),
      });
      if (background) {
        node.style = { ...node.style, background: background.value };
        sourceMap[path + '.style.background'] = background.at;
      }
      if (stereotype) {
        node.stereotype = stereotype.value;
        sourceMap[path + '.stereotype'] = stereotype.at;
      }
      if (link) {
        node.link = link.value;
        pageStyles.bindHyperlink(path + '.link', link.value, link.at);
      }
      index = end;
      continue;
    }

    // PlantUML Class, “Packages and Namespaces Enhancement”. The
    // last valid pragma sets a drawing option for the whole document.
    // This command can also appear between Class members.
    // https://plantuml.com/class-diagram
    const namespacePragma = namespaceLayoutPragma.exec(value);
    if (!namespacePragma && namespaceLayoutCommand.test(value))
      return fail('This preprocessing directive is not implemented.',
        'Write !pragma useIntermediatePackages with this spelling.', { code: 'text-unsupported' });
    if (namespacePragma) {
      const selected = namespacePragma[1];
      if (selected !== 'true' && selected !== 'false')
        return fail('Expected true or false for useIntermediatePackages.',
          'Write !pragma useIntermediatePackages false to join eligible package captions.', {
            location: { ...location, column: location.column + value.length },
          });
      namespaceLayout = selected === 'true' ? 'nested' : 'compact';
      sourceMap.namespaceLayout = location;
      continue;
    }

    if (body) {
      // Only a standalone closing brace ends a multiline member body. A
      // declaration-shaped row within it remains literal member data.
      if (value === '}') body = undefined;
      else {
        const result = addMember(body.index, value, location);
        if (result) return failMember(result);
      }
      continue;
    }

    const anonymous = readAnonymousInterface(value);
    const anonymousIssue = !anonymous && anonymousInterfaceRefusal(value);
    if (anonymousIssue) return fail(anonymousIssue.message, anonymousIssue.hint, {
      code: anonymousIssue.code, location: { ...location, column: location.column + anonymousIssue.offset },
    });
    if (anonymous) {
      if (anonymous.viewSelector) {
        diagnostics.push(withSourceContext({ severity: 'warning', code: 'text-notation-noop', path: '$', location,
          message: 'This anonymous-looking remove/restore selector matches no element.' }, lines));
        continue;
      }
      const at = (offset: number) => ({ ...location, column: location.column + offset });
      const stemAt = at(anonymous.stem.offset);
      if (type !== 'class') return fail('Anonymous lollipop declarations require a class view.',
        'Use a class view for anonymous interfaces. Description views can use a named interface and an ordinary link.',
        { code: 'text-unsupported', location: stemAt });
      const [ignoredStereotype, repeatedStereotype] = anonymous.stereotypes;
      if (repeatedStereotype) return fail('An anonymous lollipop statement accepts one endpoint stereotype.',
        'Omit the second stereotype, or use a named Interface declaration.', { location: at(repeatedStereotype.offset) });
      const name = sourceIdentity(anonymous.owner.value);
      const separator = namespaceSeparator || undefined;
      const absolute = separator !== undefined && name.startsWith(separator);
      const path = separator ? (absolute ? name.slice(separator.length) : name).split(separator) : [name];
      const ownerId = findRelativePath(path, absolute ? undefined : currentOwner()) ?? sourceNames.get(name) ?? name;
      const owner = nodes[ids.get(ownerId)!];
      const ownerAt = at(anonymous.owner.offset);
      if (!owner) return fail('Class lollipop owners must be declared or referenced earlier in the source.',
        'Move the owner declaration before the interface stem.', { location: ownerAt });
      const captionAt = anonymous.caption && at(anonymous.caption.offset);
      if (anonymous.caption?.value === '' && captionAt)
        return fail('An anonymous lollipop caption after : must not be empty.', 'Write a caption or omit the colon.',
          { location: { ...captionAt, column: captionAt.column - 1 } });
      // UML 2.5.1 §10.4.4 specifies the measured Interface lollipop and
      // its plain stem. Keep the owner as the semantic client even when
      // the written interface is on the left. The sheet transposes the
      // layout hint through the same final pass as ordinary arrows.
      // https://www.omg.org/spec/UML/2.5.1/PDF
      const direction = anonymous.length === 1 ? 'right' : 'down';
      const edge: DiagramEdge = {
        from: owner.id, to: '', kind: genericRealizationEndpoint(owner) ? 'realization' : 'view-connection',
        layout: {
          direction: anonymous.onLeft ? oppositeDirection[direction] : direction, priority: 'normal',
          ...(anonymous.length > 2 && { length: anonymous.length }),
        },
      };
      const key = `edges.${edges.length}`;
      const nameAt = at(anonymous.name.offset);
      sourceMap[key] = location;
      sourceMap[key + '.from'] = ownerAt;
      sourceMap[key + '.to'] = nameAt;
      sourceMap[key + '.kind'] = sourceMap[key + '.layout'] = sourceMap[key + '.layout.direction'] =
        sourceMap[key + '.layout.priority'] = stemAt;
      if (edge.layout?.length) sourceMap[key + '.layout.length'] = stemAt;
      const caption = anonymous.caption && captionAt && readRelationshipCaption(anonymous.caption.value, captionAt, true, false);
      if (caption) {
        edge.label = caption.label.text;
        mapStructuralDisplay(sourceMap, key + '.label', caption.label);
        if (caption.visibility) {
          edge.labelPresentation = { visibility: caption.visibility.value };
          sourceMap[key + '.labelPresentation'] = sourceMap[key + '.labelPresentation.visibility'] = caption.visibility.location;
        }
        if (caption.label.alignment) {
          edge.style = { text: { alignment: caption.label.alignment.value } };
          sourceMap[key + '.style'] = sourceMap[key + '.style.text.alignment'] = captionAt!;
        }
      }
      // PlantUML Class “Label on relations”. The anonymous stem's
      // quoted end text is a role caption. A numeric caption here
      // carries no association multiplicity under UML 2.5.1 §11.5.
      // https://plantuml.com/class-diagram#4a705b44651caa59
      for (const [field, written, alternate] of [
        [anonymous.onLeft ? 'targetRole' : 'sourceRole', anonymous.leftRole, caption?.left],
        [anonymous.onLeft ? 'sourceRole' : 'targetRole', anonymous.rightRole, caption?.right],
      ] as const) {
        const role = written ? readInlineDisplay(written.value, at(written.offset), true) : alternate;
        if (!role) continue;
        edge[field] = role.text;
        mapStructuralDisplay(sourceMap, key + '.' + field, role);
        if (written) sourceMap[key + '.' + field] = at(written.offset);
      }
      if (ignoredStereotype) {
        // Observed in PlantUML MIT 1.2026.8. Reading one stereotype
        // token leaves the occurrence outside qualified style matching.
        // https://github.com/plantuml/plantuml/releases/tag/v1.2026.8
        pageStyles.diagnostics.push(withSourceContext({
          severity: 'warning', code: 'text-notation-noop', path: '$', location: at(ignoredStereotype.offset),
          message: 'Anonymous lollipop endpoint stereotypes have no native display or style effect.',
          hint: 'Use a named circle or Interface declaration for stereotypes and qualified styles.',
        }, lines));
      }
      anonymousInterfaces.push({ owner, edge, name: anonymous.name.value, at: nameAt, stem: stemAt });
      edges.push(edge);
      continue;
    }

    // PlantUML Class, “Help on layout”. Lexical groups collect new
    // elements while the ordinary scope stack retains UML ownership.
    // Shield member and note text before looking for the group opener.
    // https://plantuml.com/class-diagram
    if (layoutGroupCommand.test(value)) {
      if (!layoutGroupOpening.test(value)) return fail('Expected an anonymous together block.',
        'Open with together { on its own line and close it with }.');
      if (type === 'state') return fail('Together blocks are outside compact State source.',
        'Use canonical layoutGroups on an ordinary State view, or use together in structural source.', { code: 'text-unsupported' });
      const group = layoutGroups.length;
      layoutGroups.push({ members: [] });
      activeLayoutGroups.push({ index: group, scopeDepth: scope.length, seen: new Set(), location });
      sourceMap[`layoutGroups.${group}`] = location;
      continue;
    }
    if (value === '}' && activeLayoutGroups.at(-1)?.scopeDepth === scope.length) {
      activeLayoutGroups.pop();
      continue;
    }

    // PlantUML Class, “Namespaces” and “Packages and Namespaces
    // Enhancement”. An explicit namespace opens a Package scope
    // (UML 2.5.1 §12.2.4). Pad the shared declaration keyword so the
    // authored name, caption, braces and diagnostics retain columns.
    // https://plantuml.com/class-diagram
    // https://www.omg.org/spec/UML/2.5.1/PDF
    const separator = readNamespaceSeparator(value);
    if (separator) {
      const at = { ...location, column: location.column + separator.offset };
      if ('issue' in separator) return fail(separator.issue, 'Write set separator . or set separator none.', { location: at });
      namespaceSeparator = separator.separator;
      namespaceSeparatorAt = at;
      configuredNamespace = namespaceSeparator && namespaceSeparator !== '.' ? configuredNamespaceConnection(namespaceSeparator) : undefined;
      continue;
    }
    const scopeKeyword = namespacePrefix.exec(value);
    const descriptionPathKeyword = descriptionDiagram && namespaceSeparator === '::'
      ? /^component\s+(?=")/i.exec(value) : null;
    const pathKeyword = scopeKeyword ?? (namedPackageScope ? classifierNamespacePrefix.exec(value) : descriptionPathKeyword);
    let explicitPath: { parts: string[]; offset: number; absolute: boolean; enclosing: Scope[]; quoted: boolean } | undefined;
    const syntax = configuredNamespace?.syntax ?? defaultNamespace;
    if (namespaceSeparator && pathKeyword && value.includes(namespaceSeparator)) {
      const prefix = pathKeyword[0].length;
      const rest = value.slice(prefix);
      const unquoted = syntax.name.exec(rest);
      const quoted = !unquoted && !scopeKeyword ? syntax.quotedName.exec(rest) : null;
      const name = unquoted ?? quoted;
      const path = name?.groups?.path;
      if (path?.includes(namespaceSeparator)) {
        const offset = prefix + name!.indices!.groups!.path![0] - (quoted ? 1 : 0);
        const widthOfSeparator = namespaceSeparator.length;
        const absolute = path.startsWith(namespaceSeparator);
        const parts = (absolute ? path.slice(widthOfSeparator) : path).split(namespaceSeparator);
        const firstSeparator = path.indexOf(namespaceSeparator);
        if (scopeKeyword && /[^\x00-\x7f]/.test(namespaceSeparator))
          return fail('This Unicode separator is outside the bare namespace scope grammar.',
            'Use this path on a Class declaration or choose an ASCII separator for the scope.', {
              location: { ...location, column: location.column + offset + firstSeparator },
            });
        let position = offset + (absolute ? widthOfSeparator : 0);
        for (const part of parts) {
          if (!syntax.segment.test(part)) return fail('A namespace path needs a nonempty name at each separator.',
            'Write a dot-separated path such as Warehouse.Intake with a name on each side.', {
              location: { ...location, column: location.column + (scopeKeyword ? Math.max(offset, position - widthOfSeparator) : offset) },
            });
          position += part.length + widthOfSeparator;
        }
        // PlantUML Class, “Automatic package creation”. Use the regular
        // declaration grammar for the leaf and keep all physical columns.
        // https://plantuml.com/class-diagram
        const leaf = parts.at(-1)!;
        const token = quoted ? '"' + leaf + '"' : leaf;
        const width = path.length - leaf.length;
        value = value.slice(0, offset) + ' '.repeat(width) + token + value.slice(offset + width + token.length);
        explicitPath = { parts, offset, absolute, enclosing: scope, quoted: quoted !== null };
      }
    }
    if (scopeKeyword) {
      value = 'package  ' + value.slice('namespace'.length);
      const declaration = structuralDeclaration(value, false, namespaceSeparator !== '.');
      if (!declaration || declaration.issue) return fail('Expected a namespace name or a quoted display name followed by an alias.',
        'Write namespace Warehouse { or namespace "Warehouse services" as Warehouse {.', {
          location: { ...location, column: location.column + scopeKeyword[0].length },
        });
      if (declaration.tail === undefined) return fail('A namespace declaration requires a brace body.',
        'Put the opening brace after the namespace name, then close it on a separate line.', {
          location: { ...location, column: location.column + value.length }, expected: ['{'],
        });
      if (declaration.tail.endsWith('}')) return fail('A native namespace scope requires separate brace lines.',
        'Put the closing brace on its own line.', {
          location: { ...location, column: location.column + value.lastIndexOf('{', value.length - declaration.tail.length - 1) },
        });
    }
    if (explicitPath) {
      const origin = { ...location, column: location.column + explicitPath.offset };
      // An authored scope restores its enclosing scope at the brace.
      // A classifier uses the temporary parents for its declaration.
      const root = explicitPath.absolute || !scopeKeyword && usesExistingRoot(explicitPath.parts);
      const conflict = enterNamespaceOwners(explicitPath.parts, origin, root, false, Boolean(descriptionPathKeyword));
      if (conflict) return fail(`The namespace segment "${conflict}" resolves to another element.`,
        'Use an unambiguous namespace prefix for this declaration.', { location: origin });
    }

    const extendedNames = extendedEndpoints || descriptionDiagram && value.includes('"') ||
      namedPackageScope && (qualifiedNamespaceInStatement.test(value) || syntax.inStatement.test(value)) || classRows && /::|"/.test(value);
    // PlantUML Description arrows use the first unquoted colon after
    // their target to start a caption. Keep a second colon in the text,
    // including when qualified namespace paths use the same characters.
    // https://plantuml.com/deployment-diagram
    const descriptionCaption = descriptionDiagram && value.includes('::')
      ? descriptionCaptionedRelationship.exec(value) : undefined;
    const descriptionFields = descriptionCaption?.groups;
    const descriptionHasCaption = descriptionFields?.label !== undefined &&
      (descriptionFields.label.startsWith(':') || descriptionFields.right?.startsWith('"'));
    let connection: StructuralConnection | undefined = descriptionCaption && descriptionHasCaption ? { tokens: descriptionCaption }
      : readStructuralConnection(value, extendedNames, configuredNamespace, type === 'state');
    // PlantUML Class “Changing arrows orientation” allows a direction
    // prefix to touch the target. Try its full span before accepting a
    // dotted shaft whose unspaced target can also look like a namespace.
    // https://plantuml.com/class-diagram#5a6e75f1261e3d91
    if (classRows && !descriptionDiagram && (!connection || /^\.+$/.test(connection.tokens.groups!.arrow!))) {
      const tokens = compactTerminalRelationship.exec(value);
      if (tokens) connection = { tokens };
    }
    let relationshipUrl: { link: Hyperlink; at: SourceLocation } | undefined;
    if (!connection) {
      const decorated = relationshipLinkPrefix(value, extendedNames, configuredNamespace, type === 'state');
      if (decorated) {
        const { opening, prefix } = decorated;
        const at = (offset: number) => ({ ...location, column: location.column + offset });
        const parsed = readSourceHyperlink(value, opening, at);
        if ('issue' in parsed) return fail(parsed.issue.message, parsed.issue.hint, parsed.issue);
        value = padHyperlinkClause(value, opening, parsed.end);
        connection = readStructuralConnection(value, extendedNames, configuredNamespace, type === 'state');
        if (!connection) return fail('Malformed relationship decoration.',
          'Use one [[URL]] after the second endpoint and place any caption after a colon.', {
            location: at(prefix.indices!.groups!.arrow![0]),
          });
        relationshipUrl = { link: parsed.link, at: at(opening) };
      }
    }
    if (!connection && classRows) {
      const rowStart = rowLinkStart.exec(value);
      if (rowStart && rowLinkArrow.test(value)) {
        const [prefix, owner, fragment] = rowStart;
        const colon = { ...location, column: location.column + owner!.length };
        if (owner!.startsWith('"')) return fail('A row-link owner cannot be quoted in a Class view.',
          'Give the row owner a source alias and use Alias::key.', { location: colon });
        if (fragment === undefined) return fail('A classifier member statement needs whitespace before :.',
          'Write Owner : member; colons inside classifier bodies and State descriptions keep their own syntax.', { location: colon });
        const rest = value.slice(prefix.length);
        const skipped = rest.length - rest.trimStart().length;
        return fail('Expected a graph relationship arrow.', 'Use --, -->, ..>, *--, o--, <|-- or <|.. .', {
          location: { ...location, column: location.column + prefix.length + skipped }, expected: ['relationship arrow'],
        });
      }
    }
    const qualifiedMember = !connection && classRows && namespaceSeparator === '.' && qualifiedMemberStatement.exec(value);
    const member = !connection && (qualifiedMember || memberStatement.exec(value));
    const descriptionCommand = !connection && !member ? stateDescriptionCommand.exec(value) : undefined;
    if (descriptionCommand) {
      if (descriptionCommand[0].length !== value.length) return fail('Unexpected text after a State description command.',
        'Use hide empty description or show empty description on its own line.', {
          location: { ...location, column: location.column + descriptionCommand[0].length },
        });
      // PlantUML State “Change state rendering” makes this a view-wide
      // policy, even when the command is written inside a State body.
      // https://plantuml.com/state-diagram
      stateDescription = { mode: descriptionCommand[1]!.toLowerCase() === 'hide' ? 'nonempty' : 'always', location };
      continue;
    }
    if (!connection && !member) {
      const parent = scope.at(-1);
      const owner = parent && nodes[parent.index];
      const view = readMemberView(value, location, (name, quoted) => {
        const port = resolvePortView(name);
        if (port) return port;
        if (namedPackageScope) {
          // PlantUML Class “Hide attributes, methods...”: a member
          // filter binds its name at the current statement. Use the
          // same namespace order as relationships, with an ambiguity
          // diagnostic because a view command cannot introduce a node.
          // https://plantuml.com/class-diagram
          const separator = namespaceSeparator === '\\' ? '\\\\' : namespaceSeparator;
          const absolute = separator !== false && name.startsWith(separator);
          const path = absolute ? name.slice(separator.length) : name;
          const parts = separator ? path.split(separator) : [path];
          if (parts.some(part => !part.trim())) return {
            error: 'A qualified name has an empty segment.',
            hint: 'Supply a name on both sides of each separator.',
          };
          const scoped = findRelativePath(parts, absolute ? undefined : currentOwner());
          if (scoped || absolute || parts.length > 1) return scoped;
          if (repeatedShortNames.has(name)) return {
            error: `Ambiguous view target ${JSON.stringify(name)}.`,
            hint: 'Use the fully qualified name of the element whose member area should change.',
            expected: ['qualified name'],
          };
          const id = sourceNames.get(name) ?? name;
          return ids.has(id) ? id : undefined;
        }
        if (ids.has(name)) return name;
        if (quoted) {
          return sourceNames.get(name) ?? nodes.find(node => node.qualifiedName?.join('.') === name)?.id;
        }
      }) ?? readWholeElementView(value, location, owner && sourcePath(owner));
      if (view && 'error' in view) return fail(view.error, view.hint,
        { location: view.location, code: view.code ?? 'text-syntax', expected: view.expected });
      if (view && 'warning' in view) {
        diagnostics.push(withSourceContext({ severity: 'warning', code: 'text-notation-noop', path: '$',
          message: view.warning, hint: view.hint, location: view.location }, lines));
        continue;
      }
      if (view) {
        views.push(view);
        continue;
      }
      const url = readSourceUrlDirective(value, offset => ({ ...location, column: location.column + offset }));
      if (url && 'issue' in url) return fail(url.issue.message, url.issue.hint, url.issue);
      if (url) {
        const identity = sourceIdentity(url.target);
        const id = sourceNames.get(identity) ?? identity;
        if (portNames.has(id)) {
          pageStyles.noteHyperlink();
          diagnostics.push(withSourceContext({
            severity: 'warning', code: 'text-notation-noop', path: '$', location: url.linkAt,
            message: 'Port URL directives have no native hyperlink effect.',
            hint: 'Use canonical port.link to create a clickable boundary port.',
          }, lines));
          continue;
        }
        const target = ids.get(id);
        if (target === undefined) return fail('A URL directive needs an earlier element or port declaration or reference.',
          'Declare or reference this element before setting its URL.', { location: url.targetAt });
        // PlantUML “Using Hyperlinks”, Links with explicit URL directive:
        // update the previously declared or referenced identity in
        // source order, including the origin of its current link.
        // https://plantuml.com/link
        nodes[target]!.link = url.link;
        pageStyles.bindHyperlink(`nodes.${target}.link`, url.link, url.linkAt);
        continue;
      }
    }
    const uml = !connection && !member
      ? readUmlEditionDeclaration(value, location, lines, sourceMap, scope.length !== 0) : undefined;
    if (uml) {
      if ('diagnostic' in uml) return { ok: false, diagnostics: [uml.diagnostic] };
      umlVersion = uml.edition;
      continue;
    }
    // PlantUML Deployment, “Mixing Deployment ... within a Class or Object
    // diagram” (https://plantuml.com/deployment-diagram) defines both spellings.
    if ((mixed || type === 'component' || type === 'deployment') && /^allow_?mixing$/i.test(value)) {
      if (!mixed && scope.length) return fail('Allow mixing at diagram scope.', 'Move allowmixing outside the element block.');
      if (nativeClassifierPorts && precedingBoundaryPort && !mixingDirective && !hasHeader) return fail(
        'The mixing directive must precede description/state declarations.',
        'Move allowmixing before the first port, description or state declaration; it may follow ordinary class declarations.');
      mixingDirective = location;
      if (mixed) sourceMap.mixedView = location;
      continue;
    }
    const orientation = !connection && !member ? structuralSheetDirection(value) : undefined;
    if (orientation) {
      sheetDirection = orientation;
      sourceMap.direction = location;
      continue;
    }
    if (scope.length === 0 && sizing.read(value, location)) continue;
    const styleEnd = pageStyles.readBlock(index, location);
    if (styleEnd !== undefined) {
      if (pageStyles.error) return { ok: false, diagnostics: [...pageStyles.diagnostics, pageStyles.error] };
      index = styleEnd;
      continue;
    }
    if ((!connection && pageStyles.readTheme(value, location)) || pageStyles.read(value, location)) {
      if (pageStyles.error) return { ok: false, diagnostics: [pageStyles.error] };
      continue;
    }
    const annotationEnd = !connection ? annotations.read(index, location) : undefined;
    if (annotationEnd !== undefined) {
      if (annotations.error) return { ok: false, diagnostics: [annotations.error] };
      index = annotationEnd;
      continue;
    }
    // Classifier and State readers can use mainframe as a relationship
    // endpoint. Description readers give the spaced command precedence.
    if (((descriptionReader && !mixingDirective) || !connection) && mainframe.read(value, location)) {
      if (mainframe.error) return { ok: false, diagnostics: [mainframe.error] };
      continue;
    }
    const style = readComponentStyle(lines, index, (statement, at, stereotype) => pageStyles.readComponentArrowFont(statement, at, stereotype));
    if (style) {
      if (pageStyles.error) return { ok: false, diagnostics: [...pageStyles.diagnostics, pageStyles.error] };
      if ('error' in style) return { ok: false, diagnostics: [style.error] };
      componentStyles.push(...style.rules);
      diagnostics.push(...style.warnings);
      index = style.lastLine;
      continue;
    }

    if (value === '}' && scope.length) {
      const parent = scope.pop()!;
      if (parent.restore) scope = parent.restore;
      if (!expanded.has(parent.index)) markEmptyScope(parent.index, parent.brace);
      continue;
    }

    if (type === 'state' && !body && (value === '--' || value === '||')) {
      const frame = scope.at(-1);
      const owner = frame && nodes[frame.index];
      if (!frame || owner?.kind !== 'state') return fail('Concurrent-region separators require a composite state block.',
        'Put -- or || between regions inside state Name { ... }.');
      // PlantUML State, “Concurrent state [--, ||]”. Only the first
      // separator selects orientation. The unnamed Regions have
      // independent physical ownership but share the enclosing source
      // namespace (UML 2.5.1 §§14.2.3.2 and 14.2.4.4.1).
      // https://plantuml.com/state-diagram
      // https://www.omg.org/spec/UML/2.5.1/PDF
      const lastElement = lastGraphElement;
      const addRegion = (at: SourceLocation) => {
        let id: string;
        do id = '_text_region_' + nextSourceId++;
        while (ids.has(id));
        const index = addNode(id, at, '', 'region');
        stateDeclarations.add(index);
        return index;
      };
      delete frame.stateRegion;
      if (owner.regionLayout === undefined) {
        owner.regionLayout = value === '--' ? 'stacked' : 'side-by-side';
        sourceMap['nodes.' + frame.index + '.regionLayout'] = location;
        const first = nodes[addRegion(frame.location)]!;
        for (const node of nodes) if (node !== first && node.parent === owner.id) node.parent = first.id;
      }
      frame.stateRegion = addRegion(location);
      lastGraphElement = lastElement;
      continue;
    }

    const port = !connection && readPortDeclaration(value, location);
    if (port) {
      const parent = scope.at(-1);
      if (!parent) return fail('Ports must be declared inside an owning element block.',
        'Put port input inside a component/node block. Native Class-body port rows are members; use JSON/builders for Class-owned ports.');
      const owner = nodes[parent.index]!;
      // PlantUML Deployment shares rectangle syntax with the Use Case
      // reader. An actual owned port selects the visual contour on this
      // scope. Other rectangles keep their established reader identity.
      // https://plantuml.com/deployment-diagram#76402ab93d6541bf
      if (owner.kind === 'system') {
        owner.kind = 'group';
        owner.descriptionShape = 'rectangle';
        const key = `nodes.${parent.index}`;
        sourceMap[`${key}.kind`] = sourceMap[`${key}.descriptionShape`] = parent.location;
      }
      const boundary = isBoundaryPortOwner(owner);
      if (!portReader || !boundary && !umlPortOwners.has(owner.kind)) return fail('This element does not support boundary port declarations.',
        'Use a Component or Node block for a UML Port, or a supported deployment container for a visual anchor.');
      if ('issue' in port) return fail(port.issue.message, port.issue.hint, { location: port.issue.location, code: port.issue.code });
      if (boundary && nativeClassifierPorts && !hasHeader && !mixingDirective) {
        if (!mixed) return fail('Container ports in Class/Object/State source require allowmixing.',
          'Add allowmixing or allow_mixing before the first port/description/state declaration, or use a separate component/deployment diagram.');
        precedingBoundaryPort = true;
      }
      const reference = sourceNameId(port.identity);
      const prior = portNames.get(reference);
      if (prior && prior.keyword !== port.keyword && (prior.declarationOwner === owner || boundary || isBoundaryPortOwner(prior.owner)))
        return fail('A reopened port must retain its declaration kind.',
        'Repeat the same port, portin or portout keyword, or use a distinct name.');
      const existing = ids.get(reference);
      if (existing !== undefined && declaredNodes.has(existing)) return fail(`Duplicate element/port alias "${port.identity}".`,
        'Use a distinct alias for each element and port.', { location: port.nameAt });
      const canonicalOwner = prior?.owner ?? owner;
      const boundaryIdentity = isBoundaryPortOwner(canonicalOwner);
      const slot = prior?.index ?? canonicalOwner.ports.length;
      const previous = canonicalOwner.ports[slot];
      let id = previous?.id ?? port.id;
      while (!id || (!prior && canonicalOwner.ports.some(current => current.id === id))) id = `_text_port_${nextPortId++}`;
      const tags = [...new Set([...(previous?.tags ?? []), ...port.metadata.tags.keys()])];
      const marks = port.metadata.stereotypes;
      let single = previous?.stereotype;
      let ordered = previous?.stereotypes;
      if (marks) {
        const first = marks.length === 1 ? marks[0]!.value : undefined;
        single = typeof first === 'string' ? first : undefined;
        ordered = single === undefined && marks.length > 0 ? marks.map(mark => mark.value) : undefined;
      }
      canonicalOwner.ports[slot] = {
        id, side: port.side, ...(boundaryIdentity && { notation: 'boundary' }), ...(port.label && { label: port.label.display.text }),
        ...(port.paint?.style && { style: port.paint.style }),
        ...(tags.length && { tags }), ...(single !== undefined && { stereotype: single }),
        ...(ordered && { stereotypes: ordered }),
      };
      portNames.set(reference, { owner: canonicalOwner, declarationOwner: owner, index: slot, keyword: port.keyword, identity: port.identity, at: port.nameAt });
      const path = `nodes.${ids.get(canonicalOwner.id)!}.ports.${slot}`;
      if (prior) for (const key of Object.keys(sourceMap)) {
        if (key === `${path}.label` || key.startsWith(`${path}.label.`) || key.startsWith(`${path}.style.`)
          || marks && (key === `${path}.stereotype` || key.startsWith(`${path}.stereotypes.`))) delete sourceMap[key];
      }
      sourceMap[path] = sourceMap[`${path}.side`] = location;
      if (boundaryIdentity) sourceMap[`${path}.notation`] = location;
      sourceMap[`${path}.id`] = port.nameAt;
      if (port.label) {
        mapInlineDisplay(sourceMap, `${path}.label`, port.label.display);
        sourceMap[`${path}.label`] = port.label.at;
      }
      tags.forEach((tag, index) => {
        const at = port.metadata.tags.get(tag);
        if (at) sourceMap[`${path}.tags.${index}`] = at;
      });
      marks?.forEach(({ location }, index) => {
        sourceMap[single === undefined ? `${path}.stereotypes.${index}` : `${path}.stereotype`] = location;
      });
      for (const warning of port.metadata.warnings) diagnostics.push(withSourceContext(warning, lines));
      if (port.paint) {
        for (const [property, at] of Object.entries(port.paint.origins)) sourceMap[`${path}.style.${property}`] = at;
        for (const warning of port.paint.warnings) diagnostics.push(withSourceContext(warning, lines));
      }
      // PlantUML 1.2026.8 accepts the URL on a Deployment port without
      // a link on the square or caption. Report it after the ordinary
      // metadata and paint warnings, at the original opening bracket.
      // https://plantuml.com/deployment-diagram#76402ab93d6541bf
      // https://plantuml.com/link
      if (port.metadata.hyperlinkAt) {
        pageStyles.noteHyperlink();
        diagnostics.push(withSourceContext({
          severity: 'warning', code: 'text-port-paint-noop', path: '$', location: port.metadata.hyperlinkAt,
          message: 'Port declaration URLs have no native hyperlink effect.',
          hint: 'Use canonical port.link to create a clickable boundary port.',
        }, lines));
      }
      continue;
    }

    const opening = !connection && !member ? elementLinkOpening(value) : undefined;
    const elementUrl = opening === undefined ? undefined
      : readDeclarationHyperlink(value, opening, offset => ({ ...location, column: location.column + offset }));
    if (elementUrl && 'issue' in elementUrl) return fail(elementUrl.issue.message, elementUrl.issue.hint, elementUrl.issue);
    if (elementUrl) value = elementUrl.statement;
    const bindElementLink = (index: number) => {
      if (!elementUrl) return;
      nodes[index]!.link = elementUrl.link;
      pageStyles.bindHyperlink(`nodes.${index}.link`, elementUrl.link, elementUrl.location);
    };
    const braceLocation = (tail: string) => ({
      ...location, column: location.column + value.lastIndexOf('{', value.length - tail.length - 1),
    });
    const implicitRoleIssue = (id: string, nameColumn: number) => {
      const prior = ids.get(id);
      const role = prior === undefined ? undefined : implicitDescriptionRoles.get(prior);
      return role ? hyperlinkIssue(offset => ({ ...location, column: location.column + offset }), nameColumn,
        `This declaration cannot replace the earlier ${role} identity of "${id}".`,
        'Declare the intended kind before its first use, or use a different alias; only compatible classifier kinds can replace one another.') : undefined;
    };
    const declare = (kind: NodeKind, id: string, isAbstract: boolean, tail: string | undefined, label?: string, nameColumn = 0) => {
      const incompatible = implicitRoleIssue(id, nameColumn);
      if (incompatible) return incompatible;
      const prior = ids.get(id);
      if (prior !== undefined && nodes[prior]?.kind === 'note') return hyperlinkIssue(
        offset => ({ ...location, column: location.column + offset }), nameColumn,
        'This declaration cannot replace the earlier classifier identity of "' + id + '".',
        'Use a different alias for the classifier or the note.');
      const index = addNode(id, location, label, kind);
      if (prior !== undefined) includeInLayoutGroups(id, { ...location, column: location.column + nameColumn });
      declaredNodes.add(index);
      const node = nodes[index]!;
      node.kind = kind;
      const forward = implicitQualifiedEndpoints.delete(index);
      if (forward && label === undefined) delete node.label;
      const inferredOwner = kind === 'package' && inferredNamespaceOwners.delete(index);
      if (forward || explicitPath || kind === 'package' && (scopeKeyword || inferredOwner))
        sourceMap[`nodes.${index}.kind`] = location;
      if (node.qualifiedName && (scopeKeyword || scope.some(frame => nodes[frame.index]?.kind === 'package'))) {
        const nameAt = { ...location, column: location.column + (explicitPath?.offset ?? nameColumn) };
        if (forward) sourceMap[`nodes.${index}.qualifiedName`] = nameAt;
        else sourceMap[`nodes.${index}.qualifiedName`] ??= nameAt;
      }
      bindElementLink(index);
      if (type === 'state' && (kind === 'state' || kind === 'group') && !stateDeclarations.has(index)) {
        stateDeclarations.add(index);
        sourceMap[`nodes.${index}`] = sourceMap[`nodes.${index}.kind`] = location;
        const parent = containmentIndex();
        if (parent !== undefined) {
          node.parent = nodes[parent]!.id;
          expanded.add(parent);
        } else delete node.parent;
      }
      if (isAbstract && kind !== 'object' && kind !== 'package') node.abstract = true;
      else delete node.abstract;
      if (tail === undefined) return { index };
      if (kind !== 'class' && containerKinds.has(kind)) {
        const brace = braceLocation(tail);
        if (tail.trim() === '}') markEmptyScope(index, brace);
        else {
          pageStyles.capturePackageStyle(location);
          scope.push({ index, location, brace, ...(explicitPath && { restore: explicitPath.enclosing }) });
        }
        return { index };
      }
      const sameLine = tail.endsWith('}');
      const row = sameLine ? tail.slice(0, -1).trim() : tail;
      const starts = { ...location, column: location.column + value.length - tail.length };
      if (!sameLine) {
        if (row.includes('[[[')) return hyperlinkIssue(() => starts, 0, `Unexpected text "${row}".`,
          'Use the documented statement syntax; put declarations on separate lines.');
        body = { index, location };
      }
      const result = row ? addMember(index, row, starts) : undefined;
      return result ?? { index };
    };
    const redeclaration = (id: string, previous: NodeKind | 'classifier' | NonNullable<DiagramNode['objectNotation']>, at: SourceLocation) => fail(
      `This declaration cannot replace the earlier ${previous} identity of "${id}".`,
      'Declare the intended kind before its first use, or use a different alias; only compatible classifier kinds can replace one another.',
      { location: at });
    /** PlantUML Class, “Declarative element” and “Extends and implements”.
     * A mixed stencil that follows a provisional clause supplier updates
     * display at the earlier Class identity. A compatible classifier
     * declaration can still determine the supplier's semantic type.
     * https://plantuml.com/class-diagram */
    const forwardMixedClass = (id: string, written = id): boolean =>
      mixed && !ids.has(id) && earlierClauseSuppliers.has(localNameKey(currentOwner(), written));
    const retainEarlierFactory = () => diagnostics.push(withSourceContext({
      severity: 'warning', code: 'text-notation-noop', path: '$', location,
      message: 'The later declaration updates presentation while retaining the first element kind and silhouette.',
      hint: 'Declare the intended supplier before referencing it in an inheritance clause.',
    }, lines));
    const dataHeader = !connection && !member && (readJsonHeader(value, location) ?? readMapHeader(value, location, namespaceSeparator));
    if (dataHeader) {
      if ('issue' in dataHeader) return fail(dataHeader.issue.message, dataHeader.issue.hint!, {
        location: dataHeader.issue.location ?? location, ...(dataHeader.issue.code && { code: dataHeader.issue.code }),
      });
      const isMap = 'mapBody' in dataHeader;
      const panel = isMap ? 'map' : 'json';
      const dataName = isMap ? 'Map' : 'JSON';
      if (type !== 'class' && type !== 'object') return fail(`${dataName} requires a Class or Object source view.`,
        'Put the data declaration in its own Class or Object diagram.', { code: 'text-unsupported' });
      const depth = scope.length;
      const literalIdentity = isMap && dataHeader.quotedIdentity;
      const segments = literalIdentity ? [dataHeader.name] : dataHeader.name.split('.');
      const id = literalIdentity ? sourceNameId(dataHeader.name) : segments.at(-1)!;
      // Qualified data panel names introduce package scopes independently
      // of their keys. Earlier implicit endpoints can take the declared kind.
      for (const segment of segments.slice(0, -1)) {
        const owner = addNode(segment, dataHeader.nameAt, undefined, 'package');
        if (nodes[owner]!.kind !== 'package') return redeclaration(segment, nodes[owner]!.kind, dataHeader.nameAt);
        declaredNodes.add(owner);
        scope.push({ index: owner, location: dataHeader.nameAt });
      }
      if (forwardMixedClass(id, dataHeader.name)) return redeclaration(id, 'classifier', dataHeader.nameAt);
      const previous = ids.get(id);
      if (previous !== undefined && declaredNodes.has(previous)) {
        const node = nodes[previous]!;
        if (isMap && dataHeader.clauses.length && !dataHeader.emptyBody && node.objectNotation === 'map') {
          recordClauses(node.id, dataHeader.nameAt, location, dataHeader.clauses, Boolean(node.mapEntries?.length));
          scope.length = depth;
          continue;
        }
        return redeclaration(id, node.objectNotation ?? node.kind, dataHeader.nameAt);
      }
      if (isMap && dataAttachments.some(attachment => attachment.id === id))
        return redeclaration(id, 'classifier', dataHeader.nameAt);
      const slot = addNode(id, location, dataHeader.label?.text ?? (segments.length > 1 ? dataHeader.name : undefined), 'object');
      declaredNodes.add(slot);
      const key = `nodes.${slot}`;
      const node = nodes[slot]!;
      node.kind = 'object';
      node.objectNotation = panel;
      const owner = scope.at(-1);
      if (owner) {
        const parent = nodes[owner.index]!;
        node.parent = parent.id;
        node.qualifiedName = [...parent.qualifiedName ?? [parent.id], literalIdentity ? dataHeader.name : id];
        expanded.add(owner.index);
      } else {
        delete node.parent;
        if (literalIdentity && id !== dataHeader.name) node.qualifiedName = [dataHeader.name];
        else delete node.qualifiedName;
      }
      if (isMap) recordClauses(id, dataHeader.nameAt, location, dataHeader.clauses);
      scope.length = depth;
      sourceMap[key] = sourceMap[`${key}.kind`] = sourceMap[`${key}.objectNotation`] = location;
      sourceMap[`${key}.id`] = dataHeader.nameAt;
      if (dataHeader.label) mapInlineDisplay(sourceMap, `${key}.label`, dataHeader.label);
      if (isMap) {
        const map = readMapBody(lines, index, location, dataHeader.mapBody, `${key}.mapEntries`, sourceMap, name => {
          const target = name.includes('.')
            ? nodes.findIndex(candidate => sourcePath(candidate).join('.') === name) : ids.get(name);
          if (target !== undefined && declaredNodes.has(target)) return nodes[target]!.id;
        });
        if ('issue' in map) return fail(map.issue.message, map.issue.hint!, { location: map.issue.location });
        node.mapEntries = map.entries;
        diagnostics.push(...map.diagnostics);
        for (const { key: entry, target, keyAt, targetAt, arrowAt, shaftLength } of map.links) {
          const self = id === target;
          const length = !self && shaftLength > 2 ? shaftLength : undefined;
          const edgePath = `edges.${edges.length}`;
          const edge: DiagramEdge = {
            from: id, to: target, fromEntry: entry, kind: 'dependency', style: { line: 'solid' },
            layout: { direction: self || shaftLength === 1 ? 'right' : 'down', priority: 'normal',
              ...(length !== undefined && { length }) },
          };
          edges.push(edge);
          mapRowLinks.add(edge);
          sourceMap[edgePath] = keyAt;
          for (const field of ['from', 'fromEntry', 'kind', 'trigger', 'guard', 'effect']) sourceMap[`${edgePath}.${field}`] = keyAt;
          sourceMap[`${edgePath}.to`] = targetAt;
          for (const field of ['layout', 'layout.direction', 'layout.priority', 'style', 'style.line'])
            sourceMap[`${edgePath}.${field}`] = arrowAt;
          if (length !== undefined) sourceMap[`${edgePath}.layout.length`] = arrowAt;
        }
        index = map.end;
        continue;
      }
      if (dataHeader.stereotype) {
        node.stereotype = dataHeader.stereotype.value;
        sourceMap[`${key}.stereotype`] = dataHeader.stereotype.at;
      }
      if (dataHeader.background) {
        const { value, at, stops } = dataHeader.background;
        node.style = { background: value };
        sourceMap[`${key}.style`] = sourceMap[`${key}.style.background`] = at;
        if (stops) for (const [index, field] of ['from', 'to'].entries())
          sourceMap[`${key}.style.background.${field}`] = { ...at, column: at.column + stops[index]! };
      }
      const data = readJsonBody(lines, index, dataHeader.dataColumn, `${key}.jsonData`, sourceMap);
      if ('issue' in data) return fail(data.issue.message, data.issue.hint!, {
        location: data.issue.location ?? location, ...(data.issue.code && { code: data.issue.code }),
      });
      node.jsonData = data.data;
      index = data.end;
      continue;
    }

    // PlantUML Class, Association diamonds. The short form only names
    // the symbol. The long declaration shares aliases and clauses with
    // ordinary Class declarations. UML 2.5.1 §11.5.4 separates the
    // n-ary Association diamond from a classifier member compartment.
    // https://plantuml.com/class-diagram
    // https://www.omg.org/spec/UML/2.5.1/PDF
    if (/^<>(?:\s|$)/.test(value) && (type === 'class' || type === 'object')) {
      const shorthand = /^<>\s+([A-Za-z_][\w-]*)$/d.exec(value);
      const offset = shorthand?.indices?.[1]?.[0] ?? value.match(/^<>\s*/)?.[0].length ?? 2;
      const at = { ...location, column: location.column + offset };
      if (!shorthand) return fail('The <> shorthand accepts a stable name only.',
        'Write <> Name, or use diamond Name for aliases and inheritance clauses.', { location: at });
      const rawName = shorthand[1]!;
      const id = scopedDeclarationId(rawName, rawName);
      const prior = ids.get(id);
      if (prior !== undefined && nodes[prior]!.classifierSymbol !== 'diamond')
        return redeclaration(id, nodes[prior]!.kind, at);
      if (forwardMixedClass(id, rawName)) return redeclaration(id, 'classifier', at);
      const declared = declare('association', id, false, undefined, undefined, offset);
      if ('issue' in declared) return failMember(declared);
      nodes[declared.index]!.classifierSymbol = 'diamond';
      if (id !== rawName) retainScopedName(declared.index, rawName, at);
      sourceMap[`nodes.${declared.index}.classifierSymbol`] = location;
      continue;
    }

    const visualScopeReader = !mixed && (type === 'class' || type === 'object' || type === 'package' && !hasHeader);
    const useCase = mixed || visualScopeReader || descriptionDiagram ? readUseCaseDeclaration(value) : undefined;
    const typedDescriptionElement = type === 'deployment' &&
      (useCase?.kind === 'actor' || portReader && useCase?.kind === 'usecase');
    const requireMixing = () => fail('Mixed classifiers/objects and description/state elements require allowmixing.',
      'Add allowmixing or allow_mixing before the first description/state declaration.');
    if (visualScopeReader && (useCase?.kind === 'usecase' || useCase?.businessOffset !== undefined)) return requireMixing();
    if (useCase && (mixed || type === 'use-case' || peopleContours || typedDescriptionElement) &&
        !(peopleContours && useCase.kind === 'system')) {
      const id = useCase.alias ?? sourceNameId(useCase.name);
      const retained = forwardMixedClass(id, useCase.alias ?? useCase.name);
      const stencil = !retained && (mixed || peopleContours) && useCase.kind !== 'system'
        ? useCaseDescriptionShape(useCase.kind, useCase.businessOffset !== undefined) : undefined;
      const prior = ids.get(id);
      const earlier = prior === undefined ? undefined : nodes[prior]!;
      // An inferred ordinary shorthand has the plain contour even
      // though its canonical node can omit descriptionShape.
      if (stencil && earlier && !implicitDescriptionRoles.has(prior!) &&
          (earlier.kind !== useCase.kind || (earlier.descriptionShape ?? earlier.kind) !== stencil)) {
        return fail(`This declaration cannot replace the earlier description identity of "${id}".`,
          'Declare the intended kind before its first use, or use a different alias; only compatible classifier kinds can replace one another.', {
            location: { ...location, column: location.column + useCase.nameOffset },
          });
      }
      // A stable delimited code is already its own display text. A human
      // caption and an explicit alias keep separate display and identity.
      const caption = (stencil || retained) && (mixed || !useCase.keyword) && useCase.alias === undefined && id === useCase.name
        ? undefined : useCase.label;
      const declared = declare(retained ? 'class' : useCase.kind, id, false, useCase.tail, caption, useCase.nameOffset);
      if ('issue' in declared) return failMember(declared);
      const { index } = declared;
      const key = `nodes.${index}`;
      const node = nodes[index]!;
      if (retained) retainEarlierFactory();
      if (stencil || type === 'use-case' && earlier) sourceMap[key + '.kind'] = location;
      if (stencil) {
        node.descriptionShape = stencil;
        sourceMap[key + '.descriptionShape'] = { ...location, column: location.column + (useCase.businessOffset ?? 0) };
      }
      if (useCase.stereotype) {
        node.stereotype = useCase.stereotype.label;
        sourceMap[key + '.stereotype'] = { ...location, column: location.column + useCase.stereotype.offset };
      }
      if (caption !== undefined || stencil && useCase.keyword) {
        const at = { ...location, column: location.column + useCase.offset };
        sourceMap[key + '.label'] = at;
        if (id !== useCase.name && useCase.alias === undefined) {
          node.qualifiedName = [...node.qualifiedName?.slice(0, -1) ?? [], useCase.name];
          sourceMap[key + '.qualifiedName'] = at;
        }
      }
      continue;
    }

    const deployed = deploymentDeclaration.exec(value);
    if (deployed && (mixed || type === 'deployment' || type === 'component' && deployed[1]?.toLowerCase() === 'artifact' ||
        visualScopeReader && deployed[1]?.toLowerCase() === 'node')) {
      const [, keyword, rawLabel, alias, name, qualifier, tail] = deployed;
      if (visualScopeReader && tail === undefined) return fail('A visual container in Class/Object source requires a brace body.',
        'Add { ... } around its children, or {} to preserve an empty scope. Use allowmixing for an ordinary standalone description element.',
        { expected: ['{'] });
      if (tail?.trim() === '}' && !hasHeader) {
        return fail('This visual scope requires separate brace lines in the Class reader.',
          'Put the closing brace on its own line, or use an explicit Inkstick diagram declaration for inline scope extensions.',
          { location: { ...location, column: location.column + value.lastIndexOf('{') } });
      }
      const label = rawLabel?.replace(/\\(["\\])/g, '$1');
      const id = alias ?? name ?? sourceNameId(label!);
      const stereotype = qualifier?.trim();
      const isNode = keyword!.toLowerCase() === 'node';
      // PlantUML Deployment “Nesting” and “Alias” provide the declaration
      // shape. UML 2.5.1 §19.4.4 distinguishes ExecutionEnvironment;
      // the exact executionEnvironment keyword lowers to that model kind.
      const environment = isNode && stereotype === 'executionEnvironment';
      const retained = forwardMixedClass(id, alias ?? name ?? label);
      const kind = retained ? 'class' : visualScopeReader ? 'group' : isNode ? environment ? 'execution-environment' : 'device' : 'artifact';
      const nameColumn = deployed.indices![alias ? 3 : name ? 4 : 2]![0] - (alias || name ? 0 : 1);
      const declared = declare(kind, id, false, tail, label, nameColumn);
      if ('issue' in declared) return failMember(declared);
      const { index } = declared;
      const node = nodes[index]!;
      const labelColumns = deployed.indices![2];
      if (retained) retainEarlierFactory();
      if (!retained && (mixed || descriptionContours || visualScopeReader)) {
        // A description stencil selects the contour. Its kind already
        // carries the Device, ExecutionEnvironment, or Artifact identity.
        node.descriptionShape = isNode ? 'node' : 'artifact';
        sourceMap[`nodes.${index}.descriptionShape`] = location;
        const nameColumn = deployed.indices![4]?.[0];
        if (nameColumn !== undefined) sourceMap[`nodes.${index}.label`] = { ...location, column: location.column + nameColumn };
      }
      if (label && labelColumns) {
        const at = { ...location, column: location.column + labelColumns[0] - 1 };
        sourceMap[`nodes.${index}.label`] = at;
        if (!alias && id !== label) {
          node.qualifiedName = [...node.qualifiedName?.slice(0, -1) ?? [], label];
          sourceMap[`nodes.${index}.qualifiedName`] = at;
        }
      }
      const qualifierColumns = deployed.indices![5];
      if (!environment && stereotype && qualifierColumns) {
        node.stereotype = stereotype;
        sourceMap[`nodes.${index}.stereotype`] = { ...location, column: location.column + qualifierColumns[0] };
      }
      continue;
    }

    const bracket = readBracketComponent(value);
    if (bracket) {
      if (visualScopeReader) return requireMixing();
      if ('issue' in bracket && bracket.issue) return fail(bracket.issue.message, 'Close the Component stereotype group with >>.', {
        location: { ...location, column: location.column + bracket.issue.offset },
        ...(bracket.issue.unsupported && { code: 'text-unsupported' }),
      });
      const { label, alias, nameColumn, tail, labels } = bracket;
      const id = alias ?? sourceNameId(label);
      const declared = declare('component', id, false, tail, label, nameColumn);
      if ('issue' in declared) return failMember(declared);
      const node = nodes[declared.index]!;
      if (id !== label && !alias) node.qualifiedName ??= [label];
      if (labels.groups.length) {
        classifierLabels.set(node, { labels, location });
        applyClassifierLabels(node, declared.index, labels, location, sourceMap);
      }
      continue;
    }

    const circle = circleInterface.exec(value);
    if (circle && (type === 'component' || type === 'class')) {
      // PlantUML Component guide, “Interfaces”. An explicit () marks the
      // named circle. UML 2.5.1 §10.4.4 also supports circles in Class views.
      const [, rawLabel, alias, name] = circle;
      const columns = circle.indices![1];
      const at = columns && { ...location, column: location.column + columns[0] - 1 };
      // The quoted interface title uses the same display escapes as
      // an ordinary measured caption, including authored line breaks.
      const display = rawLabel !== undefined && at ? readInlineDisplay(`"${rawLabel}"`, at, true) : undefined;
      const label = display?.text;
      const sourceName = rawLabel !== undefined && at ? readInlineDisplay(`"${rawLabel}"`, at, true, 'name').text : name;
      const id = alias ?? sourceNameId(sourceName!);
      const nameColumn = circle.indices![alias ? 2 : name ? 3 : 1]![0] - (alias || name ? 0 : 1);
      const incompatible = implicitRoleIssue(id, nameColumn);
      if (incompatible) return failMember(incompatible);
      const prior = ids.get(id);
      if (prior !== undefined && nodes[prior]!.objectNotation === 'json')
        return redeclaration(id, 'json', { ...location, column: location.column + (circle.indices![2]?.[0] ?? circle.indices![3]?.[0] ?? 3) });
      if (forwardMixedClass(id, alias ?? sourceName)) return redeclaration(id, 'classifier',
        { ...location, column: location.column + nameColumn });
      const kind = type === 'component' ? 'provided-interface' : 'interface';
      const retainHeading = prior !== undefined && declaredNodes.has(prior) && nodes[prior]!.classifierSymbol === 'circle';
      const index = addNode(id, location, retainHeading ? undefined : label, kind);
      bindElementLink(index);
      declaredNodes.add(index);
      const node = nodes[index]!;
      node.kind = kind;
      node.classifierSymbol = 'circle';
      if (type === 'class') {
        node.interfaceNotation = 'circle';
        if (!retainHeading) setHeadingAlignment(index, prior === undefined ? display : undefined);
      }
      sourceMap[`nodes.${index}.classifierSymbol`] = location;
      if (!retainHeading && display && at) {
        const path = `nodes.${index}.label`;
        mapInlineDisplayOrigins(sourceMap, path, display);
        sourceMap[path] = at;
        if (!alias && id !== sourceName) {
          node.qualifiedName = [...node.qualifiedName?.slice(0, -1) ?? [], sourceName!];
          sourceMap[`nodes.${index}.qualifiedName`] = at;
        }
      }
      continue;
    }
    const visualStencil = visualScopeReader && /^(?:component|artifact)\s/i.test(value);
    const keyword = declarationKeyword(declarationHead.exec(value)?.[2]?.toLowerCase());
    const visibility = classifierVisibility(value);
    const classifierNotation = classifierNotationReader ? sourceClassifierNotation(keyword) : undefined;
    const box = classifierNotation ? undefined : boxStencilName(keyword);
    const circleDeclaration = keyword === 'circle';
    const diamondDeclaration = keyword === 'diamond';
    const stateFrame = type === 'state' && box === 'frame';
    // PlantUML Deployment, “Declaring element” and “Packages and nested
    // elements”. A Package declared in this description reader keeps its
    // UML namespace and selects the tabbed stencil. The Class scope
    // reader continues to use its ordinary Package drawing.
    // https://plantuml.com/deployment-diagram
    const descriptionPackage = descriptionContours && !visualScopeReader && /^package\s/i.test(value);
    const descriptionComponent = (mixed || structuralContours) && !visualScopeReader && /^component\s/i.test(value);
    const typedDescriptionInterface = descriptionInterface && /^interface\s/i.test(value);
    // PlantUML Class “Relations between classes” accepts a quoted
    // identity. Keep it available to later member view controls.
    // https://plantuml.com/class-diagram
    const nativeClassNames = type === 'class' && ['class', 'interface', 'enum', 'datatype'].some(name => name === keyword);
    const nativeObjectName = classRows && keyword === 'object';
    const nativeStateName = (type === 'state' || mixed) && keyword === 'state';
    const nativeComponentName = keyword === 'component';
    const declaration = box === 'entity' && !sharedPeopleDescription && !mixed ? undefined
      : structuralDeclaration(value, nativeClassNames || nativeObjectName || nativeStateName || nativeComponentName ||
        elementUrl !== undefined || visualStencil || box !== undefined || classifierNotation !== undefined ||
        descriptionPackage || descriptionComponent || typedDescriptionInterface || circleDeclaration || diamondDeclaration,
        namespaceSeparator !== '.', classRows && namespaceSeparator !== '::', namespaceSeparator);
    if (declaration?.issue) {
      const { issue } = declaration;
      return fail(issue.message, 'hint' in issue && issue.hint !== undefined ? issue.hint : 'Write one or more <<label>> groups before the member body.', {
        location: { ...location, column: location.column + issue.offset },
        ...('unsupported' in issue && issue.unsupported && { code: 'text-unsupported' }),
        ...('expected' in issue && Array.isArray(issue.expected) && { expected: issue.expected }),
      });
    }
    if (declaration) {
      const { rawLabel, labelColumn, nameColumn, tail, labels, template, statePaint, stateRow } = declaration;
      // PlantUML Class “Relations between classes” and “Newline”.
      // A quoted identity still matches the original spelling in a
      // relationship. Its heading decodes tab and newline controls after
      // the scanner has separated the alias and optional template.
      // https://plantuml.com/class-diagram
      // https://plantuml.com/newline
      const captionToken = declaration.trimHeading ? rawLabel?.trimStart() : rawLabel;
      const heading = captionToken === undefined || rawLabel === undefined || labelColumn === undefined ? undefined
        : readInlineDisplay(`"${captionToken}"`, {
          ...location, column: location.column + labelColumn - 1 + rawLabel.length - captionToken.length,
        }, true);
      const label = heading?.text ?? declaration.label;
      const literalName = namespaceSeparator !== '.' && declaration.id.includes('.') ||
        classRows && namespaceSeparator !== '::' && declaration.id.includes('::');
      const markedIdentity = declaration.id.startsWith('-');
      // A bare dash-prefixed classifier name with a template can also
      // look like a relationship decoration. An explicit alias keeps the
      // display and template grammar available.
      if (markedIdentity && template && !label && !declaration.quotedIdentity && !explicitPath)
        return fail('Malformed relationship decoration.', 'Give the classifier a quoted display name and a separate alias.', {
          location: { ...location, column: location.column + nameColumn },
        });
      const proposedId = declaration.quotedIdentity || literalName || markedIdentity ? sourceNameId(declaration.id) : declaration.id;
      const id = scopedDeclarationId(proposedId, declaration.id, Boolean(explicitPath && descriptionPathKeyword));
      if (portNames.has(id)) return fail(`Element alias "${id}" conflicts with a port alias.`,
        'Use a distinct alias or an explicit qualified element name.', { location: { ...location, column: location.column + nameColumn } });
      const prior = ids.get(id);
      const earlier = prior === undefined ? undefined : nodes[prior]!;
      const previousNotation = earlier?.classifierNotation;
      if (!earlier && declaration.kind === 'object' && earlierClauseSuppliers.has(localNameKey(currentOwner(), declaration.id)))
        return redeclaration(id, 'classifier', { ...location, column: location.column + nameColumn });
      const packageDeclaration = declaration.kind === 'package';
      const packageScope = packageDeclaration && tail !== undefined;
      const packagePromotion = packageScope && earlier && earlier.kind !== 'package' &&
        (memberSelectorOwner(earlier) || earlier.kind === 'association' || earlier.classifierSymbol !== undefined || earlier.objectNotation !== undefined);
      const retainedScope = packageScope && earlier && earlier.kind !== 'package' && containerKinds.has(earlier.kind) &&
        (expanded.has(prior!) || earlier.container);
      const activeRegion = scope.at(-1)?.stateRegion;
      if (type === 'state' && nativeStateName && prior !== undefined && declaredNodes.has(prior) && activeRegion !== undefined &&
          earlier?.parent !== nodes[activeRegion]!.id && earlier && sourceParent(earlier) === currentOwner()) {
        return fail('A state alias cannot be reused in another concurrent region.',
          'Use a distinct State alias in this region and reference the original alias from transitions.', {
            location: { ...location, column: location.column + nameColumn - (declaration.quotedIdentity ? 1 : 0) },
          });
      }
      if (earlier) {
        const at = { ...location, column: location.column + nameColumn - (declaration.quotedIdentity ? 1 : 0) };
        if (earlier.kind === 'package' && !packageDeclaration && declaredNodes.has(prior!))
          return redeclaration(id, 'package', at);
        if (declaration.kind === 'object' && earlier.kind === 'class' && declaredNodes.has(prior!))
          return redeclaration(id, 'classifier', at);
        if (packageDeclaration && !packageScope && earlier.kind !== 'package' && declaredNodes.has(prior!))
          return redeclaration(id, earlier.objectNotation ?? (memberSelectorOwner(earlier) ? 'classifier' : earlier.kind), at);
        if (declaration.kind === 'object' && associationTuples.some(tuple => tuple.inferred && tuple.box === prior))
          return redeclaration(id, 'classifier', at);
        if (earlier.objectNotation === 'json' && !packagePromotion) return redeclaration(id, 'json', at);
        if (!packagePromotion && diamondDeclaration !== (earlier.classifierSymbol === 'diamond'))
          return redeclaration(id, earlier.kind, at);
        // PlantUML Class “Declarative element”. A declaration can
        // reopen its own box. Class, Interface and the compatible
        // notations can change presentation at the same source identity.
        // The other notations fix the factory at first use.
        // https://plantuml.com/class-diagram#96f154df2bc1cb46
        if (!packagePromotion && classifierNotation !== previousNotation && (lockedNotation(classifierNotation) || lockedNotation(previousNotation)))
          return redeclaration(id, 'classifier', at);
      }
      let kind: NodeKind = classifierNotation ? classifierNotationDefinitions[classifierNotation].kind : box ? (mixed ? descriptionShapeDefinitions[box].kind : 'group') : circleDeclaration
        ? descriptionCircle ? 'group' : type === 'component' ? 'provided-interface' : 'interface'
        : kindOf(declaration.kind);
      if (!mixed && classRows && !hasHeader && kind === 'state') mixedStateLocation ??= location;
      if (mixed && kind === 'state' && tail !== undefined) return {
        ...fail('Nested state bodies are invalid in mixed Class/Object syntax.',
          'Declare flat State symbols here and put composite States in a State diagram.', { location: braceLocation(tail) }),
        sourceMap,
      };
      // A free-standing rectangle can be an ordinary visual boundary.
      // Braces select the stencil footprint and its caption band.
      const plainRectangle = !mixed && box === 'rectangle' && tail === undefined && !visualScopeReader && !descriptionContours;
      const plainSequenceStencil = !mixed && isSequenceStencil(box) && !visualScopeReader && !sequenceStencilDescription;
      // A declared State view can include visual boundary scopes. In
      // native source, defer ownership to the actual port declaration
      // so a missing mixing directive keeps the physical port location.
      // https://plantuml.com/state-diagram
      // https://plantuml.com/deployment-diagram#76402ab93d6541bf
      const stateBoundaryScope = type === 'state' && portReader && tail !== undefined &&
        isBoundaryPortOwner({ kind: 'group', descriptionShape: box });
      const stencil = plainRectangle || plainSequenceStencil ? undefined : box ?? (descriptionPackage ? 'package'
        : descriptionComponent ? 'component' : typedDescriptionInterface ? 'interface' : circleDeclaration && descriptionCircle ? 'circle'
        : visualStencil && (kind === 'component' || kind === 'artifact') ? kind : undefined);
      // The long circle spelling shares the named classifier glyph used
      // by (). Its caption may have an alias, and it has no member body.
      if ((circleDeclaration || diamondDeclaration) && tail !== undefined && tail !== '}') return fail(
        'Compact circles and association diamonds do not open multiline bodies.',
        'Use an ordinary classifier box for members; an inline empty {} is accepted on the long declarations.',
        { location: braceLocation(tail) });
      if (stateFrame) {
        // PlantUML State “Mainframe and frame”. The local frame owns
        // visual contents and preserves State transition identities.
        // https://plantuml.com/state-diagram
        if (tail === undefined) return fail('A State frame declaration requires a brace body.',
          'Write frame Panel { and a closing } on a separate line, including for an empty frame.', {
            location: { ...location, column: location.column + nameColumn },
          });
        if (!hasHeader && tail.endsWith('}')) return fail('State source frames require separate brace lines.',
          'Write frame Panel { and put the closing } on its own line; explicit diagram state permits the inline Inkstick extension.',
          { location: braceLocation(tail) });
      } else if (box && tail !== undefined && !descriptionShapeDefinitions[box].nestable) {
        return fail('This description shape cannot contain elements.',
          'Use a nestable shape such as cloud, folder, frame, rectangle or package.', { location: braceLocation(tail) });
      } else if (box && (type === 'state' && !stateBoundaryScope && !isSequenceStencil(box) && !isStructuralStencil(box) ||
        visualScopeReader && !descriptionShapeDefinitions[box].nestable)) {
        return requireMixing();
      } else if (visualScopeReader && stencil) {
        if (tail === undefined) return fail('A visual container in Class/Object source requires a brace body.',
          'Add { ... } around its children, or {} to preserve an empty scope. Use allowmixing for an ordinary standalone description element.',
          { expected: ['{'] });
        if (!hasHeader && tail.endsWith('}')) return fail('This visual scope requires separate brace lines in the Class reader.',
          'Put the closing brace on its own line, or use an explicit Inkstick diagram declaration for inline scope extensions.',
          { location: braceLocation(tail) });
        kind = 'group';
      }
      if (kind === 'interface' && (type === 'component' || typedDescriptionInterface)) {
        if (tail !== undefined) return fail('Component text interfaces do not support member compartments.',
          'Use a class interface view for contract members.', { code: 'text-unsupported' });
        kind = 'provided-interface';
      }
      const forward = prior !== undefined && implicitQualifiedEndpoints.has(prior);
      const retained = forwardMixedClass(id, declaration.id);
      if (retained && (kind === 'object' || diamondDeclaration || circleDeclaration))
        return redeclaration(id, 'classifier', { ...location, column: location.column + nameColumn });
      const keepClass = retained && (kind === 'state' || Boolean(stencil));
      if (keepClass) kind = 'class';
      const namedLeaf = literalName || explicitPath && (!scopeKeyword || prior === undefined);
      const inferredCaption = namedLeaf && !forward ? declaration.id : undefined;
      // A standalone Package in inferred Package syntax displays its
      // alias. An explicit family or brace scope displays its title.
      const flatPackageAlias = !hasHeader && !scopeKeyword && type === 'package' && kind === 'package' &&
        tail === undefined && !descriptionPackage && label !== undefined && !declaration.quotedIdentity;
      const display = flatPackageAlias ? id : label ?? inferredCaption;
      const earlierChoiceCaption = earlier?.kind === 'choice' && earlier.label === '';
      const classifierHeading = !stencil && !diamondDeclaration && boxedClassifierKinds.some(candidate => candidate === kind);
      // PlantUML Class “Declarative element” permits reopening a name.
      // A new multiline classifier body can set its heading in 1.2026.8.
      // Flat declarations, inline bodies, Package and circle reopenings
      // retain the first heading. Provisional owners can receive their
      // first authored caption when explicitly declared.
      // https://plantuml.com/class-diagram#96f154df2bc1cb46
      // https://github.com/plantuml/plantuml/releases/tag/v1.2026.8
      const multilineHeading = classifierHeading && label !== undefined && tail !== undefined && !tail.endsWith('}');
      const sharedHeading = earlier && (earlier.kind === kind || classifierHeading && !earlier.descriptionShape &&
        boxedClassifierKinds.some(candidate => candidate === earlier.kind));
      // PlantUML Class “Namespaces” admits a later braced Package at
      // the same source name. Keep its earlier heading and discard the
      // old factory's members and data. UML 2.5.1 §12.2.4 defines the
      // Package as its own namespace, independently of the old contour.
      // https://plantuml.com/class-diagram
      // https://www.omg.org/spec/UML/2.5.1/PDF
      const retainHeading = Boolean(packagePromotion || retainedScope ||
        prior !== undefined && sharedHeading && declaredNodes.has(prior) &&
        !multilineHeading && !forward && !inferredNamespaceOwners.has(prior) && (kind === 'package' || circleDeclaration || classifierHeading));
      if (packagePromotion) {
        const index = prior!;
        promotedPackages.add(id);
        promotedImplicitPackage ||= !declaredNodes.has(index);
        const prefix = `nodes.${index}.`;
        if (earlier.objectNotation === 'json') diagnostics.push(withSourceContext({
          severity: 'warning', code: 'text-native-render-failure', path: '$', location,
          message: 'Native JSON-to-package promotion passes syntax admission but fails rendering; Inkstick retains the new scope and discards the old data panel.',
        }, lines));
        for (const field of ['attributes', 'operations', 'body', 'constraints', 'ports'] as const) earlier[field].length = 0;
        const removed = ['objectNotation', 'mapEntries', 'jsonData', 'classifierSymbol', 'classifierNotation', 'interfaceNotation',
          'compactLabel', 'spot', 'spotStyle', 'templateParameters', 'templateCaption', 'templateDisplay', 'visibilityIcons',
          'memberCompartments', 'bodyPresentations', 'bodyTextStyles'] as const;
        for (const field of removed) delete earlier[field];
        const obsolete = new Set<string>([...removed, 'attributes', 'operations', 'body', 'constraints', 'ports']);
        for (const path of Object.keys(sourceMap))
          if (path.startsWith(prefix) && obsolete.has(path.slice(prefix.length).split('.', 1)[0]!)) delete sourceMap[path];
        memberSeparators.delete(index);
        for (const [name, port] of portNames) if (port.owner === earlier) {
          for (const edge of edges) {
            if (edge.from === name) edge.from = id;
            if (edge.to === name) edge.to = id;
          }
          portNames.delete(name);
        }
        implicitDescriptionRoles.delete(index);
        sourceMap[prefix + 'kind'] = location;
      }
      if (retainedScope) {
        kind = earlier.kind;
        retainEarlierFactory();
      }
      const declared = declare(kind, id, declaration.abstract, tail, retainHeading ? undefined : display,
        nameColumn - (declaration.quotedIdentity ? 1 : 0));
      if ('issue' in declared) return failMember(declared);
      const { index } = declared;
      const visibilityPath = `nodes.${index}.visibility`;
      // Visibility belongs to this declaration's heading. Reopening the
      // classifier replaces the heading modifiers and keeps existing members.
      // UML 2.5.1 §7.8.24 defines these VisibilityKind literals.
      // https://www.omg.org/spec/UML/2.5.1/PDF
      if (visibility && (circleDeclaration || diamondDeclaration)) {
        diagnostics.push(withSourceContext({
          severity: 'warning', code: 'text-notation-noop', path: '$', location,
          message: 'Visibility prefixes have no native displayed effect on compact circles/diamonds.',
        }, lines));
      }
      if (visibility && !circleDeclaration && !diamondDeclaration) {
        nodes[index]!.visibility = visibility;
        sourceMap[visibilityPath] = location;
      } else {
        delete nodes[index]!.visibility;
        delete sourceMap[visibilityPath];
      }
      const marker = nativeStateName && kind === 'state' ? namedStateMarker(labels) : undefined;
      const displayMarker = nativeStateName && kind === 'state' ? stateDisplayMarker(labels) : undefined;
      if (nativeStateName) {
        const node = nodes[index]!;
        stateDisplays.delete(node);
        if (displayMarker && labels?.firstContent !== undefined) stateDisplays.set(node, {
          index, symbol: displayMarker, location: { ...location, column: location.column + labels.firstContent },
          braces: tail !== undefined,
        });
        sourceMap[`nodes.${index}.kind`] = location;
        if (earlierChoiceCaption && display === undefined && marker !== 'choice') {
          delete nodes[index]!.label;
          const path = `nodes.${index}.label`;
          for (const key of Object.keys(sourceMap)) if (key === path || key.startsWith(path + '.')) delete sourceMap[key];
        }
      }
      if (marker) {
        const node = nodes[index]!;
        node.kind = marker;
        if (marker === 'choice') node.label = '';
        if (node.container) {
          delete node.container;
          delete sourceMap[`nodes.${index}.container`];
        }
      }
      recordClauses(id, { ...location, column: location.column + nameColumn }, location, declaration.clauses);
      if (stateRow) {
        if (marker) return fail('Unexpected description on a named State symbol.',
          'Put descriptions on ordinary State boxes.', { location: { ...location, column: location.column + stateRow.colon } });
        if (stateRow.text) addMember(index, stateRow.text, { ...location, column: location.column + stateRow.offset });
      }
      if (nativeStateName && !keepClass) {
        const paintDiagnostics = applySourceStatePaint(nodes[index]!, index, statePaint, tail !== undefined, location, sourceMap, lines);
        diagnostics.push(...paintDiagnostics);
        if (paintDiagnostics.some(row => row.severity === 'error')) return { ok: false, diagnostics, sourceMap };
      }
      if (classRows && (boxedClassifierKinds.some(choice => choice === kind) || kind === 'package')) {
        const paintDiagnostics = applySourceClassifierPaint(nodes[index]!, index, declaration.classifierPaint, location, sourceMap, lines);
        diagnostics.push(...paintDiagnostics);
        if (paintDiagnostics.some(row => row.severity === 'error')) return { ok: false, diagnostics, sourceMap };
      }
      // Package reopenings reset a captured alignment while owning the
      // same first caption token. Classifier captions keep their view
      // when the later declaration only reopens the existing heading.
      if (kind === 'package' || !retainHeading && (kind === 'state' || classifierHeading)) {
        setHeadingAlignment(index, prior === undefined ? heading : undefined);
      }
      if (template) {
        const node = nodes[index]!;
        const base = `nodes.${index}.template`;
        const parameterPath = base + 'Parameters';
        const captionPath = base + 'Caption';
        for (const key of Object.keys(sourceMap)) {
          if (key.startsWith(parameterPath + '.') || key.startsWith(captionPath + '.')) delete sourceMap[key];
        }
        node.templateParameters = template.parameters.map(parameter => parameter.label);
        if (template.caption === node.templateParameters.join(', ')) delete node.templateCaption;
        else node.templateCaption = template.caption;
        sourceMap[parameterPath] = { ...location, column: location.column + template.open };
        template.parameters.forEach(({ offset }, position) => {
          sourceMap[parameterPath + '.' + position] = { ...location, column: location.column + offset };
        });
        const captionColumn = location.column + (template.captionOffsets?.[0] ?? template.open + 1);
        sourceMap[captionPath] = { ...location, column: captionColumn };
        sourceMap[captionPath + '.$display.0'] = { ...sourceMap[captionPath],
          displayColumns: Array.from({ length: template.caption.length }, (_, offset) =>
            template.captionOffsets ? location.column + template.captionOffsets[offset]! : captionColumn + offset) };
      }
      const identityColumn = explicitPath?.offset ?? nameColumn - (declaration.quotedIdentity ? 1 : 0);
      if (id !== proposedId || literalName || markedIdentity) retainScopedName(index, declaration.id, { ...location, column: location.column + identityColumn });
      const notationKey = `nodes.${index}.classifierNotation`;
      if (classifierNotation) {
        nodes[index]!.classifierNotation = classifierNotation;
        sourceMap[`nodes.${index}.kind`] = sourceMap[notationKey] = location;
      } else if (previousNotation) {
        delete nodes[index]!.classifierNotation;
        // Preserve the written notation's origin for source navigation.
        sourceMap[`nodes.${index}.kind`] = location;
      }
      if (keepClass) retainEarlierFactory();
      if (stencil && !keepClass && !retainedScope) {
        nodes[index]!.descriptionShape = stencil;
        sourceMap[`nodes.${index}.descriptionShape`] = location;
      }
      if (diamondDeclaration) {
        nodes[index]!.classifierSymbol = 'diamond';
        sourceMap[`nodes.${index}.classifierSymbol`] = location;
        if (labels?.groups.length || labels?.spot || declaration.ignoredDiamondPaint) {
          diagnostics.push(withSourceContext({
            severity: 'warning', code: 'text-notation-noop', path: '$', location,
            message: 'Inline stereotype, spot and paint decorations have no native effect on association diamonds.',
            hint: 'Apply a diamond or root stylesheet rule for diamond paint.',
          }, lines));
        }
      }
      if (circleDeclaration && !descriptionCircle) {
        nodes[index]!.classifierSymbol = 'circle';
        if (kind === 'interface') nodes[index]!.interfaceNotation = 'circle';
        sourceMap[`nodes.${index}.classifierSymbol`] = location;
      }
      if (!hasHeader && (type === 'class' || type === 'object') && kind === 'package' && tail === undefined)
        flatPackages.push({ index, location: { ...location, column: location.column + nameColumn } });
      const stencilCaption = box && (type !== 'state' || labelColumn === undefined) && (stencil || labelColumn !== undefined);
      if (!retainHeading) {
        const path = `nodes.${index}.label`;
        if (descriptionPackage || descriptionComponent || typedDescriptionInterface || circleDeclaration || stencilCaption) {
          const offset = labelColumn === undefined ? nameColumn : labelColumn - 1;
          if (labelColumn !== undefined || !circleDeclaration || descriptionCircle)
            sourceMap[path] = { ...location, column: location.column + offset };
        } else if (labelColumn !== undefined) {
          const quote = literalName || explicitPath || classifierNotation || ['class', 'interface', 'package'].includes(declaration.kind);
          sourceMap[path] = { ...location, column: location.column + labelColumn - Number(Boolean(quote)) };
        }
        if (explicitPath && (labelColumn === undefined || explicitPath.quoted) && display !== undefined) {
          const at = { ...location, column: location.column + explicitPath.offset };
          if (scopeKeyword) sourceMap[path] ??= at;
          else sourceMap[path] = at;
        }
        if (literalName && labelColumn === undefined)
          sourceMap[path] ??= { ...location, column: location.column + identityColumn };
        if (heading && display === heading.text) {
          // The token anchor can be on a quote or namespace. Caption
          // resources use decoded character columns within the actual label.
          const anchor = sourceMap[path];
          const displayPrefix = path + '.$display.';
          for (const key of Object.keys(sourceMap)) if (key.startsWith(displayPrefix)) delete sourceMap[key];
          mapInlineDisplayOrigins(sourceMap, path, heading);
          if (anchor) sourceMap[path] = anchor;
        }
      }
      if (declaration.quotedIdentity && id !== declaration.id && !explicitPath && !literalName) {
        const node = nodes[index]!;
        node.qualifiedName = [...node.qualifiedName?.slice(0, -1) ?? [], declaration.id];
        sourceMap[`nodes.${index}.qualifiedName`] = { ...location, column: location.column + nameColumn };
      }
      if (declaration.tags.size) {
        const node = nodes[index]!;
        node.tags = [...new Set([...(node.tags ?? []), ...declaration.tags.keys()])];
        for (const [indexInNode, tag] of node.tags.entries()) {
          const offset = declaration.tags.get(tag);
          if (offset !== undefined) sourceMap[`nodes.${index}.tags.${indexInNode}`] = { ...location, column: location.column + offset };
        }
      }
      const stateOnlyMarker = displayMarker || marker && labels?.groupCount === 1;
      if (stateOnlyMarker) {
        delete nodes[index]!.stereotype;
        delete nodes[index]!.stereotypes;
        classifierLabels.delete(nodes[index]!);
        const path = 'nodes.' + index;
        for (const key of Object.keys(sourceMap)) {
          if (key === path + '.stereotype' || key === path + '.stereotypes' || key.startsWith(path + '.stereotypes.')) delete sourceMap[key];
        }
      }
      if (!diamondDeclaration && !stateOnlyMarker && labels && (labels.groups.length || labels.spot)) {
        const node = nodes[index]!;
        const shape = kind === 'package' ? packageShapeLabel(labels) : undefined;
        const previous = classifierLabels.get(node);
        // A reopened Package keeps a prior ordinary caption when a
        // later label selects just its stencil. A different named
        // stencil replaces the prior stencil and its consumed label.
        const retainCaption = Boolean(shape && previous && !packageShapeLabel(previous.labels));
        if (shape) packageShapes.set(node, { value: shape.value,
          at: { ...location, column: location.column + shape.offset }, hideCaption: !retainCaption });
        else if (packageShapes.has(node)) packageShapes.get(node)!.hideCaption = false;
        if (!retainCaption) {
          classifierLabels.set(node, { labels, location });
          applyClassifierLabels(node, index, labels, location, sourceMap);
        }
        if (stencil && isSequenceStencil(stencil) && node.stereotype !== undefined && labels.firstContent !== undefined)
          sourceMap[`nodes.${index}.stereotype`] = { ...location, column: location.column + labels.firstContent };
      }
      if (nativeStateName && (nodes[index]!.stereotype || nodes[index]!.stereotypes?.length))
        stateLabelHides.set(id, location);
      if (explicitPath && !scopeKeyword) scope = explicitPath.enclosing;
      continue;
    }
    if (member) {
      const name = member[1]!;
      const id = qualifiedMember ? scopedReferenceId(name, name, location) : name;
      if (id === undefined) return fail(`Unknown qualified member owner "${name}".`,
        'Declare the Classifier in its Package scope before adding members.');
      const index = addNode(id, location);
      if (nodes[index]!.objectNotation === 'json') return fail('JSON panels do not accept source description or member rows.',
        'Put the data in the JSON declaration, or attach a note to the whole node.');
      const result = addMember(index, member[2]!, { ...location, column: location.column + member.indices![2]![0] });
      if (result) return failMember(result);
      continue;
    }

    if (!connection && classRows && namespaceSeparator === '.' && isCompleteDashDottedPath(value)) {
      const id = scopedReferenceId(value, value, location);
      if (id !== undefined) continue;
    }

    if (connection) {
      const { tokens, classes, issue } = connection;
      if (issue) return fail(issue.message, issue.hint, {
        location: { ...location, column: location.column + issue.offset }, expected: issue.expected,
      });
      const fields = tokens.groups!;
      const columns = tokens.indices!.groups!;
      const leftMark = fields.left!.startsWith('"') ? -1 : fields.left!.indexOf('.-');
      const rightMark = fields.right!.startsWith('"') ? -1 : fields.right!.indexOf('.-');
      if (classRows && (leftMark >= 0 || rightMark >= 0))
        return fail('Malformed relationship decoration.', 'Quote the complete qualified name when a later segment starts with a dash.', {
          location: { ...location, column: location.column + (leftMark < 0 ? columns.arrow![0] : columns.left![0] + leftMark) },
        });
      const leftHistory = type === 'state' ? qualifiedStateHistory(fields.left!) : undefined;
      const rightHistory = type === 'state' ? qualifiedStateHistory(fields.right!) : undefined;
      const leftName = leftHistory?.owner ?? fields.left!;
      const stateEnds = type === 'state' ? stateTransitionAdornments(fields.arrow!) : undefined;
      const rawArrow = stateEnds?.arrow ?? fields.arrow!;
      const arrowOptions = readGraphArrowOptions(rawArrow, descriptionReader ? 'description' : 'graph');
      const firstArrowColumn = location.column + columns.arrow![0];
      const shaftColumn = firstArrowColumn + (stateEnds?.shaftOffset ?? 0);
      if (arrowOptions && 'code' in arrowOptions) return fail(arrowOptions.message, arrowOptions.hint, {
        code: arrowOptions.code, location: { ...location, column: shaftColumn + arrowOptions.offset },
      });
      const arrow = arrowOptions?.shape ?? rawArrow;
      if (type === 'state' && arrowOptions?.nodeOffset !== undefined && arrow.includes('<') === arrow.includes('>'))
        return fail('An inline State caption requires a single directed arrow.', 'Use -[node]-> or <-[node]- between the States.', {
          location: { ...location, column: firstArrowColumn },
        });
      const paintOpening = rawArrow.indexOf('[');
      // PlantUML State “Change line color and style” combines a direction
      // with bracket paint. Keep placement and paint origins in the same
      // authored arrow after removing the paint for shape classification.
      // https://plantuml.com/state-diagram
      const sourceInArrow = (offset: number) => ({
        ...location, column: shaftColumn + offset + (paintOpening >= 0 && paintOpening <= offset ? rawArrow.length - arrow.length : 0),
      });
      const paintColumn = columns.paint?.[0];
      const paintAt = paintColumn === undefined ? undefined : { ...location, column: location.column + paintColumn };
      if (classes && paintAt && relationshipUrl && paintAt.column > relationshipUrl.at.column)
        return fail('A link selector requires paint before its hyperlink.', 'Write Target #color [[URL]] <<style>> : caption.',
          { location: relationshipUrl.at });
      const suffixPaint = fields.paint !== undefined && paintAt ? readRelationshipPaint(fields.paint, paintAt) : undefined;
      if (suffixPaint && 'issue' in suffixPaint)
        return fail(suffixPaint.issue.message, suffixPaint.issue.hint, { location: suffixPaint.issue.location });
      if (suffixPaint) for (const warning of suffixPaint.warnings)
        diagnostics.push(withSourceContext({ severity: 'warning', code: 'text-relationship-paint-noop', path: '$', ...warning }, lines));
      const rightName = rightHistory?.owner ?? fields.right!;
      if (descriptionDiagram && leftName.includes('::') && !/^["\[]/.test(leftName) && !useCaseEndpointKind(leftName)) {
        return fail('An unquoted colon is not valid in a Description arrow source.',
          'Quote the complete source name when it contains a colon.', {
            location: { ...location, column: location.column + columns.left![0] },
          });
      }
      // PlantUML Class, “Extends and implements” and “Arrows from/to
      // class members”. An earlier clause gives its entire written
      // supplier name an identity in that scope. Other orderings can
      // still address an owner's displayed member with the same text.
      // https://plantuml.com/class-diagram
      const writtenLeftRow = rowReference(leftName), writtenRightRow = rowReference(rightName);
      const leftWhole = writtenLeftRow && namespaceSeparator !== '::' &&
        earlierClauseSuppliers.get(localNameKey(currentOwner(), sourceIdentity(leftName)));
      const rightWhole = writtenRightRow && namespaceSeparator !== '::' &&
        earlierClauseSuppliers.get(localNameKey(currentOwner(), sourceIdentity(rightName)));
      const leftRow = leftWhole ? undefined : writtenLeftRow;
      const rightRow = rightWhole ? undefined : writtenRightRow;
      if (namespaceSeparator === '::' && (leftRow || rightRow)) {
        const offset = leftRow ? columns.left![0] : columns.right![0];
        return fail('Member and map row endpoints conflict with the doubled-colon namespace dialect.',
          'Use set separator . or none before writing Owner::member.', {
            location: { ...location, column: location.column + offset },
          });
      }
      const leftData = leftRow && rowOwnerId(leftRow.ownerName);
      const rightData = rightRow && rowOwnerId(rightRow.ownerName);
      const qualified = hasQualifiers(fields);
      const qualifierAt = columns.leftQualifier?.[0] ?? columns.rightQualifier?.[0];
      if (qualified && type !== 'class' && type !== 'object') {
        return fail('This reader does not admit qualifier captions.', 'Write qualified relationships in a Class or Object diagram.', {
          location: { ...location, column: location.column + qualifierAt! },
        });
      }
      const terminalDirection = fields.terminalDirection;
      const parsedRelation = structuralArrowWithDirection(arrow, terminalDirection);
      if (parsedRelation.issue) {
        const { token, offset } = parsedRelation.issue;
        const at = sourceInArrow(offset);
        return fail(`Unknown relationship direction ${JSON.stringify(token)}.`, 'Use left/right/up/down, their first letter, or le/ri/do.', {
          location: at, endLocation: { ...at, column: at.column + token.length },
          expected: ['relationship direction'],
        });
      }
      const classEnds = classRows;
      const arrowLocation = { ...location, column: firstArrowColumn };
      const layoutLocation = parsedRelation.directionOffset === undefined ? arrowLocation
        : sourceInArrow(parsedRelation.directionOffset);
      if (terminalDirection) diagnostics.push(withSourceContext({
        severity: 'warning', code: 'text-compact-direction', path: '$', location: layoutLocation,
        endLocation: { ...location, column: location.column + columns.right![1] },
        message: 'The compact Class/Object shaft consumes a direction prefix from the target spelling.',
        hint: 'Separate the shaft and complete target with whitespace, or quote the whole target to preserve its full alias.',
      }, lines));
      // The opening << occupies classifier stereotype syntax in this reader.
      if (packageReader && arrow.startsWith('<<')) return fail(
        'Unknown classifier stereotype target ' + JSON.stringify(leftName) + '.',
        'Use a filled arrow at the written target, or choose endNotation.source in the canonical model.',
      );
      if (packageReader && arrow.includes('~')) {
        const tilde = lateTildeOffset(arrow);
        if (tilde !== undefined) {
          return fail('Expected an element source name or quoted name.',
            'Use a source name, a qualified name or a quoted display name with a stable alias.', {
              location: sourceInArrow(tilde),
              expected: ['element ID', 'qualified name', 'quoted name'],
            });
        }
      }
      if (!descriptionReader && (isDescriptionArrow(arrow) || !classEnds &&
          (parsedRelation.endNotation || parsedRelation.navigation || parsedRelation.interfaces))) return fail(
        'The named arrow ends are outside this compact source reader.',
        'Use canonical endNotation and navigation for a graphical relationship in this family.',
        { code: 'text-unsupported', location: arrowLocation },
      );
      if (parsedRelation.length > 8000) return fail('Relationship shaft exceeds the 8000-character limit.',
        'Use 8000 or fewer shaft characters, or specify an explicit placement direction.',
        { code: 'text-unsupported', location: arrowLocation });
      const delimited = (name: string) => name.startsWith('[') || name.startsWith('"') || useCaseEndpointKind(name) !== undefined;
      const elementName = (name: string) => name.startsWith('"') ? sourceIdentity(name)
        : isBusinessUseCaseEndpoint(name) ? useCaseCaption(name) : delimited(name) ? name.slice(1, -1) : name;
      // PlantUML State “Start/End state”. The same token is initial at
      // the semantic source and final at the semantic destination.
      const leftVertex = type === 'state' ? anonymousStateVertex(leftName, parsedRelation.reverse ? 'to' : 'from') : undefined;
      const rightVertex = type === 'state' ? anonymousStateVertex(rightName, parsedRelation.reverse ? 'from' : 'to') : undefined;
      const start = { ...location, column: location.column + columns.left![0] };
      const end = { ...location, column: location.column + columns.right![0] };
      for (const [name, at] of [[leftName, start], [rightName, end]] as const) {
        if (!quotedDescriptionColonName(name)) continue;
        const identity = sourceIdentity(name);
        const empty = namespaceSeparator === '::' ? identity.replace(/^::/, '').split('::').some(segment => !segment)
          : identity.lastIndexOf('::') === 0;
        if (empty)
          return fail('A qualified name has an empty segment.', 'Use a name on each side of the active separator.', { location: at });
      }
      const quotedOwners = new Map<QualifiedStateHistory, string>();
      for (const [history, at] of [[leftHistory, start], [rightHistory, end]] as const) {
        if (!history?.owner.startsWith('"')) continue;
        const name = sourceIdentity(history.owner);
        const matches = nodes.filter(node => node.label === name);
        if (matches.length > 1) return fail('A quoted history owner is ambiguous.',
          'Use the state alias before [H] or [H*].', { location: at });
        if (!matches.length) continue;
        const id = matches[0]!.id;
        quotedOwners.set(history, id);
        if (id !== name) diagnostics.push(withSourceContext({ severity: 'warning', code: 'text-notation-noop', path: '$', location: at,
          message: 'Quoted display captions as history owners are an Inkstick extension; use the state alias for portable source.' }, lines));
      }
      const left = leftVertex ? stateVertex(leftVertex) : leftWhole ? leftWhole.target.name
        : (leftHistory && quotedOwners.get(leftHistory)) ?? leftData ?? scopedStateEndpoint(leftName) ??
          scopedReferenceId(elementName(leftName), leftName, start);
      // Resolve a dotted association's written source before an inferred
      // qualified target can allocate its namespace and leaf together.
      const dottedClassLink = classRows && !descriptionDiagram && /^\.+$/.test(fields.arrow!);
      if ((terminalDirection || dottedClassLink) && left && !leftWhole && !ids.has(left) && !portNames.has(left)) {
        const index = addNode(left, start);
        if (nodes[index]!.qualifiedName) sourceMap[`nodes.${index}.qualifiedName`] = start;
      }
      const right = rightVertex ? stateVertex(rightVertex) : rightWhole ? rightWhole.target.name
        : (rightHistory && quotedOwners.get(rightHistory)) ?? rightData ?? scopedStateEndpoint(rightName) ??
          scopedReferenceId(elementName(rightName), rightName, end);
      if (left === undefined || right === undefined) {
        const end = left === undefined ? 'left' : 'right';
        return fail(`Unknown qualified endpoint "${fields[end]}".`,
          'Declare the endpoint in its Package scope before adding this relationship.',
          { location: { ...location, column: location.column + columns[end]![0] } });
      }
      // A written keyword caption belongs to this Dependency's view.
      // Only explicit canonical `kind` asserts a Package import or merge.
      const labelAt = columns.label === undefined ? undefined : { ...location, column: location.column + columns.label[0] };
      const caption = fields.label !== undefined && labelAt && type !== 'state'
        ? readRelationshipCaption(fields.label, labelAt, !fields.leftCaption && !fields.rightCaption) : undefined;
      let label = caption?.label.text ?? fields.label?.replace(/^<<([^<>]+)>>$/, '«$1»');
      // PlantUML Object “Map table or associative array” selects a
      // written key using Alias::key. Keep the owner ID and row separate
      // so reversing the arrow carries the row to the semantic end.
      // https://plantuml.com/object-diagram#map-table-or-associative-array
      const receptionOrigins: { writtenLeft: boolean; kind: 'Entry' | 'Member'; key: string; at: SourceLocation }[] = [];
      for (const [row, id, point, writtenLeft] of [
        [leftRow, left, start, true], [rightRow, right, end, false],
      ] as const) {
        if (!row) continue;
        const owner = nodes[ids.get(id)!];
        const { fragment } = row;
        const at = { ...point, column: point.column + row.offset };
        if (owner?.objectNotation === 'map') {
          if (owner.mapEntries?.some(entry => entry.key === fragment)) receptionOrigins.push({ writtenLeft, kind: 'Entry', key: fragment, at });
          else diagnostics.push(withSourceContext({
            severity: 'warning', code: 'text-notation-noop', path: '$', location: at,
            message: `Map key ${JSON.stringify(fragment)} is absent; this relationship attaches to the whole map.`,
          }, lines));
        } else {
          if (classRows) receptionOrigins.push({ writtenLeft, kind: 'Member', key: fragment, at });
          if (owner?.objectNotation !== 'json') dataAttachments.push({ id, ownerAt: point });
        }
      }
      for (const [id, name, point, vertex, whole, history] of [
        [left, leftRow?.ownerToken ?? leftName, start, leftVertex, leftWhole, leftHistory],
        [right, rightRow?.ownerToken ?? rightName, end, rightVertex, rightWhole, rightHistory],
      ] as const) {
        if (whole) continue;
        const bracketed = name.startsWith('[');
        if (quotedDescriptionColonName(name) && id.includes('.')) continue;
        if (portNames.has(id) && !quotedDescriptionColonName(name)) {
          if (bracketed) return fail('A port is an endpoint, not a classifier.',
            'Use a bare or quoted port name in this relationship.', { location: point });
          continue;
        }
        const label = !vertex && !(history && quotedOwners.has(history)) && !quotedDescriptionColonName(name) &&
          (delimited(name) || portReader && id !== name || classEnds && markedName.test(name)) ? elementName(name) : undefined;
        const first = !ids.has(id);
        const caseKind = useCaseEndpointKind(name);
        // PlantUML Use Case “Basic example” permits an Actor endpoint
        // with no declaration. The default silhouette is graphical.
        // The Actor metaclass in UML 2.5.1 §18.2.1 requires a typed role.
        // PlantUML Deployment “Linking elements” also admits a bare
        // graphical Interface when no Actor/Use Case context selects it.
        // https://plantuml.com/use-case-diagram
        // https://plantuml.com/deployment-diagram
        const assumedActor = (type === 'use-case' || businessDescription) && !caseKind && !bracketed;
        const assumedInterface = implicitDescription && !delimited(name);
        const implied = first && !vertex && (assumedActor || assumedInterface);
        const endpointKind = implied ? 'group' : vertex ?? (bracketed ? 'component' : caseKind ?? defaultKind);
        const index = addNode(id, point, undefined, endpointKind);
        if (vertex === 'history' || vertex === 'deep-history') inferredHistoryNodes.add(index);
        const node = nodes[index]!;
        if (implied) {
          node.descriptionShape = assumedActor ? 'actor' : 'interface';
          implicitDescriptionRoles.set(index, assumedActor || declaredNodes.size || hasHeader ? 'unspecified' : 'classifier');
        } else if (first && caseKind && isBusinessUseCaseEndpoint(name)) {
          node.descriptionShape = useCaseDescriptionShape(caseKind, true);
          sourceMap[`nodes.${index}.descriptionShape`] = { ...point, column: point.column + name.length - 1 };
        }
        if (label && (label !== id || implied && assumedActor) && (!node.qualifiedName || implied && assumedActor)) {
          node.label = label;
          if (label !== id) node.qualifiedName = [...node.qualifiedName?.slice(0, -1) ?? [], label];
          if (classEnds && markedName.test(name)) {
            sourceMap[`nodes.${index}.label`] = point;
            sourceMap[`nodes.${index}.qualifiedName`] = point;
          } else if (type === 'use-case' || businessDescription) sourceMap[`nodes.${index}.label`] = point;
        }
      }
      const packageArrow = packageReader && nodes[ids.get(left)!]?.kind === 'package' && nodes[ids.get(right)!]?.kind === 'package'
        ? packageRelationship(parsedRelation.shape, parsedRelation) : undefined;
      const relation = packageArrow ?? (descriptionDiagram ? descriptionRelationship(parsedRelation.shape, type, parsedRelation) : parsedRelation);
      let kind = relation.kind;
      let line = relation.line;
      if (classEnds && relation.dotted && ['association', 'aggregation', 'composition'].includes(kind)) line = 'dashed';
      const packageView = kind === 'view-connection';
      const navigation = relation.navigation;
      let showKindLabel: false | undefined;
      const transition = type === 'state' ? stateTransition(label) : {};
      if (type === 'state') {
        if (fields.label === '') return fail('A State transition caption after : must not be empty.',
          'Write a nonempty transition caption, or remove the colon.', { location: { ...labelAt!, column: labelAt!.column - 1 } });
        kind = 'transition';
        label = undefined;
      }
      if (type === 'use-case') {
        // Classification uses the authored keyword. The caption reader
        // has already chosen the display spelling for «include» or <<include>>.
        const caseKind = kind === 'dependency' ? useCaseRelation(caption?.semanticText) : undefined;
        if (caseKind && nodes[ids.get(left)!]?.kind === 'usecase' && nodes[ids.get(right)!]?.kind === 'usecase') {
          kind = caseKind;
          showKindLabel = false;
        }
      }
      const reverse = !packageView && relation.reverse;
      const direction = packageView
        ? left === right || relation.direction === 'left' || relation.direction === 'right' ? 'right' : 'down'
        : relation.direction;
      const readingEnd = caption?.direction?.end;
      const labelDirection = readingEnd === undefined ? undefined :
        reverse ? readingEnd === 'source' ? 'target' : 'source' : readingEnd;
      const captions = [];
      for (const [field, end] of [['leftCaption', reverse ? 'target' : 'source'], ['rightCaption', reverse ? 'source' : 'target']] as const) {
        const token = fields[field];
        if (token === undefined) continue;
        const point = { ...location, column: location.column + columns[field]![0] };
        const caption = readStructuralEndCaption(token, point);
        if ('error' in caption) return fail(caption.error.message, caption.error.hint, { location: caption.error.location });
        if ('primary' in caption && !['class', 'object', 'package'].includes(type))
          return fail('This source family does not accept paired end role captions.',
            'Use paired captions in a Class, Object or Package view, or use one quoted caption per end here.', { location: point });
        captions.push({ end, caption });
      }
      if (caption?.left) captions.push({ end: reverse ? 'target' as const : 'source' as const, caption: caption.left });
      if (caption?.right) captions.push({ end: reverse ? 'source' as const : 'target' as const, caption: caption.right });
      if (captions.length) endCaptions.set(edges.length, captions);
      const key = `edges.${edges.length}`;
      const placement = parsedRelation.placement;
      const explicitDirection = packageView && parsedRelation.reverse && placement ? oppositeDirection[placement] : placement;
      structuralViews.set(edges.length, {
        arrow: parsedRelation.shape, parsed: parsedRelation, reverse, arrowLocation, placement,
        ...(Boolean(arrowOptions || suffixPaint || relationshipUrl || classes || caption || captions.length) && { decorated: true }),
        ...(line === 'solid' && arrowOptions?.paint.line === undefined && suffixPaint?.style.line === undefined && { readerSolid: true }),
        ...(kind === 'transition' && fields.label !== undefined && labelAt && { stateCaption: { value: fields.label, location: labelAt } }),
      });
      const length = !explicitDirection && left !== right && relation.length > 2 ? relation.length : undefined;
      const defaultLine = classEnds || descriptionReader ? relation.dotted ? 'dashed' : line : undefined;
      const shaftPaint = arrowOptions?.paint.line === 'solid' && defaultLine
        ? { ...arrowOptions.paint, line: defaultLine } : arrowOptions?.paint;
      const edge: DiagramEdge = {
        from: reverse ? right : left,
        to: reverse ? left : right,
        kind, ...stateEnds?.decorations, ...(label !== undefined && { label }),
        ...(caption?.visibility && { labelPresentation: { visibility: caption.visibility.value } }),
        ...(arrowOptions?.rankOffset !== undefined && { rankConstraint: false }),
        ...(type === 'state' && arrowOptions?.nodeOffset !== undefined && { labelPlacement: 'node' }),
        ...((line || arrowOptions || (suffixPaint && Object.keys(suffixPaint.style).length)) &&
          { style: { ...(line && { line }), ...shaftPaint, ...suffixPaint?.style } }), ...transition,
        ...(labelDirection && { labelDirection }),
        ...(navigation && { navigation }),
        ...(relation.endNotation && { endNotation: relation.endNotation }),
        ...(relation.interfaces && { interfaces: relation.interfaces }),
        ...(relationshipUrl && { link: relationshipUrl.link }),
        ...(classes && { styleClasses: classes.names }),
        ...(showKindLabel !== undefined && { showKindLabel }),
        layout: explicitDirection ? { direction: explicitDirection }
          : { direction: qualified && left === right ? 'right' : direction, priority: 'normal', ...(length && { length }) },
      };
      const qualifiedLeft = quotedDescriptionColonName(leftName);
      const qualifiedRight = quotedDescriptionColonName(rightName);
      if (qualifiedLeft || qualifiedRight)
        quotedDescriptionEnds.set(edge, reverse ? [qualifiedRight, qualifiedLeft] : [qualifiedLeft, qualifiedRight]);
      if (leftHistory) qualifiedHistories.push({ edge, index: edges.length, end: reverse ? 'to' : 'from', history: leftHistory, at: start });
      if (rightHistory) qualifiedHistories.push({ edge, index: edges.length, end: reverse ? 'from' : 'to', history: rightHistory, at: end });
      if (leftWhole) deferredClauseEnds.push({ edge, end: reverse ? 'to' : 'from', supplier: leftWhole });
      if (rightWhole) deferredClauseEnds.push({ edge, end: reverse ? 'from' : 'to', supplier: rightWhole });
      for (const { writtenLeft, kind, key: selector, at } of receptionOrigins) {
        const field = `${writtenLeft === reverse ? 'to' : 'from'}${kind}` as const;
        edge[field] = selector;
        sourceMap[`${key}.${field}`] = at;
      }
      for (const [field, end] of [['leftQualifier', reverse ? 'target' : 'source'], ['rightQualifier', reverse ? 'source' : 'target']] as const) {
        const token = fields[field];
        if (token === undefined) continue;
        const opening = location.column + columns[field]![0];
        if (token.length === 2) return fail('A qualifier caption cannot be empty.', 'Put a display caption between [ and ].', {
          location: { ...location, column: opening },
        });
        const name = `${end}QualifierLabel` as const;
        const display = readInlineDisplay(token.slice(1, -1), { ...location, column: opening + 1 });
        edge[name] = display.text;
        mapInlineDisplay(sourceMap, `${key}.${name}`, display);
      }
      edges.push(edge);
      sourceMap[key] = location;
      sourceMap[key + '.kind'] = packageView ? arrowLocation : location;
      if (arrowOptions?.rankOffset !== undefined) sourceMap[key + '.rankConstraint'] = {
        ...location, column: shaftColumn + arrowOptions.rankOffset,
      };
      if (arrowOptions?.nodeOffset !== undefined) {
        const origin = { ...location, column: shaftColumn + arrowOptions.nodeOffset };
        if (type === 'state') sourceMap[key + '.labelPlacement'] = origin;
        else diagnostics.push(withSourceContext({
          severity: 'warning', code: 'text-label-placement-noop', path: '$', location: origin,
          message: 'Inline node labels have no native effect outside State transitions.',
          hint: 'Use State source or explicit canonical labelPlacement for another graph family.',
        }, lines));
      }
      if (edge.sourceDecoration) sourceMap[key + '.sourceDecoration'] = arrowLocation;
      if (edge.targetDecoration) sourceMap[key + '.targetDecoration'] = arrowLocation;
      if (navigation) sourceMap[key + '.navigation'] = arrowLocation;
      if (relation.endNotation) sourceMap[key + '.endNotation'] = arrowLocation;
      if (relation.interfaces) sourceMap[key + '.interfaces'] = arrowLocation;
      sourceMap[`${key}.from`] = reverse ? end : start;
      sourceMap[`${key}.to`] = reverse ? start : end;
      if (classes) {
        sourceMap[key + '.styleClasses'] = { ...location, column: location.column + classes.offsets[0]! };
        for (const [index, offset] of classes.offsets.entries())
          sourceMap[`${key}.styleClasses.${index}`] = { ...location, column: location.column + offset };
      }
      if ((descriptionReader || classEnds) && line) sourceMap[key + '.style'] = sourceMap[key + '.style.line'] = arrowLocation;
      if (arrowOptions) {
        sourceMap[key + '.style'] = arrowLocation;
        if (line) sourceMap[key + '.style.line'] = arrowLocation;
        for (const [field, offset] of Object.entries(arrowOptions.offsets))
          sourceMap[key + '.style.' + field] = { ...location, column: shaftColumn + offset };
      }
      if (suffixPaint && paintAt && Object.keys(suffixPaint.style).length) {
        sourceMap[key + '.style'] = paintAt;
        for (const [field, origin] of Object.entries(suffixPaint.origins)) sourceMap[key + '.style.' + field] = origin;
      }
      if (caption?.visibility) {
        sourceMap[`${key}.labelPresentation`] = sourceMap[`${key}.labelPresentation.visibility`] = caption.visibility.location;
        mapInlineDisplayOrigins(sourceMap, `${key}.label`, caption.label);
      } else if (caption) mapStructuralDisplay(sourceMap, `${key}.label`, caption.label);
      else if (labelAt) sourceMap[`${key}.label`] = labelAt;
      if (showKindLabel !== undefined && labelAt) sourceMap[key + '.showKindLabel'] = labelAt;
      if (relationshipUrl) {
        pageStyles.bindHyperlink(`${key}.link`, relationshipUrl.link, relationshipUrl.at);
        // PlantUML “Using Hyperlinks”, Links in arrow (or Hyperlinks in
        // link or connection). Class and Object use the native URL
        // suffix. The other readers use the canonical Inkstick link.
        // https://plantuml.com/link
        if (type !== 'class' && type !== 'object') diagnostics.push(withSourceContext({
          severity: 'warning', code: 'text-relationship-link-extension', path: '$', location: relationshipUrl.at,
          message: 'Whole-relationship hyperlinks in this source reader are an Inkstick extension.',
          hint: packageView ? 'For native PlantUML portability, put [[URL Caption]] after the caption colon. JSON/builders support Edge.link in every graph family.'
            : 'Use an inline link in the caption for a portable relationship label.',
        }, lines));
      }
      if (caption?.direction) sourceMap[`${key}.labelDirection`] = caption.direction.location;
      if (type === 'state' || type === 'package') for (const field of ['trigger', 'guard', 'effect']) sourceMap[`${key}.${field}`] = location;
      sourceMap[`${key}.layout`] = sourceMap[`${key}.layout.direction`] = layoutLocation;
      if (!explicitDirection) sourceMap[`${key}.layout.priority`] = layoutLocation;
      if (length) sourceMap[key + '.layout.length'] = arrowLocation;
      continue;
    }

    const optionOpening = possibleArrowOptions.exec(value)?.indices?.[1];
    if (optionOpening && value.indexOf(']', optionOpening[1]) < 0)
      return fail('Unclosed arrow style options.', 'Close the arrow options with ].', {
        location: { ...location, column: location.column + optionOpening[0] },
      });
    const qualification = decoratedQualifierArrow.exec(value)?.indices?.[1];
    if (qualification) return fail('Malformed relationship decoration.',
      'Use one documented head at each end, with one optional compact middle interface symbol.', {
        location: { ...location, column: location.column + qualification[0] },
      });
    const qualifier = qualifierOpening.exec(value)?.indices?.[1];
    if (qualifier) {
      return fail('Malformed qualifier caption or relationship.', 'Write brackets and a space between the caption and the relationship arrow.', {
        location: { ...location, column: location.column + malformedQualifierOffset(value, qualifier[0]) },
      });
    }

    if (/^(?:diagram\s+|class\s+.+\{|package\s+|interface\s+|enum\s+|!)/i.test(value)) {
      return fail('This statement is outside the supported structural text subset.', 'Use Class names, optional display labels and a plain structural relationship.', { code: 'text-unsupported' });
    }
    if (classRows) {
      // A differently cased keyword remains an ordinary source name.
      const nameBeforeThemeValue = /^theme\s+(?=\S)/i.exec(value);
      // Standalone PlantUML specimen commands are read before a UML
      // body. Once a Class has selected the graph reader, their command
      // names are ordinary graph operands. Point at the missing arrow.
      // https://plantuml.com/creole
      const catalogName = sourceCatalogCommand.exec(value)?.[0];
      const arrowOffset = nameBeforeThemeValue?.[0].length ??
        (catalogName ? value.length - value.slice(catalogName.length).trimStart().length : undefined);
      if (arrowOffset !== undefined) return fail('Expected a graph relationship arrow.',
        'Use --, -->, ..>, *--, o--, <|-- or <|.. .', {
          location: { ...location, column: location.column + arrowOffset }, expected: ['relationship arrow'],
        });
      const malformed = malformedClassArrow.exec(value);
      if (malformed && /[-.]/.test(malformed[1]!)) return fail('Expected a graph relationship arrow.',
        'Use one head per end, with dashes or dots between the heads.',
        { location: { ...location, column: location.column + malformed.indices![1]![0] } });
    }
    if (descriptionReader) {
      const incomplete = incompleteHalfHead.exec(value);
      if (incomplete) return fail('Unexpected text ' + JSON.stringify(incomplete[1]) + '.',
        'Write two slashes or two backslashes for a half-arrow head.',
        { location: { ...location, column: location.column + incomplete.indices![1]![0] } });
    }
    const malformedInterface = malformedInterfaceArrow.exec(value);
    if (malformedInterface && malformedInterface[1]!.includes('0') && /[-.~=]/.test(malformedInterface[1]!))
      return fail('Malformed relationship decoration.', 'Use at most one compact interface symbol between the shaft runs.',
        { location: { ...location, column: location.column + malformedInterface.indices![1]![0] } });
    const name = /^(?:class|object|interface|enum|datatype|node|artifact)\b\s*/i.exec(value);
    const misplaced = misplacedLinkClass.exec(value);
    return fail('Expected an element source name or quoted name.',
      'Use a source name, a qualified name or a quoted display name with a stable alias.', {
        location: { ...location, column: location.column + (name?.[0].length ?? misplaced?.[0].length ?? 0) },
        expected: ['element ID', 'qualified name', 'quoted name'],
      });
  }

  if (body) {
    return { ok: false, diagnostics: [withSourceContext({
      severity: 'error', code: 'text-syntax', path: '$', message: 'Unclosed element block.',
      hint: 'Add a closing brace.', expected: ['}'], location: body.location,
    }, lines)] };
  }
  if (envelope === 'open') {
    return { ok: false, diagnostics: [withSourceContext({
      severity: 'error', code: 'text-syntax', path: '$', message: 'Expected @enduml.',
      hint: 'Close the @startuml envelope.',
      location: { line: lines.length, column: (lines.at(-1)?.length ?? 0) + 1 },
    }, lines)] };
  }
  if (mixedStateLocation) return { ok: false, diagnostics: [withSourceContext({
    severity: 'error', code: 'text-syntax', path: '$', location: mixedStateLocation,
    message: 'Mixed classifiers/objects and description/state elements require allowmixing.',
    hint: 'Add allowmixing or allow_mixing before the first description/state declaration.',
  }, lines)] };

  for (const group of activeLayoutGroups.splice(0).reverse()) diagnostics.push(withSourceContext({
    severity: 'warning', code: 'text-implicit-close', path: '$', location: group.location,
    message: 'Together block closed implicitly at the end of the diagram.',
    hint: 'Add a standalone } to make the block boundary explicit.',
  }, lines));

  for (const parent of scope.reverse()) {
    if (!expanded.has(parent.index)) markEmptyScope(parent.index, parent.brace);
    diagnostics.push(withSourceContext({
      severity: 'warning', code: 'text-implicit-close', path: '$',
      message: `${nodes[parent.index]!.kind} block closed implicitly at the end of the diagram.`,
      hint: 'Add a standalone } to make the block boundary explicit.',
      location: parent.location,
    }, lines));
  }
  // Named declarations take their IDs first. Generated interfaces then
  // use the owner's visual parent without entering its source name table.
  // The edge slots were reserved in source order for link notes.
  const openScopes = scope;
  scope = [];
  for (const { owner, edge, name, at, stem } of anonymousInterfaces) {
    const id = freshSourceElementId('interface');
    const index = addNode(id, at, name, 'interface');
    const node = nodes[index]!;
    node.interfaceNotation = 'circle';
    if (owner.parent !== undefined) node.parent = owner.parent;
    sourceMap[`nodes.${index}.label`] = at;
    sourceMap[`nodes.${index}.interfaceNotation`] = stem;
    edge.to = id;
  }
  scope = openScopes;
  for (const { id, ownerAt } of dataAttachments) {
    if (nodes[ids.get(id)!]?.objectNotation === 'json') continue;
    if (!classRows) return { ok: false, diagnostics: [withSourceContext({
      severity: 'error', code: 'text-syntax', path: '$', location: ownerAt,
      message: 'Data endpoint selection requires a JSON panel.',
      hint: 'Declare the panel with json or connect to the whole node ID.',
    }, lines)] };
  }
  const provisionalEndpoints = new Set<number>();
  for (const [reference, port] of portNames) {
    const index = ids.get(reference);
    if (index === undefined || quotedDescriptionNodes.has(index)) continue;
    if (declaredNodes.has(index)) {
      const at = sourceMap[`nodes.${index}.id`] ?? sourceMap[`nodes.${index}`] ?? port.at;
      return { ok: false, diagnostics: [withSourceContext({
        severity: 'error', code: 'text-syntax', path: '$', location: at,
        message: `Element alias "${port.identity}" conflicts with a port alias.`,
        hint: 'Use a distinct alias or an explicit qualified element name.',
      }, lines)] };
    }
    provisionalEndpoints.add(index);
  }
  // Port references can precede their declaration. Resolve the endpoint
  // after collecting aliases, then remove only the implicit whole-element
  // views that were created for those references. Edge locations stay put.
  const portEndpoint = (id: string): string => {
    const port = portNames.get(id);
    return port ? `${port.owner.id}.${port.owner.ports[port.index]!.id}` : id;
  };
  const namedClausePort = (name: string): string | undefined => {
    if (!namespaceSeparator) return;
    const absolute = name.startsWith(namespaceSeparator);
    const written = absolute ? name.slice(namespaceSeparator.length) : name;
    const parts = written.split(namespaceSeparator);
    if (parts.length < 2) return;
    const portName = parts.at(-1)!;
    const owner = findRelativePath(parts.slice(0, -1), absolute ? undefined : currentOwner());
    if (!owner) return;
    const node = nodes[ids.get(owner)!];
    const alias = portNames.get(portName);
    const port = node?.ports.find(port => port.id === portName) ??
      (alias && alias.owner === node ? alias.owner.ports[alias.index] : undefined);
    if (port) return owner + '.' + port.id;
  };
  /** PlantUML Class, “Extends and implements”, also uses the written
   * triangle on qualified ports and opaque mixed stencils. UML 2.5.1
   * §§7.7.3.4, 9.2.3.2 and 11.3.4 keep those drawing receptions separate
   * from formal Realization and Generalization between whole Elements.
   * https://plantuml.com/class-diagram#6e0d446ea2c5bf82
   * https://www.omg.org/spec/UML/2.5.1/PDF */
  const lowerClauseView = ({ edge, index, target, location }: DeferredClause) => {
    edge.kind = 'view-connection';
    edge.endNotation = { target: 'generalization' };
    const path = `edges.${index}`;
    const at = { ...location, column: location.column + target.clauseAt };
    sourceMap[path + '.endNotation'] = at;
    if (target.kind === 'implements') {
      delete edge.realizationType;
      delete sourceMap[path + '.realizationType'];
      edge.style = { line: 'dashed' };
      sourceMap[path + '.style.line'] = at;
    }
  };

  const discardedHistory = useNamedStateHistory(nodes, edges, inferredHistoryNodes);
  const stateDisplayDiagnostics = applyStateDisplayDeclarations(nodes, stateDisplays, sourceMap, lines);
  diagnostics.push(...stateDisplayDiagnostics);
  if (stateDisplayDiagnostics.some(row => row.severity === 'error')) return { ok: false, diagnostics, sourceMap };

  // PlantUML State “History” resolves the selected scope after its
  // declarations. Sequential references use an owned vertex. A
  // concurrent owner keeps its canonical State endpoint and depth
  // (UML 2.5.1 §14.2.3.4.4 resolves actual History within a Region).
  // https://plantuml.com/state-diagram
  // https://www.omg.org/spec/UML/2.5.1/PDF
  for (const { edge, index, end, history, at } of qualifiedHistories) {
    const owner = nodes[ids.get(edge[end])!];
    if (owner?.kind !== 'state') {
      diagnostics.push(withSourceContext({
        severity: 'error', code: 'text-syntax', path: '$', location: at,
        message: 'A history reference must name a state.',
        hint: 'Use CompositeState[H] or CompositeState[H*].',
      }, lines));
      return { ok: false, diagnostics, sourceMap };
    }
    if (owner.regionLayout) {
      const field = end === 'from' ? 'sourceHistory' : 'targetHistory';
      edge[field] = history.depth;
      sourceMap['edges.' + index + '.' + field] = { ...at, column: at.column + history.offset };
      continue;
    }
    const kind = history.depth === 'deep' ? 'deep-history' : 'history';
    const existing = nodes.find((node, index) => node.kind === kind && node.parent === owner.id && !discardedHistory.has(index));
    if (existing) edge[end] = existing.id;
    else {
      let id: string;
      do id = `_text_${kind}_${nextSourceId++}`;
      while (ids.has(id));
      const node = nodes[addNode(id, at, undefined, kind)]!;
      node.parent = owner.id;
      edge[end] = id;
    }
  }

  // UML 2.5.1 §§9.2.3.2 and 10.4.3.1. Finish declarations before
  // choosing the supplier and Realization kind. A later explicit Class
  // can replace the inferred Interface role of an implements target.
  // https://www.omg.org/spec/UML/2.5.1/PDF
  // PlantUML Class, “Extends and implements”. https://plantuml.com/class-diagram
  const beforeClauseScope = scope;
  const inferredGroupSuppliers = new Set<string>();
  const hasDeclaredClassifier = [...declaredNodes].some(index => boxedClassifierKinds.some(kind => kind !== 'object' && kind === nodes[index]!.kind));
  for (const clause of deferredClauses) {
    const { edge, target, location } = clause;
    scope = clause.scope;
    const client = nodes[ids.get(edge.from)!]!;
    const at = { ...location, column: location.column + target.nameAt };
    // A rows-only Map sheet keeps the Object declaration reader for a
    // reopened panel. An explicit classifier enables flat clause replay.
    // PlantUML Class and Object declarative syntax, MIT 1.2026.8.
    // https://plantuml.com/class-diagram
    if (clause.mapRows && !hasDeclaredClassifier) return { ok: false, diagnostics: [withSourceContext({
      severity: 'error', code: 'classifier-endpoint', path: `edges.${clause.index}`, location: at,
      message: 'A reopened Map clause needs an explicit classifier in the source view.',
      hint: 'Declare a Class or Interface before or after the flat Map clause, or write an explicit connection.',
    }, lines)] };
    const defaultSupplier: NodeKind = target.kind === 'implements' || client.kind === 'interface' ? 'interface' : 'class';
    const name = target.name;
    const owner = currentOwner();
    const known = findScopedPath([name], owner);
    const port = known === undefined ? namedClausePort(name) : undefined;
    if (port) {
      edge.to = port;
      lowerClauseView(clause);
      continue;
    }
    const qualified = !target.quoted && namespaceSeparator && (configuredNamespace?.syntax ?? defaultNamespace).token.test(name);
    if (known !== undefined) edge.to = known;
    else if (qualified) {
      const before = nodes.length;
      const resolved = scopedReferenceId(name, name, at);
      if (resolved === undefined) return { ok: false, diagnostics: [withSourceContext({
        severity: 'error', code: 'text-syntax', path: '$', location: at,
        message: 'An inheritance target must resolve to a classifier identity.',
        hint: 'Use a qualified Class or Interface name, or refer to its alias.',
      }, lines)] };
      edge.to = resolved;
      const supplierIndex = ids.get(resolved);
      if (supplierIndex !== undefined && supplierIndex >= before) {
        const node = nodes[supplierIndex]!;
        node.kind = defaultSupplier;
        if (!node.parent && name === namespaceSeparator + node.id) {
          delete node.qualifiedName;
          delete sourceMap[`nodes.${supplierIndex}.qualifiedName`];
        }
      }
    } else {
      const alias = portNames.has(name);
      const id = alias ? freshSourceElementId() : scopedDeclarationId(sourceNameId(name), name);
      const index = addNode(id, at, target.quoted || id !== name ? name : undefined, defaultSupplier);
      if (id !== name) retainScopedName(index, name, at);
      edge.to = id;
    }
    const supplier = nodes[ids.get(edge.to)!];
    if (layoutGroups.length && supplier) {
      const firstAt = sourceMap[`nodes.${ids.get(supplier.id)!}`];
      // Resolve the ID and role after reading the document. A supplier
      // introduced by a clause still joins only the groups open at its
      // first occurrence. PlantUML Class, “Extends and implements” and
      // “Help on layout”. https://plantuml.com/class-diagram
      if ((firstAt?.line ?? Infinity) >= at.line && !inferredGroupSuppliers.has(supplier.id)) {
        inferredGroupSuppliers.add(supplier.id);
        for (const group of clause.groupIndices) {
          const members = deferredGroupMembers.get(group) ?? [];
          members.push({ id: supplier.id, at });
          deferredGroupMembers.set(group, members);
        }
      }
    }
    // UML 2.5.1 §9.2.3.2 restricts Generalization to Classifiers.
    // The written triangle can survive after the final identity becomes
    // a Package. PlantUML also draws one on supported Object/Map views.
    // https://www.omg.org/spec/UML/2.5.1/PDF
    // https://plantuml.com/object-diagram#map-table-or-associative-array
    const extendsView = edge.kind === 'generalization' &&
      (client.kind === 'object' || supplier?.kind === 'object' || client.kind === 'package' || supplier?.kind === 'package' ||
        (mixed && supplier?.descriptionShape));
    const opaqueSupplier = mixed && supplier && !genericRealizationEndpoint(supplier);
    if (extendsView || opaqueSupplier) lowerClauseView(clause);
    else if (edge.kind === 'realization')
      edge.realizationType = supplier?.kind === 'interface' && interfaceRealizationClient(client) ? 'interface' : 'generic';
  }
  scope = beforeClauseScope;
  for (const { edge, end, supplier } of deferredClauseEnds) edge[end] = supplier.edge.to;
  // PlantUML Object “Map table or associative array”. A built-in row
  // can create a dependency before its Map becomes a Package. The
  // dependency retains the whole owner after the visual row disappears.
  // https://plantuml.com/object-diagram#map-table-or-associative-array
  for (const [index, edge] of edges.entries()) {
    if (!mapRowLinks.has(edge) || !promotedPackages.has(edge.from) || edge.fromEntry === undefined) continue;
    const path = `edges.${index}.fromEntry`;
    diagnostics.push(withSourceContext({ severity: 'warning', code: 'text-notation-noop', path: '$', location: sourceMap[path],
      message: `Map row ${JSON.stringify(edge.fromEntry)} has no displayed reception after its owner becomes a scope; the relationship attaches to the whole owner.`,
      hint: 'Use the Package alias for a whole-owner connection.',
    }, lines));
    delete edge.fromEntry;
    delete sourceMap[path];
  }
  const endpointOwner = (value: string) => nodes[ids.get(value.split('.', 1)[0]!)!];
  const boundaryEnd = (value: string, owner: DiagramNode) =>
    value.includes('.') && owner.ports.some(port => port.notation === 'boundary' && value === `${owner.id}.${port.id}`);
  const stateStencil = (node: DiagramNode) => isStateFrame(node) || node.kind === 'group' && isStructuralStencil(node.descriptionShape);
  // Actor and Use Case retain their UML relationship kinds in the
  // Use Case view. Their silhouettes can also be used in Deployment.
  // UML 2.5.1 §§18.1.4 and 18.2.5.
  const opaqueDescription = (node: DiagramNode) => node.kind === 'group' || node.descriptionShape === 'interface' ||
    peopleContours && type !== 'use-case' && node.descriptionShape !== undefined &&
      (node.kind === 'actor' || node.kind === 'usecase');
  const noteIncidence = new Map(nodes.filter(node => node.kind === 'note').map(node => [node.id, 0]));
  if (noteIncidence.size) for (const edge of edges) {
    for (const endpoint of new Set([edge.from, edge.to])) {
      const count = noteIncidence.get(endpoint);
      if (count !== undefined) noteIncidence.set(endpoint, count + 1);
    }
  }
  const calloutRelations = new Set<number>();
  const attachmentOutputClass = type === 'object' && associationTuples.some(tuple => nodes[tuple.box]!.kind === 'class');
  for (const [index, edge] of edges.entries()) {
    // A qualified inferred leaf can share the short alias of a port in
    // another scope. Keep its bound identity through the deferred pass.
    const bound = quotedDescriptionEnds.get(edge);
    if (!bound?.[0]) edge.from = portEndpoint(edge.from);
    if (!bound?.[1]) edge.to = portEndpoint(edge.to);
    const from = endpointOwner(edge.from)!;
    const to = endpointOwner(edge.to)!;
    const kind = edge.kind;
    const viewRelation = structuralViews.get(index);
    if (viewRelation && (from.kind === 'note' || to.kind === 'note')) {
      const key = 'edges.' + index;
      const at = viewRelation.arrowLocation;
      const view = graphicalRelationship(viewRelation.arrow, viewRelation.parsed);
      if (type === 'state' && (!view.navigation || viewRelation.parsed.dotted)) return {
        ok: false, diagnostics: [withSourceContext({ severity: 'error', code: 'text-syntax', path: '$', location: at,
          message: view.navigation ? 'State annotation and data connections use the directed solid-arrow grammar.'
            : 'State transitions require a directed arrow.',
          hint: 'Use --> or <-- to connect a named State note to a vertex.' }, lines)],
      };
      if (viewRelation.reverse) {
        [edge.from, edge.to] = [edge.to, edge.from];
        [sourceMap[key + '.from'], sourceMap[key + '.to']] = [sourceMap[key + '.to']!, sourceMap[key + '.from']!];
        const captions = endCaptions.get(index);
        if (captions) endCaptions.set(index, captions.map(item => ({ ...item, end: item.end === 'source' ? 'target' : 'source' })));
      }
      if (edge.layout?.priority === 'normal') edge.layout.direction = edge.from === edge.to ? 'right' : view.direction;
      else if (edge.layout && viewRelation.placement) edge.layout.direction = viewRelation.parsed.reverse
        ? oppositeDirection[viewRelation.placement] : viewRelation.placement;
      // PlantUML Class, “Notes and stereotypes”. Classify only after
      // both written identities and the number of tethers are known.
      // A native single-target note keeps a pointer. The written arrow's
      // semantic direction, markers and captions do not become UML roles.
      // https://plantuml.com/class-diagram
      const note = from.kind === 'note' ? from : to;
      const singleTarget = (from.kind === 'note') !== (to.kind === 'note') &&
        !edge.from.includes('.') && !edge.to.includes('.') && noteIncidence.get(note.id) === 1;
      if (singleTarget) {
        note.noteShape = 'callout';
        const location = sourceMap['nodes.' + ids.get(note.id) + '.kind'];
        sourceMap['nodes.' + ids.get(note.id) + '.noteShape'] = location ?? at;
        const { id, from, to, layout } = edge;
        edges[index] = { ...(id && { id }), from, to, kind: 'annotation', layout };
        endCaptions.delete(index);
        calloutRelations.add(index);
        if (viewRelation.decorated || viewRelation.stateCaption || view.navigation || view.endNotation || view.interfaces)
          diagnostics.push(withSourceContext({
            severity: 'warning', code: 'text-note-connection-noop', path: key, location: sourceMap[key + '.label'] ?? at,
            message: 'A single named-note connection becomes a callout; its heads, caption and arrow paint have no native displayed effect.',
            hint: 'Use canonical annotations to assign a styled tether or connect the note to multiple elements.',
          }, lines));
      } else {
        edge.kind = 'annotation';
        const stateCaption = viewRelation.stateCaption;
        if (stateCaption) edge.label = readInlineDisplay(stateCaption.value, stateCaption.location).text;
        delete edge.guard;
        delete edge.effect;
        delete edge.trigger;
        delete edge.interfaces;
        edge.style = { line: view.line ?? 'solid', ...edge.style };
        sourceMap[key + '.style.line'] ??= at;
        if (view.navigation) edge.navigation = view.navigation;
        else delete edge.navigation;
        if (view.endNotation) edge.endNotation = view.endNotation;
        else delete edge.endNotation;
      }
      sourceMap[key + '.kind'] = at;
      continue;
    }
    // PlantUML Deployment “Port [port, portIn, portOut]” draws a
    // connection to the square on a description container. Resolve
    // the real anchor before choosing that visual relationship. UML
    // 2.5.1 §11.3.3.1 defines the semantics of a formal Port separately.
    // https://plantuml.com/deployment-diagram#76402ab93d6541bf
    // https://www.omg.org/spec/UML/2.5.1/PDF
    const boundaryConnection = boundaryEnd(edge.from, from) || boundaryEnd(edge.to, to);
    const stateViewConnection = kind === 'transition' && (boundaryConnection || stateStencil(from) || stateStencil(to));
    const mixedDrawing = mixed && (mixedStateKinds.includes(from.kind) || mixedStateKinds.includes(to.kind) ||
      (Boolean(from.descriptionShape || to.descriptionShape) && !['generalization', 'realization'].includes(kind)));
    const descriptionConnection = kind !== 'transition' && (boundaryConnection || mixedDrawing || opaqueDescription(from) || opaqueDescription(to));
    const packageConnection = structuralViewKinds.has(kind) && (from.kind === 'package' || to.kind === 'package');
    if (viewRelation && (stateViewConnection || descriptionConnection || packageConnection)) {
      // PlantUML Class “Packages” permits the declaration after a link.
      // Once the endpoint scopes are known, restore the written ends of
      // graphical links. Dependency and Realization keep their UML roles
      // (2.5.1 §§7.7.3.1 and 7.7.3.4).
      // https://plantuml.com/class-diagram
      // https://www.omg.org/spec/UML/2.5.1/PDF
      const key = 'edges.' + index;
      const at = viewRelation.arrowLocation;
      const view = descriptionConnection || stateViewConnection ? graphicalRelationship(viewRelation.arrow, viewRelation.parsed)
        : packageRelationship(viewRelation.arrow, viewRelation.parsed);
      if (stateViewConnection) {
        // The stencil endpoint makes this a drawing connection. Its
        // caption stays literal, including text shaped like a guard.
        if (!view.navigation || viewRelation.parsed.dotted) return { ok: false, diagnostics: [withSourceContext({
          severity: 'error', code: 'text-syntax', path: '$', location: at,
          ...(viewRelation.parsed.dotted && viewRelation.parsed.kind === 'dependency' ? {
            message: 'State annotation and data connections use the directed solid-arrow grammar.',
            hint: 'Use --> or <--; notes and data panels retain presentation identity rather than becoming transitions.',
          } : {
            message: 'State transitions require a directed arrow.',
            hint: 'Use --> or <-- between states; unheaded structural associations use a separate structural diagram.',
          }),
        }, lines)] };
        for (const field of ['trigger', 'guard', 'effect'] as const) {
          delete edge[field];
          delete sourceMap[`${key}.${field}`];
        }
        if (viewRelation.stateCaption) {
          const label = readInlineDisplay(viewRelation.stateCaption.value, viewRelation.stateCaption.location);
          edge.label = label.text;
          mapInlineDisplay(sourceMap, `${key}.label`, label);
        }
      }
      if (viewRelation.reverse) {
        restoreWrittenViewEnds(edge, key, sourceMap);
        const captions = endCaptions.get(index);
        if (captions) endCaptions.set(index, captions.map(item => ({ ...item, end: item.end === 'source' ? 'target' : 'source' })));
      }
      edge.kind = 'view-connection';
      sourceMap[key + '.kind'] = at;
      // The solid Dependency default belongs to typed description
      // endpoints. A group or description Interface uses the written
      // arrow and authored paint.
      if (descriptionConnection && viewRelation.readerSolid && edge.style) {
        delete edge.style.line;
        delete sourceMap[key + '.style.line'];
        if (!Object.keys(edge.style).length) {
          delete edge.style;
          delete sourceMap[key + '.style'];
        }
      }
      if (edge.layout?.priority === 'normal') edge.layout.direction = edge.from === edge.to ? 'right' : view.direction;
      else if (edge.layout && viewRelation.reverse) edge.layout.direction = oppositeDirection[edge.layout.direction];
      if (view.navigation) {
        edge.navigation = view.navigation;
        sourceMap[key + '.navigation'] = at;
      } else {
        delete edge.navigation;
        delete sourceMap[key + '.navigation'];
      }
      if (view.endNotation) {
        edge.endNotation = view.endNotation;
        sourceMap[key + '.endNotation'] = at;
      }
      if (view.line && edge.style?.line === undefined) {
        edge.style = { ...edge.style, line: view.line };
        sourceMap[key + '.style'] ??= at;
        sourceMap[key + '.style.line'] = at;
      }
      continue;
    }
    const instance = from.kind === 'object' || to.kind === 'object';
    // UML 2.5.1 §7.7.3.4 gives Realization two NamedElements. A source
    // lollipop can preserve an existing InstanceSpecification as its
    // client. Ordinary instance arrows still lower to typed link views.
    // https://www.omg.org/spec/UML/2.5.1/PDF
    const lollipop = to.kind === 'interface' && to.interfaceNotation === 'circle' && !to.classifierSymbol;
    const inferredRealization = kind === 'realization' && edge.realizationType === undefined && !lollipop;
    if (instance && (kind === 'composition' || kind === 'aggregation' || kind === 'generalization' || inferredRealization)) {
      // UML 2.5.1 §§9.2 and 9.8 distinguish a Classifier from an
      // InstanceSpecification. Only carry the source symbol on an instance link.
      edge.linkNotation = kind;
      edge.kind = 'link';
      sourceMap[`edges.${index}.linkNotation`] = sourceMap[`edges.${index}.layout`]!;
    } else if ((type === 'object' && !attachmentOutputClass || instance && edge.interfaces) && edge.kind === 'association') {
      edge.kind = 'link';
    }
  }
  if (calloutRelations.size) for (const field of Object.keys(sourceMap)) {
    const edgeField = /^edges\.(\d+)\.([^.]*)/.exec(field);
    if (edgeField && calloutRelations.has(Number(edgeField[1])) && !['from', 'to', 'kind', 'layout'].includes(edgeField[2]!))
      delete sourceMap[field];
  }
  // PlantUML Class, “Note on links”. Bind after note annotations have
  // taken their final relationship kind. Every note on the same preceding
  // relationship shares the same canonical ID, including after declarations.
  // https://plantuml.com/class-diagram
  if (relationshipNotes.length) {
    const ids = new Set(edges.flatMap(edge => edge.id ? [edge.id] : []));
    for (const { note, index, relationship, position, at } of relationshipNotes) {
      const edge = edges[relationship]!;
      if (edge.kind === 'annotation') return { ok: false, diagnostics: [withSourceContext({
        severity: 'error', code: 'text-syntax', path: '$', location: at,
        message: 'A link note requires a relationship or view connection.',
        hint: 'Write note on link after the intended relationship.',
      }, lines)] };
      if (edge.id === undefined) {
        do edge.id = '_text_edge_' + nextNoteId++;
        while (ids.has(edge.id));
        ids.add(edge.id);
        sourceMap['edges.' + relationship + '.id'] = sourceMap['edges.' + relationship] ?? at;
      }
      note.attachment = { edge: edge.id, position, floating: false };
      sourceMap['nodes.' + index + '.attachment.edge'] = at;
      sourceMap['nodes.' + index + '.attachment.position'] = at;
    }
  }
  if (flatPackages.length) {
    const { index, location } = flatPackages[0]!;
    const hasConnection = edges.some(edge => endpointOwner(edge.from) === nodes[index] || endpointOwner(edge.to) === nodes[index]);
    const classifierReader = hasConnection || type === 'object' && edges.length === 0;
    return { ok: false, diagnostics: [withSourceContext({
      severity: 'error', code: 'text-syntax', path: '$', location,
      ...(classifierReader ? {
        message: 'The Class reader requires package brace bodies.',
        hint: 'Write package Scope {} or a brace body; flat package declarations use the Description reader.',
      } : {
        message: 'Packages in a class diagram require a brace body.',
        hint: 'Write package Scope { ... }; use package Scope {} for an empty package.', expected: ['{'],
      }),
    }, lines)] };
  }
  if (type === 'deployment' || type === 'component') {
    const legacy = umlVersion === '1.4' || umlVersion === '1.5';
    if (legacy) {
      const containsClassifier = nodes.some(node => ['class', 'object', 'datatype', 'enumeration', 'association-class'].includes(node.kind));
      const foreign = nodes.findIndex(node => ['device', 'component', 'artifact'].includes(node.kind));
      if (containsClassifier && foreign !== -1 && !mixingDirective) return { ok: false, diagnostics: [withSourceContext({
        severity: 'error', code: 'text-syntax', path: '$', location: sourceMap[`nodes.${foreign}`],
        message: 'Mixed classifiers/objects and description/state elements require allowmixing.',
        hint: 'Add allowmixing or allow_mixing before the first description/state declaration.',
      }, lines)] };
      if (type === 'component') for (const edge of edges) {
        if (edge.kind === 'connector') edge.kind = 'association';
      }
    } else if (mixingDirective) return { ok: false, diagnostics: [withSourceContext({
      severity: 'error', code: 'text-unsupported', path: '$', location: mixingDirective,
      message: 'Compact mixed notation is available in legacy Component and Deployment diagrams.',
      hint: 'Select UML 1.4 or 1.5, or author the modern diagram using one supported notation family.',
    }, lines)] };
  }
  for (const [index, captions] of endCaptions) {
    const edge = edges[index]!;
    // PlantUML Class “Label on relations” supplies the quoted end syntax.
    // Classify the captions after any Instance link lowering so a
    // displayed inheritance name keeps its own role.
    // https://plantuml.com/class-diagram#4a705b44651caa59
    const displayOnly = ['annotation', 'view-connection', 'dependency', 'realization', 'generalization'].includes(edge.linkNotation ?? edge.kind) ||
      edge.endNotation?.source === 'generalization' || edge.endNotation?.target === 'generalization' ||
      (type === 'package' && (endpointOwner(edge.from)?.kind === 'package' || endpointOwner(edge.to)?.kind === 'package'));
    for (const { end, caption } of captions) assignStructuralEndCaption(edge, end, caption, displayOnly, `edges.${index}`, sourceMap);
  }
  const typedAssociations = ['association', 'directed-association', 'composition', 'aggregation'];
  const tetheredRelations = [...typedAssociations, 'link', 'dependency', 'realization', 'generalization'];
  for (const { left, right, box: boxIndex, inferred, edgeCount, source, location } of associationTuples) {
    const box = nodes[boxIndex]!;
    if (inferred && box.kind === 'object') {
      const point = sourceMap[`nodes.${boxIndex}.id`] ?? sourceMap[`nodes.${boxIndex}.kind`] ?? source.box.at;
      return { ok: false, diagnostics: [withSourceContext({ severity: 'error', code: 'text-syntax', path: '$', location: point,
        message: 'This declaration cannot replace the earlier classifier identity of "' + box.id + '".',
        hint: 'Declare the object before its relationship box attachment.' }, lines)] };
    }
    const leftNode = nodes[ids.get(left)!]!, rightNode = nodes[ids.get(right)!]!;
    let slot = edgeCount - 1;
    for (; slot >= 0; slot--) {
      const candidate = edges[slot]!;
      if (tetheredRelations.includes(candidate.kind) &&
        (candidate.from === left && candidate.to === right || candidate.from === right && candidate.to === left)) break;
    }
    let edge = edges[slot];
    if (!edge || edge.associationClass || edge.associationAttachment) {
      edge = edge ? { ...edge } : { from: left, to: right, kind: leftNode.kind === 'object' || rightNode.kind === 'object' ? 'link' : 'association' };
      delete edge.id;
      delete edge.associationClass;
      delete edge.associationAttachment;
      slot = edges.length;
      edges.push(edge);
      sourceMap[`edges.${slot}`] = location;
      sourceMap[`edges.${slot}.from`] = source.left.at;
      sourceMap[`edges.${slot}.to`] = source.right.at;
    }
    const path = `edges.${slot}`;
    const formal = box.kind === 'class' && box.id !== left && box.id !== right && typedAssociations.includes(edge.kind) &&
      leftNode.kind !== 'object' && rightNode.kind !== 'object' && box.parent === leftNode.parent && box.parent === rightNode.parent;
    if (formal) {
      box.kind = 'association-class';
      edge.associationClass = box.id;
      sourceMap[`${path}.associationClass`] = source.box.at;
    }
    const solid = !source.dotted;
    const views = Object.keys(source.presentation);
    if (!formal || source.label || solid || views.length) {
      edge.associationAttachment = { node: box.id, ...(source.label && { label: source.label.text }),
        ...(solid && { style: { line: 'solid' } }), ...source.presentation };
      const prefix = `${path}.associationAttachment`;
      sourceMap[`${prefix}.node`] = source.box.at;
      if (source.label) sourceMap[`${prefix}.label`] = source.label.location;
      if (solid) sourceMap[`${prefix}.style.line`] = source.shaftAt;
      for (const view of views) sourceMap[`${prefix}.${view}`] = source.shaftAt;
    }
  }
  diagnostics.push(...applyComponentStyle(nodes, sourceMap, componentStyles, lines));
  pageStyles.finishSourceLinks();
  lowerMemberCompartments(nodes, memberSeparators, sourceMap);
  // PlantUML Class, “Arrows from/to class members”. The relationship
  // binds its owner and direction first. Check row selectors only after
  // bodies and outside member statements have all arrived.
  // https://plantuml.com/class-diagram
  for (const [index, edge] of edges.entries()) for (const [end, field] of
    [['from', 'fromMember'], ['to', 'toMember']] as const) {
    const fragment = edge[field];
    if (fragment === undefined) continue;
    const owner = nodes[ids.get(edge[end])!];
    if (owner && memberSelectorOwner(owner) && selectedMember(owner, fragment)) continue;
    const path = `edges.${index}.${field}`;
    warnMissingMember(fragment, sourceMap[path]!);
    delete edge[field];
    delete sourceMap[path];
  }
  if (type === 'state') pageStyles.applyStateCaptionPlacement(edges);
  const headLimit = pageStyles.finishGraphHeadPaint(type, edges);
  if (headLimit) return { ok: false, diagnostics: [...pageStyles.diagnostics, headLimit] };
  let orderedNodes = nodes;
  const declaredFirst = promotedImplicitPackage || implicitDescriptionRoles.size || nodes.some(node => node.objectNotation === 'json');
  if (provisionalEndpoints.size || declaredFirst) {
    const retained = nodes.flatMap((_, index) => provisionalEndpoints.has(index) || discardedHistory.has(index) ? [] : [index]);
    const order = declaredFirst
      ? [...declaredNodes, ...retained.filter(index => !declaredNodes.has(index))]
      : retained;
    reorderIndexedLocations(sourceMap, 'nodes', order);
    orderedNodes = order.map(index => nodes[index]!);
  } else if (type === 'state') {
    orderedNodes = orderStateNodes(nodes, stateDeclarations, sourceMap, discardedHistory);
  }
  if ((type === 'deployment' || type === 'state') && sourceMap['nodes.0']) sourceMap.type ??= sourceMap['nodes.0'];
  if (layoutGroups.length) {
    const retained = new Set(orderedNodes.map(node => node.id));
    layoutGroups.forEach((group, index) => {
      const prefix = `layoutGroups.${index}.members.`;
      const ordinary = group.members.map((id, i) => {
        const at = sourceMap[prefix + i]!;
        delete sourceMap[prefix + i];
        return { id, at };
      });
      // Supplier clauses introduce inferred nodes before declaring the
      // client on the same row. Stable sorting keeps token order across
      // several suppliers and preserves matching physical origins.
      const ordered = [...deferredGroupMembers.get(index) ?? [], ...ordinary].sort((a, b) => a.at.line - b.at.line);
      const seen = new Set<string>();
      group.members = [];
      for (const { id, at } of ordered) {
        if (seen.has(id) || !retained.has(id)) continue;
        seen.add(id);
        sourceMap[prefix + group.members.length] = at;
        group.members.push(id);
      }
    });
  }
  if (stateDescription) {
    if (type === 'state') sourceMap.stateDescription = stateDescription.location;
    else diagnostics.push(withSourceContext({ severity: 'warning', code: 'text-state-description-noop', path: '$',
      location: stateDescription.location, message: 'Empty State description controls have no displayed effect without State boxes.',
      hint: 'Use this directive in a State view; Class compartments use hide/show fields, methods or members.',
    }, lines));
  }
  const exportOptions = sizing.finish();
  pageStyles.bindPortStereotypeCase(orderedNodes);
  pageStyles.bindGraphTypography(orderedNodes, edges);
  const documentStyle = pageStyles.finish(type, annotations.fields, exportOptions);
  diagnostics.push(...sizing.diagnostics, ...pageStyles.diagnostics);
  if (sizing.diagnostics.some(row => row.severity === 'error')) return { ok: false, diagnostics };
  if (pageStyles.error) return { ok: false, diagnostics: [...diagnostics, pageStyles.error] };
  if ((documentStyle.layoutOptions?.groupInheritance ?? 1) >= 2) {
    for (const { edge, index, target, location } of deferredClauses) {
      if (!separateWrittenInheritance('<|--', undefined, endpointOwner(edge.to), undefined)) continue;
      edge.inheritanceGrouping = 'separate';
      sourceMap[`edges.${index}.inheritanceGrouping`] = { ...location, column: location.column + target.clauseAt };
    }
    for (const [index, written] of structuralViews) {
      const edge = edges[index]!;
      const first = endpointOwner(written.reverse ? edge.to : edge.from);
      const last = endpointOwner(written.reverse ? edge.from : edge.to);
      const direction = written.placement && written.parsed.reverse ? oppositeDirection[written.placement] : written.placement;
      if (edge.kind === 'annotation' || !separateWrittenInheritance(written.arrow, direction, first, last)) continue;
      edge.inheritanceGrouping = 'separate';
      sourceMap[`edges.${index}.inheritanceGrouping`] = written.arrowLocation;
    }
  }

  if (documentStyle.stereotypeDelimiters === 'angle') {
    for (const [index, node] of orderedNodes.entries()) {
      const labels = classifierLabels.get(node);
      if (labels) applyClassifierLabels(node, index, labels.labels, labels.location, sourceMap, true);
    }
  }
  clearInlineGraphArrowGradients(edges, documentStyle.styleRules, sourceMap);
  if (documentStyle.styleRules && edges.some(edge => edge.styleClasses?.length)) {
    const issue = lowerLinkStyleSnapshots(documentStyle.styleRules,
      edges.map((link, index) => ({ link, path: 'edges.' + index })),
      { diagram: type, target: 'edge', ownerIds: orderedNodes.map(node => node.id) }, sourceMap, lines);
    if (issue) return { ok: false, diagnostics: [...diagnostics, issue] };
  }
  // Compact Inkstick source keeps Map panels across hide and show.
  // Encode the exemption so canonical JSON and the SDK replay it.
  if (orderedNodes.some(node => node.objectNotation === 'map')) {
    for (const { rule } of views) {
      if (rule.area === 'element' && (rule.action === 'hide' || rule.action === 'show'))
        rule.excludeNotations = ['object-map'];
    }
  }
  const graphViews = finishGraphViews(views, orderedNodes, type, !mixingDirective && !edges.length, sourceMap, lines,
    resolvePortView, namedPackageScope && !mixingDirective ? namespaceSeparator : undefined);
  diagnostics.push(...graphViews.diagnostics);
  if (graphViews.diagnostics.some(row => row.severity === 'error')) return { ok: false, diagnostics };
  for (const [index, node] of orderedNodes.entries()) {
    const shape = packageShapes.get(node);
    if (node.kind !== 'package' || !shape) continue;
    const { packageFrame, ...style } = node.style ?? {};
    node.style = { ...style, packageStyle: shape.value };
    delete sourceMap[`nodes.${index}.style.packageFrame`];
    sourceMap[`nodes.${index}.style.packageStyle`] = shape.at;
    if (shape.hideCaption) {
      sourceMap[`viewRules.${graphViews.rules.length}`] = shape.at;
      graphViews.rules.push({ action: 'hide', area: 'stereotype', selector: { kind: 'id', value: node.id } });
    }
  }
  diagnostics.push(...pageStyles.packageFrameWarnings(orderedNodes, edges));
  for (const [id, at] of stateLabelHides) {
    sourceMap[`viewRules.${graphViews.rules.length}`] = at;
    graphViews.rules.push({ action: 'hide', area: 'stereotype', selector: { kind: 'id', value: id } });
  }
  // PlantUML Class “Hide classes” and Deployment “Packages and nested
  // elements” project native hidden scopes. UML 2.5.1 §14.2.4.4 keeps
  // a State's enclosing frame distinct from its authored substates.
  // https://plantuml.com/class-diagram
  // https://plantuml.com/deployment-diagram#f36f2582540e74f1
  // https://www.omg.org/spec/UML/2.5.1/PDF
  const scopeOwners = new Set(orderedNodes.flatMap(node => node.parent ? [node.parent] : []));
  const firstScopeHide = mixingDirective ? -1 : graphViews.rules.findIndex(rule => rule.action === 'hide' &&
    rule.area === 'element' && orderedNodes.some(node => scopeOwners.has(node.id) && matchesNodeViewRule(node, rule, true)));
  let viewOptions: ViewOptions | undefined;
  if (firstScopeHide >= 0) {
    const at = sourceMap[`viewRules.${firstScopeHide}`] ?? sourceMap.$!;
    viewOptions = { hiddenAncestors: 'mask' };
    sourceMap.viewOptions = sourceMap['viewOptions.hiddenAncestors'] = at;
    if (type === 'state') {
      const frames = orderedNodes.flatMap((node, index) => node.kind === 'state' && scopeOwners.has(node.id)
        ? [{ owner: node.id, at: sourceMap[`nodes.${index}`] ?? at }] : []);
      if (frames.length) {
        viewOptions.retainHiddenFrames = frames.map(({ owner }) => ({ owner, when: 'enclosed-content' }));
        frames.forEach((frame, index) => { sourceMap[`viewOptions.retainHiddenFrames.${index}.owner`] = frame.at; });
      }
    }
  }
  // The last separator captions the complete compact view. Earlier
  // declarations keep the paths selected when their names were read.
  const namespaceJoin = namespaceLayout === 'compact' && namespaceSeparator && namespaceSeparator !== '.'
    ? namespaceSeparator : undefined;
  if (namespaceJoin && namespaceSeparatorAt) sourceMap.namespaceDisplaySeparator = namespaceSeparatorAt;
  // Apply the final sheet orientation once, even for relationships
  // declared before it. Only each hint is transposed.
  if (sheetDirection === 'right') for (const edge of edges) {
    if (edge.layout) edge.layout.direction = lateralHint[edge.layout.direction];
  }
  const packageOnlyPromotion = promotedPackages.size > 0 && !hasHeader && !mixed &&
    orderedNodes.every(node => node.kind === 'package' || node.kind === 'note');
  const outputType = attachmentOutputClass ? 'class' : packageOnlyPromotion ? 'package' : type;
  const placement = lowerLegacyImplementationPlacement({
    version: 1 as const, type: outputType, nodes: orderedNodes, edges, ...annotations.fields, ...mainframe.fields, ...documentStyle,
    ...(mixed && { mixedView: true as const }),
    ...(umlVersion !== undefined && { umlVersion }),
    ...(sheetDirection && { direction: sheetDirection }),
    ...(layoutGroups.length && { layoutGroups }),
    ...(namespaceLayout && { namespaceLayout }),
    ...(namespaceJoin && { namespaceDisplaySeparator: namespaceJoin }),
    ...(graphViews.rules.length && { viewRules: graphViews.rules }),
    ...(viewOptions && { viewOptions }),
    ...(type === 'state' && stateDescription && { stateDescription: stateDescription.mode }),
    ...(allowEmptyPage && !orderedNodes.length && !edges.length && !layoutGroups.length && { emptyView: true as const }),
  });
  for (const { edge, node } of placement.appended) {
    const location = sourceMap[`nodes.${node}`];
    if (location) sourceMap[`edges.${edge}`] = location;
  }
  return { ok: true, input: placement.input, sourceMap, diagnostics, sourceStyleFamily: outputType };
}
