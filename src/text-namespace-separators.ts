const commandPrefix = /^set(?=\s+[A-Za-z_]|$)\s*/i;
const separatorKeyword = /^(?:separator|namespaceSeparator)(?=\s|$)/i;
const asciiSeparators = new Set([...Array.from("!%&'()*+,-./:;=?@[]^|~"), '\\', String.fromCodePoint(96)]);
const unicodeSeparator = /^(?![\x00-\x7f])[\p{P}\p{S}]$/u;

type SeparatorStatement =
  | { separator: string | false; offset: number }
  | { issue: string; offset: number };

/** PlantUML Class, “Namespaces” and “Packages and Namespaces
 * Enhancement”. Match the whole command and keep its value column.
 * https://plantuml.com/class-diagram */
export function readNamespaceSeparator(value: string): SeparatorStatement | undefined {
  const prefix = commandPrefix.exec(value);
  if (!prefix) return;
  const key = separatorKeyword.exec(value.slice(prefix[0].length));
  if (!key) return { issue: 'Expected separator or namespaceSeparator after set.', offset: prefix[0].length };
  const end = prefix[0].length + key[0].length;
  const token = value.slice(end).trimStart();
  const offset = value.length - token.length;
  if (!token) return { issue: 'A namespace separator command requires a value.', offset: end };
  if (/\s/.test(token)) return { issue: 'A namespace separator command takes one value.', offset: value.length };
  if (token.toLowerCase() === 'none') return { separator: false, offset };
  if (token === '::' || asciiSeparators.has(token) || unicodeSeparator.test(token)) return { separator: token, offset };
  return { issue: 'Expected namespace punctuation or none.', offset };
}

export interface NamespaceSyntax {
  separator: string;
  endpoint: string;
  token: RegExp;
  inStatement: RegExp;
  segment: RegExp;
  name: RegExp;
  quotedName: RegExp;
}

/** PlantUML Class, “Namespaces”. The selected separator delimits
 * logical segments while the verbatim token keeps its source span.
 * Compile its lexical rules together for declarations and endpoints.
 * https://plantuml.com/class-diagram */
export function namespaceSyntax(separator: string, identifier: string): NamespaceSyntax {
  const escaped = Array.from(separator, char => '\\u{' + char.codePointAt(0)!.toString(16) + '}').join('');
  const word = separator === '-' ? '[A-Za-z_][A-Za-z0-9_]*' : identifier;
  const atom = separator === '.' ? word : String.raw`${word}(?:\.${word})*`;
  const endpoint = `(?:${escaped}${atom}(?:${escaped}${atom})*|${atom}(?:${escaped}${atom})+)`;
  const path = `(?:[.A-Za-z_-]|${escaped})(?:[.A-Za-z0-9_-]|${escaped})*`;
  const alias = String.raw`(?:"(?:[^"\\]|\\.)*"\s+as\s+)?`;
  return {
    separator, endpoint,
    token: new RegExp(`^${endpoint}$`, 'u'),
    inStatement: new RegExp(String.raw`(?:^|\s)${endpoint}(?=\s|$)`, 'u'),
    segment: new RegExp(`^${atom}$`, 'u'),
    name: new RegExp(String.raw`^${alias}(?<path>${path})(?=\s|[<{]|$)`, 'idu'),
    quotedName: new RegExp(String.raw`^"(?<path>${path})"(?=\s|\{|$)`, 'du'),
  };
}
