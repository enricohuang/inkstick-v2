import type { SourceLocation } from '../diagnostics.js';
import { maskPrefix, sourceEnvelopeHeader, sourceMarker } from '../source-wrappers.js';
import { SourceReadError, type PhysicalLine } from './source.js';

export class IncludeSelectionError extends Error {}

interface Selection {
  rows: PhysicalLine[];
  ignoredSelector?: boolean;
  unclosed?: SourceLocation;
}

function mask(row: PhysicalLine, prefix?: string): PhysicalLine {
  return { ...row, raw: maskPrefix(row.raw, prefix) };
}

/** In documented imports, an appended line keeps the original code column. */
function documentBody(rows: PhysicalLine[]): PhysicalLine[] {
  const output: PhysicalLine[] = [];
  let paused = false;
  for (const row of rows) {
    const control = sourceMarker(row.raw);
    const command = /^@(pause|unpause|append)(?:\s+(.*))?$/d.exec(control.text.trimEnd());
    if (!command) {
      if (!paused) output.push(row);
      continue;
    }
    if (command[1] === 'pause') paused = true;
    else if (!paused) throw new SourceReadError(
      'This included transport command requires an active @pause.',
      { ...row.location, column: control.column },
      'Add @pause before embedded host code; use @append for a UML line or @unpause to resume the included body.',
    );
    else if (command[1] === 'unpause') paused = false;
    else if (command[2]) output.push({
      ...row, raw: ' '.repeat(control.column + command.indices![2]![0] - 1) + command[2],
    });
  }
  return output;
}

function subpart(lines: PhysicalLine[], selector: string | undefined): PhysicalLine[] {
  if (!selector) throw new IncludeSelectionError('!includesub requires FILE!PART.');
  let prefix: string | undefined;
  let collecting = false, found = false;
  const rows: PhysicalLine[] = [];
  for (const line of lines) {
    const header = sourceEnvelopeHeader(line.raw);
    if (header) {
      prefix = header.command === 'start' ? header.prefix : undefined;
      continue;
    }
    const row = mask(line, prefix);
    const value = row.raw.trim();
    const start = /^!startsub\s+(\S+)$/.exec(value);
    if (start) {
      if (start[1] === selector) collecting = found = true;
    } else if (/^!endsub(?:\s|$)/.test(value)) {
      // Selection ends at the next closer, including a closer after an
      // intervening opener. Repeated matches resume at their own opener.
      collecting = false;
    } else if (collecting) {
      rows.push(row);
    }
  }
  if (!found) throw new IncludeSelectionError(`Subpart ${selector} was not found.`);
  return rows;
}

type Header = NonNullable<ReturnType<typeof sourceEnvelopeHeader>>;
interface Body {
  header: Header;
  start: SourceLocation;
  rows: PhysicalLine[];
  closed: boolean;
}

/** PlantUML Sources, “Include with identifier”, and Preprocessing, “Including
 * files”. Included bodies contribute source in the caller's scope.
 * https://plantuml.com/sources
 * https://plantuml.com/preprocessing */
export function selectIncludedSource(
  lines: PhysicalLine[], selector: string | undefined, section: boolean, pinned: boolean, web: boolean,
): Selection {
  let selected: Selection;
  if (section) {
    const rows = subpart(lines, selector);
    selected = { rows: pinned ? rows : documentBody(rows) };
  } else {
    const firstBody = pinned && !web;
    const blocks: Body[] = [];
    let current: Body | undefined;
    for (const line of lines) {
      const header = sourceEnvelopeHeader(line.raw);
      if (!current) {
        if (header?.command !== 'start') continue;
        current = { header, start: { ...line.location, column: header.column }, rows: [], closed: false };
        blocks.push(current);
      } else if (header?.command === 'end') {
        current.closed = true;
        current = undefined;
        if (firstBody) break;
      } else {
        current.rows.push(mask(line, current.header.prefix));
      }
    }
    const ignoredSelector = firstBody && selector !== undefined;
    if (!blocks.length) {
      if (!firstBody && selector !== undefined)
        throw new IncludeSelectionError('A diagram selector requires wrapped diagram blocks.');
      selected = { rows: lines, ...(ignoredSelector && { ignoredSelector }) };
    } else {
      const block = firstBody || selector === undefined ? blocks[0] : /^\d+$/.test(selector)
        ? blocks[Number(selector)] : blocks.find(({ header }) => header.sourceId === selector || header.outputName === selector);
      if (!block) throw new IncludeSelectionError(`Diagram selector ${selector} was not found.`);
      selected = {
        rows: pinned ? block.rows : documentBody(block.rows), ...(ignoredSelector && { ignoredSelector }),
        ...(!block.closed && { unclosed: block.start }),
      };
    }
  }
  if (pinned) {
    const rejected = selected.rows.find(row => row.raw.trimStart().startsWith('//'));
    if (rejected) throw new SourceReadError(
      'The pinned release rejects undecorated // rows in included source.',
      { ...rejected.location, column: 1 + rejected.raw.length - rejected.raw.trimStart().length },
      'Use apostrophe comments, or use a matching comment prefix on the module envelope; documented include behavior accepts whole-line // comments.',
    );
  }
  return selected;
}
