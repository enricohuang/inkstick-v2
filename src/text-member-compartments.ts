import type { SourceLocation } from './diagnostics.js';
import type { DiagramNode, MemberCompartment } from './model.js';
import type { SourceMap } from './text-source.js';

const separators = new Map<string, MemberCompartment['separator']>([
  ['--', 'solid'], ['..', 'dotted'], ['==', 'double'], ['__', 'thin'],
]);

export interface LocatedMemberSeparator {
  separator: MemberCompartment['separator'];
  title?: string;
  at: SourceLocation;
}

/** PlantUML Class, “Advanced class body”. A named separator closes
 * with the same two punctuation characters. A lone opening marker
 * followed by text still belongs to a member caption.
 * https://plantuml.com/class-diagram */
export function readMemberSeparator(text: string, at: SourceLocation): LocatedMemberSeparator | undefined {
  const mark = text.slice(0, 2);
  const separator = separators.get(mark);
  if (!separator) return;
  if (text.length === 2) return { separator, at };
  if (text.length < 4 || !text.endsWith(mark)) return;
  const title = text.slice(2, -2).trim();
  return { separator, at, ...(title && { title }) };
}

/** The ordinary Class reader groups operations and properties. Once a
 * separator appears, the physical order of both kinds and the interleaved
 * colon statements controls the sections. Transfer the exact diagnostic
 * origins of fields and links to their new row addresses. */
export function lowerMemberCompartments(nodes: readonly DiagramNode[],
  byNode: ReadonlyMap<number, readonly LocatedMemberSeparator[]>, sourceMap: SourceMap): void {
  const renamedRows = new Map<string, string>();
  for (const [index, marks] of byNode) {
    const node = nodes[index]!;
    const owner = `nodes.${index}`;
    const path = owner + '.memberCompartments';
    const locatedRow = (field: string, rowIndex: number, row: MemberCompartment['rows'][number]) => {
      const key = owner + '.' + field + '.' + rowIndex;
      return { key, row, rowIndex, at: sourceMap[key]! };
    };
    const events = [
      ...marks,
      ...node.attributes.map((member, i) => locatedRow('attributes', i, { kind: 'attribute', member })),
      ...node.operations.map((member, i) => locatedRow('operations', i, { kind: 'operation', member })),
      ...node.body.map((member, i) => {
        const presentation = node.bodyPresentations?.[i];
        const textStyle = node.bodyTextStyles?.[i];
        return locatedRow('body', i, { kind: 'literal', member, ...(presentation && { presentation }), ...(textStyle && { textStyle }) });
      }),
    ].sort((a, b) => a.at.line - b.at.line || a.at.column - b.at.column);
    const sections: MemberCompartment[] = [{ separator: 'none', rows: [] }];
    sourceMap[path] = sourceMap[path + '.0'] = sourceMap[owner]!;
    for (const event of events) {
      if ('separator' in event) {
        const key = path + '.' + sections.length;
        sourceMap[key] = sourceMap[key + '.separator'] = event.at;
        if (event.title) sourceMap[key + '.title'] = event.at;
        sections.push({ separator: event.separator, rows: [], ...(event.title && { title: event.title }) });
      } else {
        const rows = sections.at(-1)!.rows;
        const key = path + '.' + (sections.length - 1) + '.rows.' + rows.length;
        sourceMap[key] = sourceMap[key + '.kind'] = event.at;
        renamedRows.set(event.key, key + '.member');
        if (event.row.kind === 'literal' && event.row.presentation)
          renamedRows.set(`${owner}.bodyPresentations.${event.rowIndex}`, key + '.presentation');
        if (event.row.kind === 'literal' && event.row.textStyle)
          renamedRows.set(`${owner}.bodyTextStyles.${event.rowIndex}`, key + '.textStyle');
        rows.push(event.row);
      }
    }
    node.memberCompartments = sections;
    node.attributes = [];
    node.operations = [];
    node.body = [];
    delete node.bodyPresentations;
    delete node.bodyTextStyles;
  }
  if (!renamedRows.size) return;
  for (const [key, at] of Object.entries(sourceMap)) {
    if (!key.startsWith('nodes.')) continue;
    const oldRow = key.split('.', 4).join('.');
    const newRow = renamedRows.get(oldRow);
    if (newRow === undefined) continue;
    sourceMap[newRow + key.slice(oldRow.length)] = at;
    delete sourceMap[key];
  }
}
