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
