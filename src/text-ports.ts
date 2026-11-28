import type { SourceLocation } from './diagnostics.js';
import type { Port } from './model.js';
import { readInlineDisplay } from './text-display.js';
import { readInlinePortPaint } from './text-port-paints.js';
import { readPortMetadata } from './text-port-metadata.js';

const command = /^(portin|portout|port)(?=\s|$)/;
const barePortName = /^[\p{L}\p{N}_.]+$/u;
// PlantUML Deployment “Port [port, portin, portout]”. The source
// spelling and the caption are separate from the owner-local UML Port ID.
// https://plantuml.com/deployment-diagram#port-port-portin-portout
export const portSourceName = String.raw`(?:"(?:[^"\\]|\\.)+"|[\p{L}\p{N}_.]+)`;

export function isPortDeclaration(value: string): boolean {
  return command.test(value);
}

export function portSourceIdentity(token: string): string {
  return token.startsWith('"') ? token.slice(1, -1).replace(/\\(["\\])/g, '$1') : token;
}

const nameToken = /^(?:"(?:[^"\\]|\\.)*"|[^\s"#$<]+)/;
const nodeId = /^[A-Za-z_][A-Za-z0-9_-]*$/;

export function readPortDeclaration(value: string, location: SourceLocation) {
  const keyword = command.exec(value)?.[1];
  if (!keyword) return;
  const at = (offset: number): SourceLocation => ({ ...location, column: location.column + offset });
  const issue = (offset: number, message: string, hint: string, code = 'text-syntax') => ({ issue: { location: at(offset), message, hint, code } });
  const readName = (start: number) => {
    const rest = value.slice(start).trimStart();
    const offset = value.length - rest.length;
    const token = nameToken.exec(rest)?.[0];
    return token ? { token, offset, end: offset + token.length, quoted: token[0] === '"' } : undefined;
  };
  const first = readName(keyword.length);
  const nameHint = 'Use a word/dotted source name, or quote a display name and optionally supply a plain alias.';
  if (!first) return issue(keyword.length + 1, 'Expected a port source name.', nameHint);
  const after = value.slice(first.end).trimStart();
  const as = /^as(?=\s|$)/.exec(after);
  const second = as ? readName(value.length - after.length + as[0].length) : undefined;
  if (as && !second) return issue(value.length, 'Expected a port name after as.', nameHint);
  const reverse = second?.quoted && !first.quoted;
  const name = reverse ? first : second || first;
  const labelToken = second ? reverse ? second : first : first.quoted ? first : undefined;
  for (const item of [first, second]) {
    if (item?.token === '""') return issue(item.offset, 'Element names cannot be empty.',
      'Provide a nonempty display name or an unquoted alias.');
  }
  if (!name.quoted && !barePortName.test(name.token)) return issue(name.offset, 'Invalid port source name.', nameHint);
  const metadata = readPortMetadata(value, second?.end ?? first.end, at);
  if ('issue' in metadata) return metadata;
  const tail = value.slice(metadata.end).trimStart();
  const paint = tail.startsWith('#') ? readInlinePortPaint(tail, at(value.length - tail.length)) : undefined;
  if (paint && 'issue' in paint) return paint;
  if (tail && !paint) return tail.startsWith('[[')
    ? issue(value.length - tail.length, 'Port presentation modifiers are outside this source subset.',
      'Supply a name, alias and optional quoted caption.', 'text-unsupported')
    : issue(value.length - tail.length, `Unexpected text "${tail}".`, nameHint);
  const identity = portSourceIdentity(name.token);
  const labelSource = labelToken ?? (nodeId.test(identity) ? undefined : name);
  const label = labelSource && {
    display: readInlineDisplay(labelSource.token, at(labelSource.offset), labelSource.quoted), at: at(labelSource.offset),
  };
  const side: Port['side'] = keyword === 'portin' ? 'west' : 'east';
  return { identity, keyword, nameAt: at(name.offset), side, id: nodeId.test(identity) ? identity : undefined, label, paint, metadata };
}
