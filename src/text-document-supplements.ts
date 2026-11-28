import { withSourceContext, type Diagnostic, type SourceLocation } from './diagnostics.js';
import type { DocumentLegend, DocumentText } from './model.js';
import { isPageBorderBlock } from './text-page-border.js';
import { closingReference, readReferenceHeader } from './text-sequence-reference.js';
import { opensClassifierMembers, type SourceMap } from './text-source.js';

type Role = 'caption' | 'legend';
interface Opening {
  role: Role;
  alignment: DocumentText['alignment'];
  position: DocumentLegend['position'];
  value?: { text: string; column: number };
  error?: { message: string; column: number };
}
const command = /^(?:(left|center|right)\s+)?(caption|legend)(?=$|[\s:])/i;
const closer = /^end\s*(caption|legend)$/i;
const wrapper = /^@enduml(?:\s|$)/i;

/** PlantUML “Common commands”, caption and legend examples. Only an
 * exact placement phrase opens a legend body. A colon introduces a
 * literal inline caption even when it spells a placement phrase.
 * https://plantuml.com/commons */
function opening(statement: string): Opening | undefined {
  const match = command.exec(statement);
  if (!match) return;
  const role = match[2]!.toLowerCase() as Role;
  const result: Opening = { role, alignment: 'center', position: 'bottom' };
  const tail = statement.slice(match[0].length);
  let text = tail.trimStart(), column = statement.length - text.length;
  // These words are also legal participant or graph-end identities.
  if (/^(?:[-.]+[<>]|<[-.|]|\|[-.]|[ox*}][-.])/.test(text)) return;
  if (match[1]) return { ...result, error: { message: `Alignment before ${role} is not valid.`, column: 0 } };
  const literal = text.startsWith(':');
  if (literal) {
    text = text.slice(1).trimStart();
    if (!text) return { ...result, error: { message: 'A colon-separated document command needs display text.', column } };
    column = statement.length - text.length;
  }
  if (!text) return result;
  if (role === 'legend' && !literal) {
    const place = /^(?:(top|bottom)(?:\s+(left|center|right))?|(left|center|right))$/i.exec(text);
    if (place) return {
      ...result, position: (place[1]?.toLowerCase() ?? 'bottom') as DocumentLegend['position'],
      alignment: ((place[2] ?? place[3])?.toLowerCase() ?? 'center') as DocumentText['alignment'],
    };
  }
  if (role === 'legend' && text.length >= 2 && text.startsWith('"') && text.endsWith('"')) {
    text = text.slice(1, -1);
    column++;
  }
  return { ...result, value: { text, column } };
}

function closingRole(line: string): Role | undefined {
  return closer.exec(line)?.[1]?.toLowerCase() as Role | undefined;
}

/** Class members and reference bodies own their literal rows. Mask only
 * document metadata here, preserving physical rows for later diagnostics. */
export function outsideDocumentSupplements(lines: readonly string[]): string[] {
  let role: Role | undefined;
  let literal: 'brace' | 'reference' | 'style' | undefined;
  return lines.map(row => {
    const text = row.trim();
    if (role) {
      if (closingRole(text) === role || wrapper.test(text)) role = undefined;
      return '';
    }
    if (literal) {
      const closed = literal === 'brace' ? text === '}' : literal === 'style' ? /^<\/style>/i.test(text) : closingReference(text);
      if (closed) literal = undefined;
      return row;
    }
    if (opensClassifierMembers(text) || isPageBorderBlock(text)) literal = 'brace';
    else if (/^<style>\s*$/i.test(text)) literal = 'style';
    else {
      const reference = readReferenceHeader(text);
      if (reference && 'participants' in reference && !reference.caption) literal = 'reference';
      const supplement = opening(text);
      if (supplement) {
        if (!supplement.value && !supplement.error) role = supplement.role;
        return '';
      }
      if (closingRole(text)) return '';
    }
    return row;
  });
}

export class TextDocumentSupplements {
  readonly fields: { caption?: DocumentText; legend?: DocumentLegend } = {};
  error?: Diagnostic;

  constructor(private readonly lines: readonly string[], private readonly map: SourceMap) {}

  read(index: number, location: SourceLocation): number | undefined {
    const statement = this.lines[index]!.trim();
    const open = opening(statement);
    if (!open) {
      if (!closingRole(statement)) return;
      return this.fail(index, 'Unexpected metadata block closer.', location, 'Close only an open caption or legend block.');
    }
    if (open.error) return this.fail(index, open.error.message, {
      ...location, column: location.column + open.error.column,
    }, 'Put display text after caption or use a legend placement such as legend top right.');

    const rows: { text: string; at: SourceLocation }[] = [];
    let end = index;
    if (open.value) {
      let column = location.column + open.value.column;
      for (const text of open.value.text.split(/\\n/)) {
        rows.push({ text, at: { ...location, column } });
        column += text.length + 2;
      }
    } else {
      end++;
      while (end < this.lines.length && closingRole(this.lines[end]!.trim()) !== open.role) {
        const raw = this.lines[end]!, text = raw.trim();
        if (wrapper.test(text)) break;
        if (!text.startsWith("'")) rows.push({ text, at: { line: end + 1, column: raw.length - raw.trimStart().length + 1 } });
        end++;
      }
      if (end === this.lines.length || wrapper.test(this.lines[end]!.trim()))
        return this.fail(index, `Unclosed ${open.role} block.`, location, `Add end ${open.role} on its own line.`);
      if (!rows.length) return this.fail(index, `${open.role} needs display text.`, location, 'Include at least one display row.');
    }

    const path = `${open.role}.text`;
    const oldRows = this.fields[open.role]?.text.split('\n').length ?? 0;
    for (let offset = 0; offset < oldRows; offset++) delete this.map[`${path}.$display.${offset}`];
    for (const [offset, row] of rows.entries()) this.map[`${path}.$display.${offset}`] = row.at;
    this.map[open.role] = this.map[`${open.role}.alignment`] = location;
    // The block field starts at its first physical row. Display entries
    // locate tokens within that row after removing source indentation.
    this.map[path] = open.value ? rows[0]!.at : { ...rows[0]!.at, column: 1 };
    const block = { text: rows.map(row => row.text).join('\n'), alignment: open.alignment };
    if (open.role === 'legend') {
      this.fields.legend = { ...block, position: open.position };
      this.map['legend.position'] = location;
    } else this.fields.caption = block;
    return end;
  }

  private fail(index: number, message: string, location: SourceLocation, hint: string): number {
    this.error = withSourceContext({ severity: 'error', code: 'text-syntax', path: '$', message, location, hint }, this.lines);
    return index;
  }
}
