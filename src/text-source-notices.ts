import type { SourceLocation } from './diagnostics.js';
import { DocumentTextSchema, type DocumentText } from './model.js';
import type { SourceMap } from './text-source.js';

type NoticeRow = [text: string, origin: SourceLocation];
const noticeLengthLimit = DocumentTextSchema.shape.text.maxLength!;

/** Source notices use plain canonical annotations. Split generated rows
 * only at the canonical UTF-16 limit, keeping a surrogate pair together
 * and preserving the originating statement for both parts. */
export function sourceNoticeBlocks(rows: ReadonlyMap<string, SourceLocation>, map: SourceMap,
  source: readonly string[]): DocumentText[] {
  const ordered = [...rows].sort(([, a], [, b]) => a.line - b.line || a.column - b.column);
  const blocks: NoticeRow[][] = [];
  let length = 0;
  for (const [text, origin] of ordered) {
    for (let start = 0; start < text.length;) {
      let end = Math.min(start + noticeLengthLimit, text.length);
      if (end < text.length && /[\uD800-\uDBFF]/.test(text[end - 1]!)) end--;
      const row = text.slice(start, end);
      if (blocks.length === 0 || length + 1 + row.length > noticeLengthLimit) {
        blocks.push([]);
        length = 0;
      }
      blocks.at(-1)!.push([row, origin]);
      length += row.length + (length ? 1 : 0);
      start = end;
    }
  }
  return blocks.map((rows, index) => {
    const path = `notices.${index}`;
    map[path] = map[path + '.text'] = rows[0]![1];
    for (const [row, [, origin]] of rows.entries()) {
      // The banner is generated. Its display location refers to the
      // authored directive span, including its physical trailing space.
      const length = Math.max(0, (source[origin.line - 1]?.length ?? 0) - origin.column + 1);
      map[`${path}.text.$display.${row}`] = {
        ...origin,
        displayColumns: Array.from({ length }, (_, offset) => origin.column + offset),
        displayOrigins: [{ offset: 0, length, location: origin }],
      };
    }
    return {
      text: rows.map(([text]) => text).join('\n'),
      alignment: 'left', textAlignment: 'left', textFormat: 'plain',
      style: {
        padding: 3, color: '#ffdd88', background: '#ffffcc', fill: 'solid',
        width: 3, cornerRadius: 2.5, roughness: 0,
        text: { font: 'mono', size: 10, color: '#000000', padding: 0, bold: false, italic: false },
      },
    };
  });
}
