type Token = { value: string; offset: number };

const name = String.raw`(?:"(?:[^"\\]|\\.)+"|[\p{L}\p{M}\p{N}_.$%-]+)`;
const stem = String.raw`(?:\(\)[.-]+|[.-]+\(\))`;
const statement = new RegExp(String.raw`^(?<left>${name})\s+(?<stem>${stem})\s+(?<right>${name})(?:\s*:\s*(?<caption>.*))?$`, 'du');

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
} | undefined {
  const match = statement.exec(value);
  if (!match) return;
  const groups = match.groups!;
  const token = (key: string): Token => ({ value: groups[key]!, offset: match.indices!.groups![key]![0] });
  const shaft = token('stem');
  const onLeft = shaft.value.startsWith('()');
  return {
    name: token(onLeft ? 'left' : 'right'), owner: token(onLeft ? 'right' : 'left'),
    stem: shaft, length: shaft.value.length - 2, onLeft,
    ...(groups.caption !== undefined && { caption: token('caption') }),
  };
}
