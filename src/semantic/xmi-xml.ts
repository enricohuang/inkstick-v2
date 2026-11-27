import { DOMParser, type Document, type Element } from '@xmldom/xmldom';
import { SemanticDataError, type SemanticDiagnosticCategory } from './resources.js';
import { nativeXmiDefaultLimits, type NativeXmiLimits } from './xmi-types.js';

export interface XmlSpan {
  readonly start: number;
  readonly end: number;
  readonly depth: number;
}
export const xmlSource = (xml: string, name: string, offset: number) => {
  const rows = xml.slice(0, offset).split(/\r\n|\r|\n/);
  return { name, offset, line: rows.length, column: rows.at(-1)!.length + 1 };
};
export function xmiError(
  category: SemanticDiagnosticCategory,
  code: string,
  message: string,
  path = '',
  source?: ReturnType<typeof xmlSource>,
  elementId?: string,
  resourceUri?: string,
): never {
  throw new SemanticDataError([
    {
      severity: 'error',
      category,
      code,
      message,
      path,
      source,
      elementId,
      resourceUri,
      hint:
        category === 'unresolved-resource'
          ? 'Supply the exact document through the explicit resource catalog;no URI is fetched.'
          : category === 'migration-loss'
            ? 'Use a representable value or an explicit preservation/loss decision;no silent repair was applied.'
            : 'Use the selected native profile and repair the located XML/model data;prefixes do not select a UML release.',
    },
  ]);
}
export function xmiLimits(options: Partial<NativeXmiLimits> = {}): NativeXmiLimits {
  const result = { ...nativeXmiDefaultLimits, ...options };
  for (const [name, value] of Object.entries(result))
    if (!Number.isSafeInteger(value) || value < 1)
      xmiError(
        'malformed-transport',
        'invalid-xmi-limit',
        'XMI ' + name + ' must be a positive safe integer.',
      );
  return result;
}
export function validXmlCharacters(value: string): boolean {
  for (const character of value) {
    const n = character.codePointAt(0)!;
    if (![9, 10, 13].includes(n) && (n < 32 || (n >= 0xd800 && n <= 0xdfff) || n === 0xfffe || n === 0xffff))
      return false;
  }
  return true;
}
/** Original extent scanner. DOM does syntax/namespace parsing; this bounds work
 * and preserves literal vendor substrings including CDATA/comments/quoted >. */
export function parseNativeXml(
  xml: string,
  name: string,
  limits: NativeXmiLimits,
): { document: Document; spans: Map<Element, XmlSpan> } {
  const bad = (code: string, message: string, at = 0): never =>
    xmiError('malformed-transport', code, message, '', xmlSource(xml, name, at));
  if (Buffer.byteLength(xml) > limits.maxBytes) bad('xmi-byte-limit', 'XML exceeds its explicit byte limit.');
  if (!validXmlCharacters(xml)) bad('xml-character', 'XML1.0 does not permit a source character.');
  const spans: { start: number; end: number; depth: number; name: string }[] = [],
    stack: number[] = [];
  for (let cursor = 0; cursor < xml.length;) {
    const start = xml.indexOf('<', cursor);
    if (start < 0) break;
    let delimiter: string | undefined;
    if (xml.startsWith('<!--', start)) delimiter = '-->';
    else if (xml.startsWith('<![CDATA[', start)) delimiter = ']]>';
    else if (xml.startsWith('<?', start)) delimiter = '?>';
    if (delimiter) {
      const end = xml.indexOf(delimiter, start + 2);
      if (end < 0) bad('xml-syntax', 'Unclosed XML comment,CDATA or processing instruction.', start);
      cursor = end + delimiter.length;
      continue;
    }
    if (xml.startsWith('<!', start))
      bad('xml-declaration-forbidden', 'DTD/entity and other XML declarations are not admitted.', start);
    let quote = '',
      end = start + 1;
    for (; end < xml.length; end++) {
      const c = xml[end]!;
      if (quote) {
        if (c === quote) quote = '';
      } else if (c === '"' || c === "'") quote = c;
      else if (c === '>') break;
    }
    if (end === xml.length) bad('xml-syntax', 'Unclosed XML tag.', start);
    const name = /^<\/?([^\s/>]+)/.exec(xml.slice(start, end + 1))?.[1];
    if (!name) bad('xml-syntax', 'An XML tag has no name.', start);
    if (xml[start + 1] === '/') {
      const index = stack.pop();
      if (index === undefined) bad('xml-syntax', 'Closing tag has no open element.', start);
      if (spans[index!]!.name !== name)
        bad('xml-syntax', 'Closing XML tag does not match ' + spans[index!]!.name + '.', start);
      spans[index!]!.end = end + 1;
    } else {
      const depth = stack.length;
      if (depth > limits.maxDepth) bad('xmi-depth-limit', 'XML exceeds its explicit nesting limit.', start);
      if (spans.length >= limits.maxXmlNodes)
        bad('xmi-node-limit', 'XML exceeds its explicit element-node limit.', start);
      const index = spans.length;
      spans.push({ start, end: end + 1, depth, name: name! });
      if (!/\/\s*>$/.test(xml.slice(start, end + 1))) stack.push(index);
    }
    cursor = end + 1;
  }
  if (stack.length) bad('xml-syntax', 'Unclosed XML element.', spans[stack.at(-1)!]!.start);
  let document: Document, locatedError: SemanticDataError | undefined;
  try {
    document = new DOMParser({
      locator: true,
      normalizeLineEndings: (s) => s.replace(/\r\n?/g, '\n'),
      onError: (_level, message, context) => {
        const source = { name, line: context.locator?.lineNumber, column: context.locator?.columnNumber };
        locatedError = new SemanticDataError([
          {
            severity: 'error',
            category: 'malformed-transport',
            code: 'xml-syntax',
            message,
            path: '',
            source,
            hint: 'Close matching XML tags,bind prefixes and quote attributes.',
          },
        ]);
        throw locatedError;
      },
    }).parseFromString(xml, 'application/xml');
  } catch (error) {
    if (locatedError) throw locatedError;
    if (error instanceof SemanticDataError) throw error;
    bad('xml-syntax', error instanceof Error ? error.message : 'Malformed XML.');
  }
  const elements = Array.from(document!.getElementsByTagName('*'));
  if (!document!.documentElement || elements.length !== spans.length)
    bad('xml-syntax', 'XML parser and extent inventory disagree.');
  return { document: document!, spans: new Map(elements.map((element, i) => [element, spans[i]!])) };
}
export const childElements = (element: Element) =>
  Array.from(element.childNodes).filter((node): node is Element => node.nodeType === 1);
/** XML/XSD whitespace excludes JavaScript's additional Unicode trim characters. */
export const trimXmlWhitespace = (value: string): string => value.replace(/^[ \t\r\n]+|[ \t\r\n]+$/g, '');
