import { displayedBodyMember, memberLine } from '../members.js';
import { associationBox } from '../association-box.js';
import type { DiagramEdge, DiagramNode, GraphDiagram, Member, NodeKind } from '../model.js';
import { escapeXml } from '../render/text.js';
import { richDocumentPlainText } from '../rich-blocks.js';

export const htmlClassifierKinds = ['class', 'association-class', 'interface', 'enumeration', 'datatype', 'stereotype', 'metaclass'] as const;
const classifierKinds: ReadonlySet<NodeKind> = new Set(htmlClassifierKinds);
const contextKinds: ReadonlySet<NodeKind> = new Set([...htmlClassifierKinds, 'package', 'group']);
const classifierFile = (id: string) => 'classifier-' + id + '.html';
const endpointOwner = (end: string) => end.split('.')[0]!;

export const isCatalogClassifier = (node: DiagramNode): boolean => classifierKinds.has(node.kind);
export const isCatalogContext = (node: DiagramNode): boolean => contextKinds.has(node.kind);

interface Row { key: string; member: Member; operation: boolean }

function memberRows(node: DiagramNode): Row[] {
  return [
    ...node.attributes.map((member, index) => ({ key: 'attributes.' + index, member, operation: false })),
    ...node.operations.map((member, index) => ({ key: 'operations.' + index, member, operation: true })),
    ...node.body.map((value, index) => {
      const member = displayedBodyMember(node, index);
      const kind = typeof member === 'string' ? undefined : member.displayKind;
      const operation = kind === undefined ? node.kind === 'enumeration' && value.includes('(') : kind === 'method';
      return { key: 'body.' + index, member, operation };
    }),
  ];
}

function featureSection(rows: readonly Row[], operation: boolean, plain: (value: string) => string, creole: boolean): string {
  const heading = operation ? 'Methods' : 'Fields';
  const items = rows.filter(row => row.operation === operation).map(({ key, member }) => {
    const label = memberLine(member, operation);
    const appearance = (label.underline ? ' class="static"' : '') + (label.italic ? ' style="font-style:italic"' : '');
    let text = label.text;
    if (typeof member !== 'string') {
      if (member.display === undefined && member.visibility === 'private') text = '−' + text.slice(1);
      // Protected and package visibility markers must survive rich text
      // parsing as literal punctuation in the signature.
      if (creole && text.startsWith('#') && (member.visibility === 'protected' || member.literalPrefix)) text = '&#35;' + text.slice(1);
      if (creole && text.startsWith('~') && (member.visibility === 'package' || member.literalPrefix)) text = '&#126;' + text.slice(1);
    }
    return `<li data-member="${key}" data-operation="${operation}"><code${appearance}>${escapeXml(plain(text))}</code></li>`;
  });
  return `<section><h2>${heading}</h2>${items.length ? '<ul>' + items.join('') + '</ul>' : '<p>No ' + heading.toLowerCase() + '.</p>'}</section>`;
}

function explicitStereotypes(node: DiagramNode): string[] {
  const values = node.stereotypes ?? (node.stereotype === undefined ? [] : [node.stereotype]);
  return values.map(value => {
    if (typeof value === 'string') return '«' + value + '»';
    const label = value.label ?? value.name;
    if (value.delimiters === 'none') return label;
    return value.delimiters === 'angle' ? '<<' + label + '>>' : '«' + label + '»';
  });
}

/** UML 2.5.1 §§9.2.3.2 and 11.5.3, formal/17-12-05. Keep generalization
 * ends and association navigability distinct. The catalog arrow is a
 * display indication and never moves the canonical from/to identities.
 * https://www.omg.org/spec/UML/2.5.1/PDF */
function arrow(edge: DiagramEdge): string {
  if (edge.navigation === 'both') return '↔';
  if (edge.navigation === 'source') return '←';
  if (edge.navigation === 'none' || (edge.kind === 'association' && !edge.navigation)) return '—';
  return '→';
}

function details(edge: DiagramEdge, reference: (endpoint: string) => string, plain: (value: string) => string): string[] {
  const fields: string[] = [];
  if (edge.sourceMultiplicity || edge.targetMultiplicity)
    fields.push(`<span class="detail cardinality">[${escapeXml(edge.sourceMultiplicity ?? '')} → ${escapeXml(edge.targetMultiplicity ?? '')}]</span>`);
  if (edge.sourceRole || edge.targetRole)
    fields.push(`<span class="detail">${escapeXml(edge.sourceRole ?? '')} → ${escapeXml(edge.targetRole ?? '')}</span>`);
  if (edge.navigation) fields.push(`<span class="detail">navigation: ${edge.navigation}</span>`);
  if (edge.endNotation) fields.push(`<span class="detail">end views: ${escapeXml(JSON.stringify(edge.endNotation))}</span>`);
  if (edge.sourceQualifierLabel || edge.targetQualifierLabel)
    fields.push(`<span class="detail">qualifiers: ${escapeXml(edge.sourceQualifierLabel ?? '')} → ${escapeXml(edge.targetQualifierLabel ?? '')}</span>`);
  if (edge.sourceQualifiers || edge.targetQualifiers)
    fields.push(`<span class="detail">typed qualifiers: ${escapeXml(JSON.stringify({ source: edge.sourceQualifiers, target: edge.targetQualifiers }))}</span>`);
  if (edge.associationClass) fields.push(`<span class="detail">association class ${reference(edge.associationClass)}</span>`);
  if (edge.associationAttachment) {
    const label = edge.associationAttachment.label;
    fields.push(`<span class="detail">relationship attachment ${reference(edge.associationAttachment.node)}${label ? ' · ' + escapeXml(plain(label)) : ''}</span>`);
  }
  return fields;
}

interface Catalog { index: string; relationshipCount: number; pages: Iterable<{ entityId: string; fileName: string; title: string; body: string }> }

/** PlantUML “Class diagram”, Fields, Methods and Relations. Use the
 * validated model's identity and normalized member rows for navigation.
 * https://plantuml.com/class-diagram */
export function projectHtmlCatalog(model: GraphDiagram, classifiers: readonly DiagramNode[]): Catalog {
  const creole = model.textFormat === 'creole';
  const plain = creole ? richDocumentPlainText : (value: string) => value;
  const byId = new Map(model.nodes.map(node => [node.id, node]));
  const classifierIds = new Set(classifiers.map(node => node.id));
  const kind = (node: DiagramNode) => node.kind === 'class' && node.abstract ? 'abstract class' : node.kind;
  const name = (node: DiagramNode) => {
    const qualified = node.qualifiedName?.join('.');
    const display = plain(node.label ?? qualified ?? node.id) || qualified || node.id;
    if (!qualified || node.qualifiedName!.length < 2 || display === qualified) return display;
    return display === node.qualifiedName!.at(-1) ? qualified : qualified + ' — ' + display;
  };
  const reference = (endpoint: string) => {
    const [id, port] = endpoint.split('.') as [string, string?];
    const node = byId.get(id);
    const label = escapeXml((node ? name(node) : id) + (port ? '.' + port : ''));
    return classifierIds.has(id) ? `<a href="${classifierFile(id)}" data-reference="${id}">${label}</a>` : `<span>${label}</span>`;
  };
  const rowsByOwner = new Map<string, [number, DiagramEdge][]>();
  let relationshipCount = 0;
  for (const [index, edge] of model.edges.entries()) {
    const ends = [endpointOwner(edge.from), endpointOwner(edge.to)];
    if (!ends.some(id => classifierIds.has(id))) continue;
    const box = associationBox(edge);
    const members = new Set([...ends, ...(box ? [box] : [])]);
    for (const owner of members) {
      if (!classifierIds.has(owner)) continue;
      if (!rowsByOwner.has(owner)) rowsByOwner.set(owner, []);
      rowsByOwner.get(owner)!.push([index, edge]);
    }
    relationshipCount++;
  }
  const relationship = ([index, edge]: [number, DiagramEdge]) => {
    const navigation = edge.navigation ? ` data-navigation="${edge.navigation}"` : '';
    const label = edge.label ? ' : ' + escapeXml(plain(edge.label)) : '';
    const decorations = details(edge, reference, plain);
    return `<li data-edge="${edge.id ?? index}" data-from="${edge.from}" data-to="${edge.to}" data-kind="${edge.kind}"${navigation}>` +
      `${reference(edge.from)} <span class="relation-kind">${edge.kind}</span> ${arrow(edge)} ${reference(edge.to)}${label}` +
      (decorations.length ? ' ' + decorations.join(' ') : '') + '</li>';
  };
  const list = classifiers.map(node => `<li>${reference(node.id)} <span class="kind">${escapeXml(kind(node))}</span></li>`);
  const index = '<section aria-labelledby="catalog"><h2 id="catalog">Classifiers</h2>' +
    (list.length ? '<ul class="catalog">' + list.join('') + '</ul>' : '<p>No classifiers.</p>') + '</section>';

  function* pages() {
    for (const node of classifiers) {
      const parents: string[] = [];
      for (let current = node.parent ? byId.get(node.parent) : undefined; current; current = current.parent ? byId.get(current.parent) : undefined)
        parents.unshift(escapeXml(name(current)));
      const stereotypes = explicitStereotypes(node).map(label => escapeXml(plain(label)));
      const template = node.templateParameters?.length ?
        '<p>Template parameters: <code>' + escapeXml(node.templateParameters.join(', ')) + '</code></p>' : '';
      const rows = memberRows(node);
      const constraints = node.constraints.length ? '<section><h2>Constraints</h2><ul>' +
        node.constraints.map(value => '<li>' + escapeXml(plain(value)) + '</li>').join('') + '</ul></section>' : '';
      const related = rowsByOwner.get(node.id) ?? [];
      const relationshipList = related.length ? '<ul>' + related.map(relationship).join('') + '</ul>' : '<p>No relationships.</p>';
      const heading = name(node);
      const title = plain(node.label ?? node.id) || node.qualifiedName?.join('.') || node.id;
      const body = `<article data-entity="${node.id}" data-kind="${node.kind}"><p class="breadcrumb">${parents.join(' / ')}</p>` +
        `<p class="kind">${escapeXml(kind(node))}</p><h1>${escapeXml(heading)}</h1>` +
        (stereotypes.length ? '<p>' + stereotypes.join(' ') + '</p>' : '') + template +
        featureSection(rows, false, plain, creole) + featureSection(rows, true, plain, creole) + constraints +
        '<section><h2>Relationships</h2>' + relationshipList + '</section></article>';
      yield { entityId: node.id, fileName: classifierFile(node.id), title, body };
    }
  }

  return { index, relationshipCount, pages: pages() };
}
