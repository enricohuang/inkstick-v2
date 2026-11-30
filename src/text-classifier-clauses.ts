import { sourceIdentity } from './text-source.js';

const clauseWord = /^(extends|implements)(?=\s|$)/i;
const nameToken = /^(?:"(?:[^"\\]|\\.)*"|[^\s,{}<>"\[\]]+)/;
export type ClassifierClause = {
  kind: 'extends' | 'implements';
  name: string;
  clauseAt: number;
  nameAt: number;
  quoted: boolean;
};
type ClauseIssue = { offset: number; message: string; hint: string; expected?: string[] };

/** PlantUML Class, “Extends and implements”. Parent lists follow the
 * classifier caption and metadata. A quoted list still separates names
 * with commas, while spaces and angle brackets remain display text.
 * https://plantuml.com/class-diagram#extends-and-implements */
export function readClassifierClauses(source: string, start: number, separator: string | false = '.'):
  { targets: ClassifierClause[]; end: number } | { issue: ClauseIssue } {
  const targets: ClassifierClause[] = [];
  const skip = (offset: number) => offset + source.slice(offset).search(/\S|$/);
  let at = skip(start);
  let preceding: ClassifierClause['kind'] | undefined;
  for (;;) {
    const keyword = clauseWord.exec(source.slice(at));
    if (!keyword) return { targets, end: at };
    const kind = keyword[1]!.toLowerCase() as ClassifierClause['kind'];
    if (preceding === kind || preceding === 'implements') return { issue: {
      offset: at, message: 'Inheritance clauses must occur once, with extends before implements.',
      hint: 'Combine names into one comma-separated list for each keyword.',
    } };
    preceding = kind;
    const clauseAt = at;
    at = skip(at + kind.length);
    for (;;) {
      const name = nameToken.exec(source.slice(at))?.[0];
      if (!name || clauseWord.test(source.slice(at))) return { issue: {
        offset: at, message: 'Expected an element source name or quoted name.',
        hint: 'Supply a classifier name, display name or alias after the keyword and every comma.',
        expected: ['element ID', 'qualified name', 'quoted name'],
      } };
      const quoted = name.startsWith('"');
      const isolatedColon = quoted || separator === ':' ? -1 : name.search(/(?<!:):(?!:)/);
      if (isolatedColon >= 0) return { issue: {
        offset: at + isolatedColon, message: 'Expected a classifier name or the configured namespace separator.',
        hint: 'Use the active namespace separator or quote the whole display name.',
      } };
      if (!quoted && source[at + name.length] === '<') return { issue: {
        offset: at, message: 'Bare inheritance targets cannot contain template angle brackets.',
        hint: 'Reference a declared alias or quote the complete display name.',
      } };
      let partAt = quoted ? at + 1 : at;
      const parts = quoted ? name.slice(1, -1).split(',') : [name];
      for (const part of parts) {
        const key = part.trim();
        const nameAt = partAt + part.length - part.trimStart().length;
        if (!key) return { issue: {
          offset: nameAt, message: 'An inheritance target cannot be empty.',
          hint: 'Supply a classifier on both sides of each comma.',
        } };
        const value = quoted ? sourceIdentity('"' + key + '"') : key;
        targets.push({ kind, name: value, clauseAt, nameAt, quoted });
        partAt += part.length + 1;
      }
      at = skip(at + name.length);
      if (source[at] !== ',') break;
      at = skip(at + 1);
    }
  }
}
