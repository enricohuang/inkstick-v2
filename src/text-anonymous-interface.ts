type Token = { value: string; offset: number };

const quoted = String.raw`"(?:[^"\\]|\\.)+"`;
const name = String.raw`(?:${quoted}|[\p{L}\p{M}\p{N}_.$%-]+)`;
const stereotype = String.raw`<<[^<>]+>>`;
const stem = String.raw`(?:\(\)[.-]+|[.-]+\(\))`;
const left = String.raw`(?<left>${name})(?:\s*(?<leftStereotype>${stereotype}))?(?:\s+(?<leftRole>${quoted}))?`;
const right = String.raw`(?:(?<rightRole>${quoted})\s+)?(?<right>${name})(?:\s*(?<rightStereotype>${stereotype})(?:\s*${stereotype})*)?`;
const operands = String.raw`^${left}\s+(?<stem>${stem})\s+${right}`;
const statement = new RegExp(operands + String.raw`(?:\s*:\s*(?<caption>.*))?$`, 'du');
const completeLeft = new RegExp(`^${left}$`, 'u');
const nameStart = new RegExp(`^${name}`, 'u');
const baseStem = new RegExp(operands, 'du');
const detachedStem = new RegExp(String.raw`^${left}\s+(?<symbol>\(\))\s+[.-]`, 'du');
const shaftToken = /(?<=\s)(?:\(\)(?=[.\[\-])\S*|[.-]\S*\(\))(?=\s|$)/;
const completeShaft = new RegExp(`^${stem}$`);
const pairedFirst = new RegExp(String.raw`^${quoted}/\S`, 'u');

interface InterfaceRefusal {
  code: 'text-syntax' | 'text-unsupported';
  message: string;
  hint: string;
  offset: number;
}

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

/** PlantUML Class “Lollipop interface”. Keep the operand and stem
 * locations separate when a Class-only stem is mistaken for an ordinary
 * graph arrow. Refusal boundaries observed in PlantUML MIT 1.2026.8.
 * https://plantuml.com/class-diagram
 * https://github.com/plantuml/plantuml/releases/tag/v1.2026.8 */
export function anonymousInterfaceRefusal(value: string): InterfaceRefusal | undefined {
  const reject = (message: string, offset: number, code: InterfaceRefusal['code'] = 'text-syntax'): InterfaceRefusal => ({
    code, message, offset, hint: 'Use an existing whole owner and a plain ()-- or --() stem, or use a named Interface with an ordinary arrow.',
  });
  const detached = detachedStem.exec(value);
  if (detached) return reject('This compact interface arrow is not implemented.', detached.indices!.groups!.symbol![0], 'text-unsupported');
  const arrow = shaftToken.exec(value);
  if (!arrow) return;
  const shaft = arrow[0];
  const shaftAt = arrow.index;
  const before = value.slice(0, shaftAt).trimEnd();
  const after = value.slice(shaftAt + shaft.length).trimStart();
  const afterAt = value.length - after.length;
  const first = nameStart.exec(before)?.[0];
  if (!first) return;

  if (!completeLeft.test(before)) {
    const suffix = before.slice(first.length).trimStart();
    const suffixAt = before.length - suffix.length;
    if (suffix.startsWith('[')) return reject('Anonymous class lollipop arrows do not accept qualifier captions.', suffixAt);
    if (pairedFirst.test(suffix)) return reject('Anonymous lollipop arrows do not accept paired role captions.', suffixAt);
    if (suffix.startsWith('<<') && !suffix.includes('>>')) return reject('Unclosed anonymous-interface stereotype.', suffixAt);
    if (/^(?:<<[^<>]+>>\s*){2,}$/.test(suffix)) return reject(`Unknown classifier stereotype target ${JSON.stringify(first)}.`, 0);
    return;
  }

  if (shaft.startsWith('()') && shaft.endsWith('()')) return reject('Element names cannot be empty.', shaftAt + shaft.length - 2);
  if (shaft.startsWith('()[')) return reject('This compact interface arrow is not implemented.', shaftAt, 'text-unsupported');
  if (!completeShaft.test(shaft)) {
    // In this left-stem spelling the native reader consumes the dotted
    // abbreviation as an operand before it sees the unexpected word.
    if (/^\(\)\.+[lrud]\.+$/i.test(shaft) && after) return reject(`Unexpected text ${JSON.stringify(after)}.`, afterAt);
    if (shaft.startsWith('()')) return reject('Malformed relationship decoration.', shaftAt);
    if (shaft.includes('[')) return reject('Anonymous lollipop source arrows do not accept bracket styles.', shaftAt);
    const direction = /[a-z]/i.exec(shaft);
    if (direction) return reject('Anonymous lollipop source arrows do not accept direction keywords.', shaftAt + direction.index);
    return;
  }

  if (!after) return reject('Expected an element source name or quoted name.', afterAt);
  if (after.startsWith('[')) return reject('Anonymous class lollipop arrows do not accept qualifier captions.', afterAt);
  if (/^\d+\/"/.test(after)) return reject('Malformed relationship decoration.', shaftAt);
  const prefix = baseStem.exec(value)?.[0];
  if (!prefix) return;
  const suffix = value.slice(prefix.length).trimStart();
  const suffixAt = value.length - suffix.length;
  if (suffix.startsWith('<<') && !suffix.includes('>>')) return reject('Unclosed anonymous-interface stereotype.', suffixAt);
  if (suffix.startsWith('#') || suffix.startsWith('[['))
    return reject('Anonymous lollipop source arrows do not accept whole-link or trailing paint declarations.', suffixAt);
}
