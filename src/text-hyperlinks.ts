import type { SourceLocation } from './diagnostics.js';
import { HyperlinkError, parseInlineLink, type Hyperlink } from './hyperlinks.js';

export type SourceColumn = (offset: number) => SourceLocation;

export function hyperlinkIssue(at: SourceColumn, offset: number, message: string, hint: string, code = 'text-syntax') {
  return { issue: { location: at(offset), message, hint, code } };
}

/** PlantUML “Using Hyperlinks”, Format definition, describes one URL and
 * tooltip form for display text, declaration suffixes and URL commands.
 * A whole element clause requires a destination or tooltip. A display
 * span can retain empty or malformed markup as literal text instead.
 * https://plantuml.com/link */
export function readSourceHyperlink(value: string, start: number, at: SourceColumn, empty = 'An element link needs a URL or tooltip.') {
  const fail = (offset: number, message: string, hint: string, code?: string) =>
    hyperlinkIssue(at, offset, message, hint, code);
  if (value.startsWith('[[[', start))
    return fail(start, 'Too many opening hyperlink brackets.', 'Open an element hyperlink with two brackets.');
  try {
    const parsed = parseInlineLink(value, start);
    if (!parsed) return fail(start, 'Unclosed hyperlink.', 'Close the hyperlink with ]].');
    if (parsed.literal) {
      const { offset, message, hint } = parsed.literal;
      return fail(offset, message, hint);
    }
    if (parsed.link.href === undefined && parsed.link.tooltip === undefined)
      return fail(start, empty, 'Use [[URL]] or [[{Tooltip}]]; empty links are supported only in display text.');
    return { link: parsed.link, end: parsed.end };
  } catch (error) {
    if (!(error instanceof HyperlinkError)) throw error;
    return fail(error.offset, error.message, error.hint, 'text-unsupported');
  }
}

/** PlantUML “Using Hyperlinks”, Links in class diagram, reserves a
 * three-bracket clause for a whole field or method. Keep inline caption
 * links in the row and let its ordinary member reader classify the text.
 * https://plantuml.com/link */
export function readMemberHyperlink(value: string, at: SourceColumn) {
  const start = value.indexOf('[[[');
  if (start < 0) return;
  if (value[start + 3] === '[') return hyperlinkIssue(at, start, 'Too many opening hyperlink brackets.', 'Use [[[URL]]].');
  try {
    const parsed = parseInlineLink(value, start, 3);
    if (!parsed) return hyperlinkIssue(at, start, 'Unclosed hyperlink.', 'Close this link with ]]].');
    if (parsed.literal) return;
    if (parsed.link.href === undefined && parsed.link.tooltip === undefined)
      return hyperlinkIssue(at, start, 'An element link needs a URL or tooltip.',
        'Use [[URL]] or [[{Tooltip}]]; empty links are supported only in display text.');
    if (value.slice(parsed.end).trim()) return hyperlinkIssue(at, parsed.end, 'A member link must follow the member text.',
      'Place [[[URL]]] at the end of the field or method row.');
    const text = value.slice(0, start).trimEnd();
    if (!text) return hyperlinkIssue(at, start, 'A member link needs field or method text.',
      'Add a field or method before [[[URL]]].');
    return { text, link: parsed.link, location: at(start) };
  } catch (error) {
    if (!(error instanceof HyperlinkError)) throw error;
    return hyperlinkIssue(at, error.offset, error.message, error.hint, 'text-unsupported');
  }
}

const urlCommand = /^url(?=\s|$)/;
const urlTarget = /^url\s+(?:of|for)\s+/;
const quotedTarget = /^"(?:[^"\\]|\\.)*"/;

interface SourceUrlDirective {
  target: string;
  targetAt: SourceLocation;
  link: Hyperlink;
  linkAt: SourceLocation;
}

/** PlantUML “Using Hyperlinks”, Links with explicit URL directive,
 * describes the separate url of / url for forms. Resolve the authored
 * target in the reader's source-order identity table after parsing the
 * complete clause.
 * https://plantuml.com/link */
export function readSourceUrlDirective(value: string, at: SourceColumn, participantName?: RegExp):
  SourceUrlDirective | ReturnType<typeof hyperlinkIssue> | undefined {
  if (!urlCommand.test(value)) return;
  const fail = (offset: number, message: string, hint: string, code?: string) =>
    hyperlinkIssue(at, offset, message, hint, code);
  const syntax = 'Write url of NAME is [[URL]] or url for NAME is [[URL]].';
  const opening = urlTarget.exec(value)?.[0];
  if (!opening) return fail(0, 'Malformed URL directive.', syntax);
  const start = opening.length;
  const rest = value.slice(start);
  const token = (rest[0] === '"' ? quotedTarget : /^\S+/).exec(rest)?.[0];
  if (!token) return fail(start, 'Unclosed quoted name.', 'Close the element name with a double quote.');
  if (token === '""') return fail(start, participantName ? 'Participant names cannot be empty.' : 'Element names cannot be empty.',
    'Supply a name or alias.');
  if (participantName && !token.startsWith('"') && !participantName.test(token))
    return fail(start, 'Expected a participant ID or a double-quoted name.', 'Use an earlier participant name or alias.');
  if (token.startsWith('[') || token.startsWith('(')) {
    const endpoint = token === '()' ? value.length - value.slice(start + token.length).trimStart().length : start;
    return fail(endpoint, 'Whole-endpoint URL directives need an element identity.', 'Use the element name or its declared alias.', 'text-unsupported');
  }
  const clause = rest.slice(token.length).trimStart();
  const beforeIs = value.length - clause.length;
  const keyword = /^is\s+/.exec(clause)?.[0];
  if (!keyword) return fail(beforeIs, 'Expected is before the hyperlink.', syntax);
  const linkStart = beforeIs + keyword.length;
  if (!value.startsWith('[[', linkStart)) return fail(linkStart, 'Expected [[URL]] after is.', syntax);
  const parsed = readSourceHyperlink(value, linkStart, at);
  if ('issue' in parsed) return parsed;
  const tail = value.slice(parsed.end).trimStart();
  if (tail) return fail(value.length - tail.length, `Unexpected text "${tail}".`, 'End the URL directive after the hyperlink.');
  return { target: token, targetAt: at(start), link: parsed.link, linkAt: at(linkStart) };
}

/** PlantUML “Using Hyperlinks”, Links in class diagram and Links in arrow.
 * Whole-element links follow a declaration or relationship endpoint.
 * Links within delimited captions and member bodies follow their own grammar.
 * https://plantuml.com/link */
export function sourceHyperlinkOpening(value: string, attached = false): number | undefined {
  const tokens = /"(?:[^"\\]|\\.)*"|<<.*?>>|\[(?!\[)[^\[\]]*\]|\([^()]*\)|^:[^:]+:|<<|"|\[\[|\{/g;
  for (const match of value.matchAll(tokens)) {
    const token = match[0];
    if (token === '{' || token === '"' || token === '<<') return;
    if (token !== '[[') continue;
    const prior = value[match.index - 1];
    if (attached || !prior || /[\s"\]>):]/.test(prior)) return match.index;
    return;
  }
}

export function readDeclarationHyperlink(value: string, start: number, at: SourceColumn) {
  const parsed = readSourceHyperlink(value, start, at);
  if ('issue' in parsed) return parsed;
  const tail = value.slice(parsed.end).trimStart();
  const after = value.length - tail.length;
  const duplicate = sourceHyperlinkOpening(tail);
  if (duplicate !== undefined) return hyperlinkIssue(at, after + duplicate,
    'A declaration has two element links.', 'Supply one whole-element URL suffix.');
  if (tail && tail[0] !== '{' && !tail.startsWith('<<')) return hyperlinkIssue(at, after,
    `Unexpected text "${tail}".`, 'Put the URL after the source name or alias and before the member body.');
  const statement = padHyperlinkClause(value, start, parsed.end);
  return { statement, location: at(start), link: parsed.link };
}

/** Leave later tokens in their physical source columns. */
export function padHyperlinkClause(value: string, start: number, end: number): string {
  return (value.slice(0, start) + ' '.repeat(end - start) + value.slice(end)).trimEnd();
}
