import type { Diagnostic, SourceLocation } from './diagnostics.js';
import { PortSchema, type Stereotype } from './model.js';
import { readSourceHyperlink } from './text-hyperlinks.js';

type PortMetadataIssue = Required<Pick<Diagnostic, 'code' | 'message' | 'hint' | 'location'>>;
type MarkedStereotype = { value: Stereotype; location: SourceLocation };
export interface PortMetadata {
  end: number;
  tags: Map<string, SourceLocation>;
  stereotypes?: MarkedStereotype[];
  hyperlinkAt?: SourceLocation;
  warnings: Diagnostic[];
}

const unsignedTag = PortSchema.shape.tags.unwrap().element;

/** PlantUML Class Diagram “Hide, Remove or Restore tagged element or
 * wildcard” defines $tags. Deployment ports keep tags and stereotype
 * selectors on the owned endpoint. Triple-angle groups are admitted
 * inactive in PlantUML 1.2026.8 and clear prior explicit bindings.
 * https://plantuml.com/class-diagram
 * https://plantuml.com/deployment-diagram#port-port-portin-portout */
export function readPortMetadata(value: string, start: number, at: (offset: number) => SourceLocation):
  PortMetadata | { issue: PortMetadataIssue } {
  const tags = new Map<string, SourceLocation>();
  const warnings: Diagnostic[] = [];
  let stereotypes: MarkedStereotype[] | undefined;
  let hyperlinkAt: SourceLocation | undefined;
  let end = start;
  const refuse = (offset: number, message: string, hint: string) => ({
    issue: { code: 'text-syntax', message, hint, location: at(offset) },
  });
  for (;;) {
    const tail = value.slice(end).trimStart();
    const offset = value.length - tail.length;
    if (tail[0] === '$') {
      const token = /^\$[^\s$<#\[]*/.exec(tail)![0];
      const name = token.slice(1);
      if (!unsignedTag.safeParse(name).success)
        return refuse(offset, 'Invalid port tag.', 'Use a tag such as $routing, immediately followed by its name.');
      tags.set(name, at(offset));
      end = offset + token.length;
      continue;
    }
    if (tail.startsWith('[[')) {
      if (hyperlinkAt) return refuse(offset, 'A port declaration has two hyperlinks.', 'Supply a single port URL suffix.');
      const parsed = readSourceHyperlink(value, offset, at);
      if ('issue' in parsed) return parsed;
      hyperlinkAt = at(offset);
      end = parsed.end;
      continue;
    }
    if (!tail.startsWith('<<')) break;
    const open = /^<+/.exec(tail)![0].length;
    const close = tail.indexOf('>>', open);
    if (close < 0) return refuse(offset, 'Unclosed port stereotype group.', 'Close the stereotype group with >>.');
    const closing = /^>+/.exec(tail.slice(close))![0].length;
    end = offset + close + closing;
    stereotypes ??= [];
    if (open > 2) {
      warnings.push({
        severity: 'warning', code: 'text-port-stereotype-noop', path: '$', location: at(offset),
        message: 'Triple-angle port groups do not bind stereotype labels or hidden style keys in the native reader.',
        hint: 'Use <<name>> to select an ordinary port stereotype.',
      });
      continue;
    }
    const authored = tail.slice(2, close);
    if (!authored) return refuse(offset, 'An empty port stereotype group is malformed.', 'Write a name inside << >>.');
    const name = authored.replace(/^ | $/g, '');
    const label: Stereotype = /[<>]/.test(authored) ? { name, label: tail.slice(0, close + closing), delimiters: 'none' }
      : closing > 2 ? { name: name + '>', label: `«${name}»>`, delimiters: 'none' }
      : name || { name, label: ' ' };
    stereotypes.push({ value: label, location: at(offset + 2) });
  }
  return { end, tags, stereotypes, hyperlinkAt, warnings };
}
