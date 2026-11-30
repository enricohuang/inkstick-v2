import { createHash } from 'node:crypto';
import type { Diagram } from '../model.js';
import { graphViewEdgeHidden, projectGraphView } from '../graph-view.js';
import { graphNoteAttachmentView } from './graph-note-attachment-view.js';
import { jsonDataText } from '../json-data.js';
import { richDocumentPlainText } from '../rich-blocks.js';
import type { RendererName } from './backend.js';
import { escapeXml } from './text.js';

const rootElement = /^<svg\b[^>]*>/;
const titleOverride = ' data-svg-title-override="true"';
const descriptionOverride = ' data-svg-description-override="true"';
// XML 1.0 §4.1 permits numeric character references. Keep authored tabs
// in parsed alternatives while drawn captions use measured tab positions.
// https://www.w3.org/TR/xml/#sec-references
const escapeAlternative = (value: string) => escapeXml(value).replaceAll('\t', '&#9;');

function identifierSuffix(title: string, description: string | undefined): string {
  return '-' + createHash('sha256').update(JSON.stringify([title, description])).digest('hex').slice(0, 16);
}

/** W3C SVG 2 §§5.7 and 5.12 describe the text alternatives and ARIA
 * references. Separate root and tile ID namespaces keep nested viewport
 * labels addressable. The caller supplies escaped text for these elements.
 * https://www.w3.org/TR/SVG2/struct.html#DescriptionAndTitleElements */
function descriptionElements(prefix: string, title: string, description: string | undefined, suffix = '', interactive = false) {
  const titleId = prefix + '-title' + suffix;
  const descId = prefix + '-desc' + suffix;
  const identifiers = description === undefined ? titleId : `${titleId} ${descId}`;
  return {
    attributes: ` role="${interactive ? 'group' : 'img'}" aria-labelledby="${identifiers}"`,
    elements: `<title id="${titleId}">${title}</title>` +
      (description === undefined ? '' : `<desc id="${descId}">${description}</desc>`),
  };
}

/** Summarize the canonical drawing when the author leaves description blank.
 * Each display field is flattened before composing the summary. SVG readers
 * can expose the participants, tracks or relationships as plain text. */
function defaultDescription(diagram: Diagram): string {
  const display = diagram.textFormat === 'creole' ? richDocumentPlainText : (value: string) => value;
  if (diagram.type === 'sequence') {
    if (!diagram.participants.length) return display(diagram.mainframe?.label ?? 'Sequence diagram.');
    const names = diagram.participants.map(row => display(row.label ?? row.id));
    return `Participants: ${names.join(', ')}.`;
  }
  if (diagram.type === 'timing') {
    const tracks = diagram.tracks.map(row => display(row.label ?? row.id));
    return `Timing tracks: ${tracks.join(', ')}; duration ${diagram.duration} ${diagram.unit}.`;
  }
  const view = graphNoteAttachmentView(projectGraphView(diagram));
  const nodes = view.diagram.nodes.filter(node => !view.hidden.has(node.id)).map(node => {
    const label = `${display(node.label ?? node.id)} (${node.kind})`;
    if (node.objectNotation === 'map') {
      const entries = (node.mapEntries ?? []).map(({ key, value }) =>
        value === undefined ? display(key) : `${display(key)} = ${display(value)}`);
      return `${label}, entries: ${entries.join('; ')}`;
    }
    return node.objectNotation === 'json' && node.jsonData ? `${label}, JSON data: ${jsonDataText(node.jsonData)}` : label;
  });
  const edges = view.diagram.edges.filter(edge => !graphViewEdgeHidden(edge, view)).map(edge => {
    const ends = edge.endNotation && Object.entries(edge.endNotation).map(([end, view]) => `${end} ${view}`).join(', ');
    const qualifiers = [
      edge.realizationType ? ` (${edge.realizationType})` : '',
      edge.linkNotation ? ` (${edge.linkNotation} view)` : '',
      ends === undefined ? '' : ` (${ends} view)`,
      edge.labelDirection ? `, name reads toward ${edge.labelDirection === 'source' ? edge.from : edge.to}` : '',
      edge.navigation ? `, navigation ${edge.navigation}:` : '',
    ];
    const fromRow = edge.fromEntry ?? edge.fromMember, toRow = edge.toEntry ?? edge.toMember;
    const from = fromRow === undefined ? edge.from : `${edge.from}::${fromRow}`;
    const to = toRow === undefined ? edge.to : `${edge.to}::${toRow}`;
    return `${from} ${edge.kind}${qualifiers.join('')} ${to}`;
  });
  return `Elements: ${nodes.join(', ')}. Relationships: ${edges.join('; ')}.`;
}

/** PlantUML SVG, “Option for SVG”. The exporter applies accessible text
 * after measurement, leaving drawn captions and the source model intact.
 * An explicit empty option stays empty. https://plantuml.com/svg */
export function describeDiagramSvg(svg: string, diagram: Diagram, renderer: RendererName): string {
  const options = diagram.exportOptions?.svg;
  const visibleTitle = diagram.textFormat === 'creole' ? richDocumentPlainText(diagram.title) : diagram.title;
  const title = options?.title ?? (visibleTitle || `${diagram.type} diagram`);
  const description = options?.description ?? (diagram.description || defaultDescription(diagram));
  const flags = (options?.title === undefined ? '' : titleOverride) + (options?.description === undefined ? '' : descriptionOverride);
  const presentation = descriptionElements('inkstick', escapeAlternative(title), escapeAlternative(description),
    flags ? identifierSuffix(title, description) : '', options?.interactive);
  return svg.replace(rootElement, opening => opening.slice(0, -1) +
    ` data-renderer="${renderer}"${flags}${presentation.attributes}>${presentation.elements}`);
}

/** A tile wraps an already serialized scene. Reuse its explicit, escaped
 * alternatives exactly once and retain the tile counter as the default name. */
export function describeTiledSvg(svg: string, number: number, count: number) {
  const opening = rootElement.exec(svg)?.[0] ?? '';
  const title = opening.includes(titleOverride)
    ? /<title\b[^>]*>([\s\S]*?)<\/title>/.exec(svg)?.[1] ?? '' : `Diagram page ${number} of ${count}`;
  const description = opening.includes(descriptionOverride)
    ? /<desc\b[^>]*>([\s\S]*?)<\/desc>/.exec(svg)?.[1] ?? '' : undefined;
  const suffix = opening.includes(titleOverride) || description !== undefined
    ? identifierSuffix(title.replaceAll('&#9;', '\t'), description?.replaceAll('&#9;', '\t')) : '';
  return descriptionElements('inkstick-page', title, description, suffix, opening.includes(' role="group"'));
}
