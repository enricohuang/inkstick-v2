import { withSourceContext, type Diagnostic, type SourceLocation } from './diagnostics.js';
import type { Diagram, DocumentLegend, DocumentText } from './model.js';
import { readInlineDisplay, type InlineDisplay } from './text-display.js';
import { jsonBodyEnd, readJsonHeader } from './text-json-data.js';
import { isPageBorderBlock } from './text-page-border.js';
import { closesSequenceAnnotation, readSequenceAnnotationHeader, type SequenceAnnotationHeader } from './text-sequence-annotations.js';
import { opensClassifierMembers, type SourceMap } from './text-source.js';
import { closesTimingNote, opensTimingNote } from './text-timing-notes.js';
import { svgSizePragma } from './text-width-pragma.js';

type Role = 'title' | 'header' | 'footer' | 'caption' | 'legend';
interface Opening {
  role: Role;
  alignment: DocumentText['alignment'];
  position: DocumentLegend['position'];
  value?: { text: string; column: number };
  error?: { message: string; column: number };
}
const command = /^(?:(left|center|right)\s+)?(title|header|footer|caption|legend)(?=$|[\s:])/i;
const closer = /^end\s*(title|header|footer|caption|legend)$/i;
const wrapper = /^@enduml(?:\s|$)/i;

/** PlantUML Common commands and Creole code blocks. Common indentation
 * belongs to source transport. Keep code indentation after that margin
 * and render its display commands as readable literal characters.
 * https://plantuml.com/commons
 * https://plantuml.com/creole */
function documentBody(rows: readonly { raw: string; line: number }[], role: Role): InlineDisplay[] {
  const common = rows.reduce((margin, { raw }) => raw.trim()
    ? Math.min(margin, raw.length - raw.trimStart().length) : margin, Infinity);
  let code = false;
  return rows.map(({ raw, line }) => {
    const trimmed = raw.trim();
    const fence = trimmed === '<code>' || trimmed === '</code>';
    const indent = !fence && (code || trimmed.startsWith('|_')) ? Math.min(common, raw.length)
      : raw.length - raw.trimStart().length;
    const value = !fence && (code || trimmed.startsWith('|_')) ? raw.slice(indent) : trimmed;
    const display = readInlineDisplay(value, { line, column: indent + 1 }, false,
      code && !fence ? 'code' : role === 'legend' ? 'literal' : 'caption');
    if (fence) code = trimmed === '<code>';
    return display;
  });
}

/** PlantUML “Common commands”, Title, Footer and header, and Legend.
 * Only an exact placement phrase opens a legend body; a colon makes
 * the following phrase literal. Alignment prefixes belong to margins.
 * https://plantuml.com/commons */
function opening(statement: string): Opening | undefined {
  const match = command.exec(statement);
  if (!match) return;
  const role = match[2]!.toLowerCase() as Role;
  const margin = role === 'header' || role === 'footer';
  const alignment = match[1]?.toLowerCase() as DocumentText['alignment'] | undefined;
  const result: Opening = { role, alignment: alignment ?? (role === 'header' ? 'right' : 'center'), position: 'bottom' };
  const tail = statement.slice(match[0].length);
  let text = tail.trimStart(), column = statement.length - text.length;
  // These words are also legal participant or graph-end identities.
  if (/^(?:[-.]+[<>]|<[-.|]|\|[-.]|[ox*}][-.])/.test(text)) return;
  if (alignment && !margin) return { ...result, error: { message: `Alignment before ${role} is not valid.`, column: 0 } };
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

/** Class members and Sequence annotations own their literal rows. Mask document
 * metadata and Timing note bodies for family inference while preserving rows. */
export function outsideDocumentAnnotations(lines: readonly string[]): string[] {
  let role: Role | undefined;
  let literal: 'brace' | 'style' | 'timing-note' | SequenceAnnotationHeader | undefined;
  let jsonEnd = -1;
  return lines.map((row, index) => {
    if (index <= jsonEnd) return '';
    const text = row.trim();
    if (role) {
      if (closingRole(text) === role || wrapper.test(text)) role = undefined;
      return '';
    }
    if (literal) {
      if (typeof literal === 'object') {
        // Shield caption rows before family, style and page inference.
        // Keep the header and every physical row index.
        if (closesSequenceAnnotation(text, literal)) literal = undefined;
        return '';
      }
      if (literal === 'timing-note') {
        if (closesTimingNote(text) || wrapper.test(text)) literal = undefined;
        return '';
      }
      const closed = literal === 'brace' ? text === '}' : /^<\/style>/i.test(text);
      if (closed) literal = undefined;
      return row;
    }
    if (opensClassifierMembers(text) || isPageBorderBlock(text)) literal = 'brace';
    else if (/^<style>\s*$/i.test(text)) literal = 'style';
    else {
      const json = readJsonHeader(text, { line: index + 1, column: row.length - row.trimStart().length + 1 });
      if (json && !('issue' in json)) {
        jsonEnd = jsonBodyEnd(lines, index, json.dataColumn);
        return row;
      }
      const annotation = readSequenceAnnotationHeader(text);
      if (annotation && 'participants' in annotation && !annotation.caption) literal = annotation;
      if (opensTimingNote(text)) literal = 'timing-note';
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

export class TextDocumentAnnotations {
  readonly fields: {
    title?: string; titleStyle?: Diagram['titleStyle'];
    header?: DocumentText; footer?: DocumentText; caption?: DocumentText; legend?: DocumentLegend;
  } = {};
  error?: Diagnostic;

  constructor(private readonly lines: readonly string[], private readonly map: SourceMap) {}

  read(index: number, location: SourceLocation): number | undefined {
    const statement = this.lines[index]!.trim();
    const open = opening(statement);
    if (!open) {
      if (!closingRole(statement)) return;
      return this.fail(index, 'Unexpected metadata block closer.', location, 'Close only an open document text block.');
    }
    if (open.error) return this.fail(index, open.error.message, {
      ...location, column: location.column + open.error.column,
    }, `Use ${open.role} followed by display text, or open a multiline block.`);

    let body: InlineDisplay[];
    let end = index;
    if (open.value) {
      body = [readInlineDisplay(open.value.text, { ...location, column: location.column + open.value.column })];
    } else {
      const rows: { raw: string; line: number }[] = [];
      end++;
      while (end < this.lines.length && closingRole(this.lines[end]!.trim()) !== open.role) {
        const raw = this.lines[end]!, text = raw.trim();
        if (wrapper.test(text)) break;
        if (/^!pragma(?=\s|$)/i.test(text) && !svgSizePragma.test(text)) {
          // PlantUML Common commands and Interactive SVG reserve pragma
          // for the diagram reader. Multiline metadata reports the command
          // span; inline captions and classifier members have other rules.
          // https://plantuml.com/commons
          // https://plantuml.com/svg#interactive-svg
          const at = { line: end + 1, column: raw.length - raw.trimStart().length + 1 };
          this.error = withSourceContext({ severity: 'error', code: 'text-unsupported', path: '$',
            message: 'This preprocessing directive is not implemented.',
            hint: 'See docs/preprocessing.md for supported directives, or provide expanded display text.',
            location: at, endLocation: { ...at, column: at.column + '!pragma'.length },
          }, this.lines);
          return end;
        }
        if (!text.startsWith("'")) rows.push({ raw, line: end + 1 });
        end++;
      }
      if (end === this.lines.length || wrapper.test(this.lines[end]!.trim()))
        return this.fail(index, `Unclosed ${open.role} block.`, location, `Add end ${open.role} on its own line.`);
      if (!rows.length) return this.fail(index, `${open.role} needs display text.`, location, 'Include at least one display row.');
      body = documentBody(rows, open.role);
    }

    const path = open.role === 'title' ? 'title' : `${open.role}.text`;
    const previous = this.fields[open.role];
    const oldRows = (typeof previous === 'string' ? previous : previous?.text)?.split(/\r\n|\r|\n/).length ?? 0;
    for (let offset = 0; offset < oldRows; offset++) delete this.map[`${path}.$display.${offset}`];
    // A row-ending CR joins the physical LF separator as one break.
    const origins = body.flatMap(({ text, rows }, row) => text.endsWith('\r') && row + 1 < body.length ? rows.slice(0, -1) : rows);
    for (const [offset, row] of origins.entries()) this.map[`${path}.$display.${offset}`] = row;
    this.map[open.role] = location;
    const content = body.map(row => row.text).join('\n');
    const alignment = body.reduce<InlineDisplay['alignment']>((current, row) => row.alignment ?? current, undefined);
    if (open.role === 'title') {
      this.fields.title = content;
      delete this.map['titleStyle.text.alignment'];
      if (alignment) {
        this.fields.titleStyle = { text: { alignment: alignment.value } };
        this.map['titleStyle.text.alignment'] = alignment.location;
      } else delete this.fields.titleStyle;
      return end;
    }
    this.map[`${open.role}.alignment`] = location;
    // The block field starts at its first physical row. Display entries
    // locate tokens within that row after removing source indentation.
    this.map[path] = open.value ? body[0]!.location : { ...body[0]!.location, column: 1 };
    // The annotation command positions its box. A caption control
    // aligns the rows within that box and does not move the box.
    const field = `${open.role}.textAlignment`;
    delete this.map[field];
    if (alignment) this.map[field] = alignment.location;
    const block = { text: content, alignment: open.alignment, ...(alignment && { textAlignment: alignment.value }) };
    if (open.role === 'legend') {
      this.fields.legend = { ...block, position: open.position };
      this.map['legend.position'] = location;
    } else this.fields[open.role] = block;
    return end;
  }

  private fail(index: number, message: string, location: SourceLocation, hint: string): number {
    this.error = withSourceContext({ severity: 'error', code: 'text-syntax', path: '$', message, location, hint }, this.lines);
    return index;
  }
}
