type Token = { value: string; offset: number };

const quoted = String.raw`"(?:[^"\\]|\\.)+"`;
const name = String.raw`(?:${quoted}|[\p{L}\p{M}\p{N}_.$%-]+)`;
const stereotype = String.raw`<<[^<>]+>>`;
const stem = String.raw`(?:\(\)[.-]+|[.-]+\(\))`;
const left = String.raw`(?<left>${name})(?:\s*(?<leftStereotype>${stereotype}))?(?:\s+(?<leftRole>${quoted}))?`;
const right = String.raw`(?:(?<rightRole>${quoted})\s+)?(?<right>${name})(?:\s*(?<rightStereotype>${stereotype}))?`;
const statement = new RegExp(String.raw`^${left}\s+(?<stem>${stem})\s+${right}(?:\s*:\s*(?<caption>.*))?$`, 'du');

/** PlantUML Class “Lollipop interface” and “Changing arrows orientation”.
 * The written position of () controls the drawing direction. Each
 * statement still has an existing whole owner and its own interface.
 * https://plantuml.com/class-diagram */
export function readAnonymousInterface(value: string): {
  name: Token;
  owner: Token;
  stem: Token;
  length: number;
  onLeft: boolean;
  caption?: Token;
  leftRole?: Token;
  rightRole?: Token;
  stereotypes: Token[];
  viewSelector: boolean;
} | undefined {
  const match = statement.exec(value);
  if (!match) return;
  const groups = match.groups!;
  const token = (key: string): Token => ({ value: groups[key]!, offset: match.indices!.groups![key]![0] });
  const optional = (key: string): Token | undefined => groups[key] === undefined ? undefined : token(key);
  const shaft = token('stem');
  const onLeft = shaft.value.startsWith('()');
  const viewSelector = onLeft && /^(?:remove|restore)$/i.test(groups.left!)
    && !groups.leftRole && !groups.leftStereotype;
  return {
    name: token(onLeft ? 'left' : 'right'), owner: token(onLeft ? 'right' : 'left'),
    stem: shaft, length: shaft.value.length - 2, onLeft,
    caption: optional('caption'), leftRole: optional('leftRole'), rightRole: optional('rightRole'),
    stereotypes: ['leftStereotype', 'rightStereotype'].filter(key => groups[key] !== undefined).map(token),
    viewSelector,
  };
}
